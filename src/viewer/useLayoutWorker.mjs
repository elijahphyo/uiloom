import {useLayoutEffect,useRef,useState} from 'react';

// Only the worker computes layout. The viewer owns the project, revision and
// write queue. No pending job may outlive the snapshot that started it.
export function useLayoutWorker({manifest,scope,flowId,view,heights,disabled,canApply,apply,notify}){
 const job=useRef(null);
 const [running,setRunning]=useState(false);
 function cancel(){
  if(!job.current)return;
  job.current.terminate();
  job.current=null;
  setRunning(false);
 }
 useLayoutEffect(()=>cancel,[manifest,scope,flowId,view,disabled]);
 function start(layoutKind){
  if(disabled||job.current||!canApply())return;
  const url=URL.createObjectURL(new Blob([__UILOOM_LAYOUT_WORKER__],{type:'text/javascript'}));
  try{
   const worker=new Worker(url);
   job.current=worker;
   setRunning(true);
   worker.onerror=()=>{
    if(job.current!==worker)return;
    cancel();
    notify('Could not organize this canvas. No changes were made.');
   };
   worker.onmessage=async({data})=>{
    if(job.current!==worker)return;
    if(!data||!canApply()){cancel();return}
    // The agent can acquire the lock between watcher polls. The server
    // still enforces both the lock and If-Match on the actual save.
    try{
     const response=await fetch('/__uiloom/edit-status',{cache:'no-store'});
     if(!response.ok)throw Error();
     const locked=await response.json();
     if(job.current!==worker)return;
     cancel();
     if(!locked&&canApply())apply({...manifest,...data});
    }catch{
     if(job.current!==worker)return;
     cancel();
     notify('Could not verify editing status. No changes were made.');
    }
   };
   worker.postMessage({graph:manifest,heights,scope:scope===null?manifest.devices.map(d=>d.id):[scope],flowId,layoutKind});
  }catch{
   cancel();
   notify('Could not start layout. No changes were made.');
  }finally{URL.revokeObjectURL(url)}
 }
 return {running,start,cancel};
}
