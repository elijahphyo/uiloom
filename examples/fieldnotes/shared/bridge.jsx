import {useEffect,useLayoutEffect,useState} from 'react';
import {sharedFields} from './session.mjs';
const initial={name:'Alex Morgan',alerts:true,quiet:false,weeklyHours:12.5,confirmReset:false,activityStatus:'ready',activityResult:'success'};
function post(type,patch){
 if(window.parent!==window)window.parent.postMessage({type,...(patch&&{patch})},'*');
}
function localFields({name,alerts,quiet,weeklyHours,...local}={}){return local}
function fixtureData(fixture,previous){
 return {...initial,...localFields(fixture),...sharedFields(fixture),...sharedFields(previous)};
}
export function useFieldnotes({fixture={},navigate,variant}) {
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
  }
  window.addEventListener('message',receive);
  post('uiloom:ready');
  return ()=>window.removeEventListener('message',receive);
 },[]);
 useLayoutEffect(()=>{
  if(data.activityStatus!=='loading')return;
  const outcome=['success','empty','error','partial','blocked'].includes(data.activityResult)?data.activityResult:'success';
  const id=setTimeout(()=>navigate('activity-'+outcome),1200);
  return ()=>clearTimeout(id);
 },[key,data.activityStatus,data.activityResult,navigate]);
 const update=patch=>{
  if(patch.activityStatus==='loading'){navigate('refresh');return}
  const shared=sharedFields(patch);
  setRecord(previous=>({...previous,data:{...previous.data,...localFields(patch),...shared}}));
  if(Object.keys(shared).length)post('uiloom:state',shared);
 };
 return {data,update,navigate,goBack:()=>navigate('back')};
}
