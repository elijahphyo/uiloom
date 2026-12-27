import React from 'react';
import {createRoot} from 'react-dom/client';
import {Workspace} from './Workspace.jsx';
import {WorkspaceSetupForm} from './WorkspaceSetup.jsx';
const root=createRoot(document.getElementById('app'));
function Setup(){return <main className="ul-workspace"><div className="ul-dots"/><div className="ul-modal"><section role="dialog" aria-label="Create UILoom workspace"><h2>Set up your UILoom project</h2><WorkspaceSetupForm onSubmit={async doc=>{const result=await fetch('/__uiloom/project',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(doc)});if(!result.ok)throw new Error((await result.json()).error??'Could not create workspace');root.render(<Workspace initial={await result.json()}/>)}}/></section></div></main>}
async function launch(){
 document.body.className='uiloom';
 try {
   const response=await fetch('/__uiloom/project',{cache:'no-store'});
   if(response.status===404){document.title='UILoom setup';root.render(<Setup/>);return;}
   if(!response.ok)throw new Error((await response.json()).error??'Could not load workspace');
   const manifest=await response.json();
   document.title='UILoom · '+manifest.name;root.render(<Workspace initial={manifest}/>);
 }catch(error){root.render(<main className="ul-workspace"><div className="ul-modal"><section role="alert">{error.message}</section></div></main>);}

}
launch();
