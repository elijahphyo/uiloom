import React,{useEffect,useState} from 'react';
import updateStyles from './updates.css';
import {openReleaseNotes} from './ReleaseNotes.jsx';

if(typeof document!=='undefined'&&!document.getElementById('uiloom-updates-css')){
  const style=document.createElement('style');style.id='uiloom-updates-css';style.textContent=updateStyles;document.head.appendChild(style);
}
const preferenceKey='uiloom:check-update-on-open:v1';
const resultEvent='uiloom:update-result';
const preference=()=>{try{return localStorage.getItem(preferenceKey)==='true'}catch{return false}};
let lastResult=null,pending=null,relaunchPending=null,relaunchState=null;
const relaunchEvent='uiloom:relaunch-status';
const announceRelaunch=value=>{relaunchState=value;window.dispatchEvent(new CustomEvent(relaunchEvent,{detail:value}));};
async function readRelaunchStatus(){
  const response=await fetch('/__uiloom/update-status',{cache:'no-store',signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw new Error('Update status unavailable.');
  return response.json();
}
async function updateAndRelaunch(token,target){
  if(relaunchPending)return relaunchPending;
  relaunchPending=(async()=>{
    announceRelaunch({available:true,phase:'installing',target});
    let submitted=false;
    try{
      const response=await fetch('/__uiloom/update-relaunch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:true,token})});
      if(!response.ok)throw new Error((await response.json()).error??'Could not start update.');
      submitted=true;
      announceRelaunch({available:true,...await response.json()});
      const deadline=Date.now()+6*60*1000;
      while(Date.now()<deadline){
        await new Promise(resolve=>setTimeout(resolve,1200));
        let status;
        try{status=await readRelaunchStatus()}catch{continue}
        if(status.phase==='complete'){
          const installed=await readInstalled().catch(()=>null);
          if(installed?.installed===target){window.location.reload();return}
        }
        if(status.phase==='failed'){announceRelaunch(status);if(status.recovered)window.location.reload();return}
        if(['installing','relaunching'].includes(status.phase))announceRelaunch(status);
      }
      throw new Error('The update did not report completion. Reopen UILoom from the terminal to check the installed version.');
    }catch(error){
      announceRelaunch({available:true,phase:'failed',message:error.message,...(submitted?{target}:{})});
    }
  })();
  try{return await relaunchPending}finally{relaunchPending=null}
}
async function readInstalled(){
  const response=await fetch('/__uiloom/version',{cache:'no-store'});
  if(!response.ok)throw new Error('Installed version unavailable.');
  return response.json();
}
async function check(){
  if(pending)return pending;
  pending=(async()=>{
    const response=await fetch('/__uiloom/check-update',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    if(!response.ok)throw new Error('Could not check npm. Try again.');
    const result=await response.json();
    lastResult=result;
    window.dispatchEvent(new CustomEvent(resultEvent,{detail:result}));
    return result;
  })();
  try{return await pending}finally{pending=null}
}
function statusText(result){
  switch(result?.status){
    case 'update-available':return 'A newer version is available.';
    case 'up-to-date':return 'UILoom is up to date.';
    case 'ahead':return 'Your installed version is newer than the published channel.';
    case 'unavailable':return result.error??'Could not check npm. Try again.';
    default:return 'Check npm for the latest version.';
  }
}
function CopyCommand({command}){
  const [copied,setCopied]=useState(false);
  const [error,setError]=useState('');
  return <div className="ul-update-command"><code>{command}</code><button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(command);setCopied(true);setError('')}catch{setError('Select and copy the command.')}}}>{copied?'Copied':'Copy'}</button>{error&&<small role="status">{error}</small>}</div>;
}
export function UpdatesPanel(){
  const [info,setInfo]=useState(null),[result,setResult]=useState(lastResult),[busy,setBusy]=useState(false),[error,setError]=useState(''),[onOpen,setOnOpen]=useState(preference),[relaunch,setRelaunch]=useState(relaunchState);
  useEffect(()=>{
    let active=true;
    readInstalled().then(v=>{if(active)setInfo(v)}).catch(e=>{if(active)setError(e.message)});
    readRelaunchStatus().then(v=>{if(active&&!relaunchPending)setRelaunch(v)}).catch(()=>{});
    const onResult=e=>setResult(e.detail),onRelaunch=e=>setRelaunch(e.detail);
    window.addEventListener(relaunchEvent,onRelaunch);
    window.addEventListener(resultEvent,onResult);
    return()=>{active=false;window.removeEventListener(resultEvent,onResult);window.removeEventListener(relaunchEvent,onRelaunch)};
  },[]);
  async function checkNow(){
    setBusy(true);setError('');
    try{setResult(await check());const status=await readRelaunchStatus();if(status.phase==='failed')setRelaunch({...status,phase:'idle'});else setRelaunch(status)}catch(e){setError(e.message)}finally{setBusy(false)}
  }
  function changePreference(next){
    try{localStorage.setItem(preferenceKey,String(next));setOnOpen(next)}
    catch{setError('Could not save startup update preference.')}
  }
  const latest=result?.latest;
  const updating=['installing','relaunching'].includes(relaunch?.phase);
  function confirmRelaunch(){
    if(!result?.relaunchToken||updating)return;
    if(window.confirm('Install UILoom '+latest+' and relaunch this workspace? Managed project guidance will be refreshed when applicable. Save your work and close other UILoom workspaces first.'))updateAndRelaunch(result.relaunchToken,latest);
  }
  return <div className="ul-updates-panel" role="region" aria-label="Software updates">
    <div className="ul-update-version"><div><span>Installed version</span><strong>{info?.installed??'Loading...'}</strong></div></div>
    {latest&&<div className="ul-update-latest"><span>Published version</span><strong>{latest}</strong></div>}
    <div className={'ul-update-status'+(result?.status==='update-available'?' available':'')} role="status">{updating?(relaunch.phase==='installing'?'Preparing the verified update. Keep this window open.':'Relaunching the same workspace...'):busy?'Checking npm...':statusText(result)}{result?.checkedAt&&<small>Checked {new Date(result.checkedAt).toLocaleString()}</small>}</div>
    {(error||relaunch?.phase==='failed')&&<p className="ul-update-error" role="alert">{error||relaunch.message}</p>}
    <div className="ul-update-actions" role="group" aria-label="Update actions">
    <button type="button" className="ul-update-check" onClick={checkNow} disabled={busy||updating||!info}>{busy?'Checking...':'Check for updates'}</button>
    <button type="button" className="ul-update-check" onClick={confirmRelaunch} disabled={!relaunch?.available||result?.status!=='update-available'||!result.relaunchToken||updating||busy||relaunch?.phase==='failed'}>{updating?'Updating...':'Update & relaunch'}</button>
      <button type="button" className="ul-update-check" onClick={openReleaseNotes}>What's new</button>
    </div>
    {relaunch?.projectGuidance==='updated'&&<p role="status">Project guidance refreshed. Your design files were preserved.</p>}
    {relaunch?.projectGuidance==='failed'&&<p role="alert">UILoom updated, but project guidance needs attention. Run <code>uiloom update</code> from the project.</p>}
    {relaunch?.reason?<p>{relaunch.reason}</p>:result?.status==='update-available'&&<p>Installs the checked release, reopens this workspace and refreshes managed guidance for an initialized project. Save your work before updating.</p>}
    {result?.status==='update-available'&&<CopyCommand command={result.command}/>}
    <label className="ul-update-preference"><input type="checkbox" checked={onOpen} onChange={e=>changePreference(e.target.checked)}/><span><strong>Check when this workspace opens</strong><small>Optional: make one request to npm on startup. UILoom never installs updates automatically.</small></span></label>
  </div>;
}
// One check per workspace page load only if the user explicitly opts in. No polling.
export function UpdateNotice(){
  const [result,setResult]=useState(null);
  useEffect(()=>{if(!preference())return;let active=true;check().then(v=>{if(active&&v.status==='update-available')setResult(v)}).catch(()=>{});return()=>{active=false}},[]);
  if(!result)return null;
  return <aside className="ul-update-notice" role="status" onPointerDown={e=>e.stopPropagation()}><div><strong>UILoom {result.latest} is available</strong><p>Installed: {result.installed}. Open About &amp; Updates when ready.</p></div><CopyCommand command={result.command}/><button type="button" onClick={()=>setResult(null)} aria-label="Dismiss update notice">Dismiss</button></aside>;
}
