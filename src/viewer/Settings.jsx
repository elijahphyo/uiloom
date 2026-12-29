import React,{useState,useEffect} from 'react';
import {WorkspaceSetupForm} from './WorkspaceSetup.jsx';
import {UpdatesPanel} from './Updates.jsx';
import settingsStyles from './settings.css';
const style=document.createElement('style');style.textContent=settingsStyles;document.head.appendChild(style);

const sections=[['project','Project'],['preferences','Preferences'],['shortcuts','Shortcuts'],['about','About & updates']];

function Preference({title,description,value,onChange}){
 return <label className="ul-settings-preference"><span><strong>{title}</strong><small>{description}</small></span><input type="checkbox" checked={value} onChange={e=>onChange(e.target.checked)}/></label>
}

export function WorkspaceSettings({initialSection,manifest,snap,setSnap,dock,setDock,shortcuts,onSubmit}){
 const [identity,setIdentity]=useState(null),[copied,setCopied]=useState(false);
 useEffect(()=>{fetch('/__uiloom/identity').then(r=>r.ok?r.json():null).then(setIdentity).catch(()=>{})},[]);
 const [section,setSection]=useState(sections.some(([id])=>id===initialSection)?initialSection:'project');
 function navigate(e,i){
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
  e.preventDefault();
  const next=e.key==='Home'?0:e.key==='End'?sections.length-1:(i+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)+sections.length)%sections.length;
  setSection(sections[next][0]);e.currentTarget.parentElement.children[next]?.focus();
 }
 return <div className="ul-settings">
  <div className="ul-settings-nav" role="tablist" aria-label="Settings sections">{sections.map(([id,label],i)=><button key={id} id={'settings-tab-'+id} type="button" role="tab" aria-controls={'settings-panel-'+id} aria-selected={section===id} tabIndex={section===id?0:-1} onClick={()=>setSection(id)} onKeyDown={e=>navigate(e,i)}>{label}</button>)}</div>
  <div className="ul-settings-content">
   <div id="settings-panel-project" role="tabpanel" aria-labelledby="settings-tab-project" hidden={section!=='project'}>
    <h3>Project</h3><p className="ul-settings-intro">Manage the shared project identity and product type. Device support is managed in Canvas settings.</p>
    {identity&&<div className="ul-settings-intro"><p>Project ID <code>{identity.id}</code> <button type="button" onClick={()=>navigator.clipboard.writeText(identity.id).then(()=>setCopied(true)).catch(()=>{})}>{copied?'Copied':'Copy'}</button></p><p>Location: {identity.location}</p></div>}
    <WorkspaceSetupForm initial={manifest} scope="project" onSubmit={onSubmit}/>
   </div>
   <div id="settings-panel-preferences" role="tabpanel" aria-labelledby="settings-tab-preferences" hidden={section!=='preferences'}>
    <h3>Preferences</h3><p className="ul-settings-intro">Changes are saved in this browser and apply immediately.</p>
    <Preference title="Snap to grid" description="Align moved previews to the canvas grid." value={snap} onChange={setSnap}/>
    <Preference title="Show canvas toolbar" description="Keep the tools and zoom controls visible while reviewing." value={dock} onChange={setDock}/>
   </div>
   <div id="settings-panel-shortcuts" role="tabpanel" aria-labelledby="settings-tab-shortcuts" hidden={section!=='shortcuts'}>
    <h3>Keyboard shortcuts</h3><p className="ul-settings-intro">Select a shortcut to change its key. Preferences are saved in this browser.</p>{shortcuts}
   </div>
   <div id="settings-panel-about" role="tabpanel" aria-labelledby="settings-tab-about" hidden={section!=='about'}>
    <h3>About &amp; updates</h3><p className="ul-settings-intro">Manage your installed UILoom version.</p>{section==='about'&&<UpdatesPanel/>}
   </div>
  </div>
 </div>
}
