import React from 'react';
import {createRoot} from 'react-dom/client';
import {putProject} from './ProjectSync.jsx';
import {Workspace} from './Workspace.jsx';
import {WorkspaceSetupForm} from './WorkspaceSetup.jsx';
import desktopCss from './desktop.css';
import tokens from './design-tokens.css';
import workspaceGlassCss from './workspace-glass.css';
// Glass chrome is bundled as scoped CSS; prototype frames retain their own styles.
const glassStyle=document.createElement('style');
glassStyle.id='uiloom-workspace-glass';
glassStyle.textContent=[tokens,workspaceGlassCss,desktopCss].join('\n');
document.head.appendChild(glassStyle);
// UILoom chrome owns the context-menu policy. Capture first so even controls
// that stop bubbling cannot expose a native browser menu. App iframe events stay isolated.
document.addEventListener('contextmenu',event=>event.preventDefault(),{capture:true});
const root=createRoot(document.getElementById('app'));
let generation = 0, workspace;
async function openProject(project,tag,resume) {
  document.title = 'UILoom · '+project.name;
  // A fresh undo history must never replay snapshots of an older registry.
  let initialAgentEditing={checking:true};
  try{const lock=await fetch('/__uiloom/edit-status',{cache:'no-store'});if(lock.ok)initialAgentEditing=await lock.json()}catch{}
  root.render(<Workspace initialAgentEditing={initialAgentEditing} workspace={workspace} key={++generation} initial={project} initialTag={tag} resume={resume} onExternal={openProject}/>);
}
function Setup(){
  return <main className="ul-workspace"><div className="ul-dots"/><div className="ul-modal">
    <section className="ul-create-project" aria-labelledby="create-heading">
      <h1 id="create-heading">Set up your UILoom project</h1>
      <WorkspaceSetupForm onSubmit={async doc=>{
        const saved=await putProject(doc,null);
        openProject(saved.project,saved.tag);
      }}/>
    </section>
  </div></main>;
}
function ProjectLoadError({message}){
 const [copy,setCopy]=React.useState('Copy details');
 const [busy,setBusy]=React.useState(false);
 const details='UILoom could not open uiloom.json. '+message;
 return <main className="ul-workspace"><div className="ul-modal"><section className="ul-load-error" aria-labelledby="load-error-title">
   <h1 id="load-error-title">Couldn’t open the workspace</h1>
   <p>Check that the local server is running. If <code>uiloom.json</code> contains an error, ask your agent to repair the existing file and validate the project.</p>
   <p role="alert" className="ul-load-details">{message}</p>
   <div className="ul-row">
     <button onClick={async()=>{try{await navigator.clipboard.writeText(details);setCopy('Copied')}catch{setCopy('Select the details above')}}}>{copy}</button>
     <button className="ul-primary" disabled={busy} onClick={async()=>{setBusy(true);await launch();setBusy(false)}}>{busy?'Retrying…':'Retry'}</button>
   </div>
 </section></div></main>;
}
async function launch(){
 document.body.className='uiloom';
 try {
   const response=await fetch('/__uiloom/project',{cache:'no-store'});
   workspace=response.headers.get('X-UILoom-Workspace')??location.origin;
   if(response.status===404){document.title='UILoom setup';root.render(<Setup/>);return;}
   if(!response.ok)throw new Error((await response.json()).error??'Could not load workspace');
   const manifest=await response.json();
   await openProject(manifest,response.headers.get('ETag'));
 }catch(error){root.render(<ProjectLoadError key={++generation} message={error.message}/>);}

}
launch();
