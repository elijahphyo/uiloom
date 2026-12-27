import React,{useEffect,useRef,useState} from 'react';
import {parseVersion} from '../version-order.mjs';
import {publishedNotes,previousForUpdate} from './release-notes.mjs';
import releaseNotesStyles from './release-notes.css';

if(typeof document!=='undefined'&&!document.getElementById('uiloom-release-notes-css')){
 const style=document.createElement('style');style.id='uiloom-release-notes-css';style.textContent=releaseNotesStyles;document.head.appendChild(style);
}
const versionKey='uiloom:last-installed-version:v1',openEvent='uiloom:open-release-notes';
export const openReleaseNotes=()=>window.dispatchEvent(new CustomEvent(openEvent));

function seenVersion(){return localStorage.getItem(versionKey)}
function markSeen(version){localStorage.setItem(versionKey,version)}
async function readNotes(signal){
 const response=await fetch('/__uiloom/changelog',{cache:'no-store',signal});
 if(!response.ok)throw new Error('Release notes are unavailable.');
 const data=await response.json();
 if(!parseVersion(data.version)||typeof data.markdown!=='string'||data.markdown.length>500000)throw new Error('Release notes are unavailable.');
 return data;
}
export function ReleaseNotesMonitor({blocked,onOpen}){
 const openRef=useRef(onOpen);openRef.current=onOpen;
 const [pending,setPending]=useState(null);
 useEffect(()=>{
  const manual=()=>openRef.current({mode:'manual'});
  window.addEventListener(openEvent,manual);
  const controller=new AbortController();
  (async()=>{
   try{
    const response=await fetch('/__uiloom/version',{cache:'no-store',signal:controller.signal});
    if(!response.ok)return;
    const info=await response.json();
    if(!parseVersion(info.installed)||controller.signal.aborted)return;
    const seen=seenVersion(),previous=previousForUpdate(info.installed,seen,info.previousVersion);
    if(!previous){markSeen(info.installed);return}
    const data=await readNotes(controller.signal);
    if(controller.signal.aborted||data.version!==info.installed)return;
    const entries=publishedNotes(data.markdown,data.version,previous);
    if(!entries.length){markSeen(info.installed);return}
    setPending({mode:'update',previous,version:data.version,entries});
   }catch{/* No auto-dialog on missing local storage, invalid version or unavailable notes. */}
  })();
  return()=>{controller.abort();window.removeEventListener(openEvent,manual)};
 },[]);
 useEffect(()=>{
  if(!pending||blocked)return;
  try{
   // Recheck in case another tab already acknowledged this installed version.
   if(seenVersion()!==pending.version){markSeen(pending.version);openRef.current(pending)}
  }catch{}
  setPending(null);
 },[pending,blocked]);
 return null;
}
function NoteContent({lines}){
 const content=[];let bullets=[];
 const flush=()=>{if(bullets.length){content.push(<ul key={content.length}>{bullets.map((line,i)=><li key={i}>{line}</li>)}</ul>);bullets=[]}};
 for(const line of lines){
  if(/^[-*]\s+/.test(line)){bullets.push(line.replace(/^[-*]\s+/,''));continue}
  flush();
  if(/^###\s+/.test(line))content.push(<h4 key={content.length}>{line.replace(/^###\s+/,'')}</h4>);
  else content.push(<p key={content.length}>{line}</p>);
 }
 flush();return content;
}
export function ReleaseNotesPanel({request}){
 const [notes,setNotes]=useState(request.entries?request:null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
  if(request.entries)return;
  const controller=new AbortController();setError('');setNotes(null);
  readNotes(controller.signal).then(data=>{
   if(!controller.signal.aborted)setNotes({version:data.version,entries:publishedNotes(data.markdown,data.version)});
  }).catch(()=>{if(!controller.signal.aborted)setError('Release notes are unavailable.')});
  return()=>controller.abort();
 },[request,attempt]);
 return <div className="ul-release-notes">
  {notes?<><div className="ul-release-notes-summary"><img src="./uiloom-icon.svg" alt=""/><div><strong>UILoom {notes.version}</strong><p>{request.mode==='update'?'Updated from '+request.previous:'Installed version and release history'}</p></div></div>{notes.entries.length?notes.entries.map(entry=><article className="ul-release-entry" key={entry.version}><header><h3>{entry.version}</h3>{entry.date&&<small>{entry.date}</small>}</header><NoteContent lines={entry.lines}/></article>):<p>No release notes for this installed version yet.</p>}</>:error?<><p role="alert">{error}</p><button type="button" onClick={()=>setAttempt(v=>v+1)}>Retry</button></>:<p role="status">Loading release notes...</p>}
 </div>
}
