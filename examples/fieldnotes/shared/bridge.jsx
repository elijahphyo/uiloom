import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {sharedFields} from './session.mjs';
const initial={name:'Alex Morgan',alerts:true,quiet:false,weeklyHours:12.5,confirmReset:false,activityStatus:'ready',activityResult:'success',plan:'free',notificationCount:0};
function post(type,patch){
 if(window.parent!==window)window.parent.postMessage({type,...(patch&&{patch})},'*');
}
function localFields({name,alerts,quiet,weeklyHours,plan,notificationCount,...local}={}){return local}
function fixtureData(fixture,previous){
 return {...initial,...localFields(fixture),...sharedFields(fixture),...sharedFields(previous)};
}
function useResetDialog(open,update,navigate){
 const trigger=useRef(null),cancel=useRef(null),confirm=useRef(null);
 const wasOpen=useRef(false);
 useLayoutEffect(()=>{
  // Only the interactive frame owns keyboard focus. Keep the canvas previews passive.
  const params=new URLSearchParams(location.search);
  if(params.has('__board_preview')||params.has('__board_measure'))return;
  if(open)cancel.current?.focus({preventScroll:true});
  else if(wasOpen.current)trigger.current?.focus({preventScroll:true});
  wasOpen.current=open;
 },[open]);
 const dismiss=()=>navigate('cancel-reset');
 const accept=()=>{
  update({alerts:initial.alerts,quiet:initial.quiet});
  navigate('confirm-reset');
 };
 function handleKeys(event){
  if(event.key==='Escape'){
   event.preventDefault();
   event.stopPropagation();
   dismiss();
  }else if(event.key==='Tab'){
   event.preventDefault();
   (document.activeElement===cancel.current?confirm.current:cancel.current)?.focus();
  }
 }
 return {open,trigger,cancel,confirm,dismiss,accept,handleKeys};
}
export function useFieldnotes({fixture={},navigate,variant}) {
 const [result,setResult]=useState(()=>window.__UILOOM_TWEAKS__?.activityResult);
 useEffect(()=>{
  const onChange=event=>setResult(event.detail.activityResult);
  window.addEventListener('uiloom:tweaks',onChange);
  setResult(window.__UILOOM_TWEAKS__?.activityResult);
  return ()=>window.removeEventListener('uiloom:tweaks',onChange);
 },[]);
 const key=JSON.stringify([variant,localFields(fixture)]);
 const [record,setRecord]=useState(()=>({key,data:fixtureData(fixture)}));
 let data=record.data;
 // React re-renders this component before committing when its fixture changes: no stale frame or session reset.
 if(record.key!==key){
  data=fixtureData(fixture,record.data);
  setRecord({key,data});
 }
 useEffect(()=>{
  function receive(event){
   if(event.source!==window.parent||event.data?.type!=='uiloom:session')return;
   const shared=sharedFields(event.data.state);
   if(Object.keys(shared).length)setRecord(previous=>({...previous,data:{...previous.data,...shared}}));
   if(event.data.changedKey==='notificationCount'&&shared.notificationCount===0&&window.__UILOOM__?.variant==='notification')navigate('notification-cleared');
  }
  window.addEventListener('message',receive);
  post('uiloom:ready');
  return ()=>window.removeEventListener('message',receive);
 },[]);
 useLayoutEffect(()=>{
  if(data.activityStatus!=='loading'||new URLSearchParams(location.search).has('__board_preview'))return;
  const outcome=result??(['success','empty','error','partial','blocked'].includes(data.activityResult)?data.activityResult:'success');
  const id=setTimeout(()=>navigate('activity-'+outcome),1200);
  return ()=>clearTimeout(id);
 },[key,data.activityStatus,data.activityResult,result,navigate]);
 const update=patch=>{
  if(patch.activityStatus==='loading'){
   if(patch.activityResult)post('uiloom:state',{activityResult:patch.activityResult});
   navigate('refresh');return;
  }
  const shared=sharedFields(patch);
  setRecord(previous=>({...previous,data:{...previous.data,...localFields(patch),...shared}}));
  if(Object.keys(shared).length)post('uiloom:state',shared);
  if(shared.notificationCount===0&&window.__UILOOM__?.variant==='notification')navigate('notification-cleared');
 };
 // Navigation can remount Home with unread messages already in the session.
 // Enter the shared notification state for both restored counts and new events.
 useEffect(()=>{
  if(!['app-home','site-home'].includes(window.__UILOOM__?.screen))return;
  if(['default','plan-pro','plan-team'].includes(variant)&&data.notificationCount>0)navigate('notification-received');
 },[variant,data.notificationCount,navigate]);
 const eventCount=useRef(data.notificationCount);eventCount.current=data.notificationCount;
 useEffect(()=>{
  function eventAction(event){const key=event.detail?.key;if(!['receive-notification','read-notifications'].includes(key))return;
   const notificationCount=key==='read-notifications'?0:Math.min(99,eventCount.current+1);eventCount.current=notificationCount;
   const patch={notificationCount};setRecord(previous=>({...previous,data:{...previous.data,...patch}}));post('uiloom:state',patch);
   if(notificationCount===0&&window.__UILOOM__?.variant==='notification')navigate('notification-cleared');
  }
  window.addEventListener('uiloom:event',eventAction);return()=>window.removeEventListener('uiloom:event',eventAction);
 },[]);
 const reset=useResetDialog(data.confirmReset,update,navigate);
 return {data,update,navigate,reset,goBack:()=>navigate('back')};
}
