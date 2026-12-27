import React from 'react';
import {createRoot} from 'react-dom/client';
import {putProject} from './ProjectSync.jsx';
import {Workspace} from './Workspace.jsx';
import {WorkspaceSetupForm} from './WorkspaceSetup.jsx';
import workspaceGlassCss from './workspace-glass.css';
// Glass chrome is bundled as scoped CSS; prototype frames retain their own styles.
const glassStyle=document.createElement('style');
glassStyle.id='uiloom-workspace-glass';
glassStyle.textContent=workspaceGlassCss;
document.head.appendChild(glassStyle);
// UILoom chrome owns the context-menu policy. Capture first so even controls
// that stop bubbling cannot expose a native browser menu. App iframe events stay isolated.
document.addEventListener('contextmenu',event=>event.preventDefault(),{capture:true});
const root=createRoot(document.getElementById('app'));
let generation = 0;
function openProject(project,tag) {
  document.title = 'UILoom · '+project.name;
  // A fresh undo history must never replay snapshots of an older registry.
  root.render(<Workspace key={++generation} initial={project} initialTag={tag} onExternal={openProject}/>);
}
function Setup(){
  return <main className="ul-workspace"><div className="ul-dots"/><div className="ul-modal">
    <section role="dialog" aria-label="Create UILoom workspace">
      <h2>Set up your UILoom project</h2>
      <WorkspaceSetupForm onSubmit={async doc=>{
        const saved=await putProject(doc,null);
        openProject(saved.project,saved.tag);
      }}/>
    </section>
  </div></main>;
}
async function launch(){
 document.body.className='uiloom';
 try {
   const response=await fetch('/__uiloom/project',{cache:'no-store'});
   if(response.status===404){document.title='UILoom setup';root.render(<Setup/>);return;}
   if(!response.ok)throw new Error((await response.json()).error??'Could not load workspace');
   const manifest=await response.json();
   openProject(manifest,response.headers.get('ETag'));
 }catch(error){root.render(<main className="ul-workspace"><div className="ul-modal"><section role="alert">{error.message}</section></div></main>);}

}
launch();
