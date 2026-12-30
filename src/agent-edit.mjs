import {readFile,writeFile,unlink,rename} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {fileInfo} from './workspace.mjs';
import {AGENT_ACTIVITY_ENABLED} from './agent-activity.mjs';

const lockFile=root=>path.join(root,'.agent-edit.json');
const progressFile=(root,id)=>path.join(root,'.agent-edit-progress-'+id+'.json');
export async function editStatus(root,{includeExperimentalProgress=AGENT_ACTIVITY_ENABLED}={}){
 const file=lockFile(root),info=await fileInfo(file);
 if(!info)return null;
 if(!info.isFile())return {id:null,startedAt:null,invalid:true};
 try{
  const data=JSON.parse(await readFile(file,'utf8'));
  if(typeof data.id!=='string'||!/^\w{8}(?:-\w{4}){3}-\w{12}$/.test(data.id)||!Number.isFinite(Date.parse(data.startedAt)))throw Error('Invalid lock');
  let progress;
  if(includeExperimentalProgress)try{const p=JSON.parse(await readFile(progressFile(root,data.id),'utf8'));if(typeof p.message==='string'&&p.message.length<=180&&Number.isFinite(Date.parse(p.updatedAt))&&(p.target===undefined||typeof p.target==='string'&&p.target.length<=180)&&(p.element===undefined||typeof p.element==='string'&&/^[a-zA-Z0-9_.:-]{1,80}$/.test(p.element)))progress=p}catch{}
  return {id:data.id,startedAt:data.startedAt,...(progress&&{progress})};
 }catch(error){if(error.code==='ENOENT')return null;return {id:null,startedAt:null,invalid:true}}
}
export async function beginEdit(root){
 const session={id:randomUUID(),startedAt:new Date().toISOString()};
 try{await writeFile(lockFile(root),JSON.stringify(session)+'\n',{flag:'wx'})}
 catch(error){if(error.code==='EEXIST')throw Error('Agent editing is already active. Run uiloom edit status.');throw error}
 return session;
}
export async function reportEditProgress(root,id,message,target,element){
 const current=await editStatus(root);
 if(!current||current.invalid||current.id!==id)throw Error('Editing session changed; run uiloom edit status.');
 const text=String(message??'').trim();
 if(!text||text.length>180||/[\r\n\x00-\x1f]/.test(text))throw Error('Progress must be one short message (1–180 characters).');
 if(target!==undefined&&(!target||target.length>180||/[\r\n\x00-\x1f]/.test(target)))throw Error('Use a valid preview ID.');
 if(element!==undefined&&(!target||! /^[a-zA-Z0-9_.:-]{1,80}$/.test(element)))throw Error('Use a stable element ID and preview ID.');
 const progress={message:text,...(target&&{target}),...(element&&{element}),updatedAt:new Date().toISOString()};
 const file=progressFile(root,id),temp=file+'.'+randomUUID()+'.tmp';
 try{await writeFile(temp,JSON.stringify(progress)+'\n',{flag:'wx'});await rename(temp,file)}finally{await unlink(temp).catch(()=>{})}
 return progress;
}
export async function endEdit(root,id,{recover=false}={}){
 const current=await editStatus(root);
 if(!current)throw Error('No active agent editing session.');
 if(current.invalid?!recover:current.id!==id)throw Error('Editing session changed; run uiloom edit status and check the session ID.');
 const info=await fileInfo(lockFile(root));
 if(!info?.isFile())throw Error('Invalid editing lock path. No changes made.');
 await unlink(lockFile(root));
 if(current.id)await unlink(progressFile(root,current.id)).catch(()=>{});
 return current;
}
export async function requireEditable(root){
 if(await editStatus(root))throw Object.assign(Error('Agent editing is active. Workspace is temporarily read-only.'),{code:'AGENT_EDITING'});
}
