import {readFile,writeFile,unlink} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {fileInfo} from './workspace.mjs';

const lockFile=root=>path.join(root,'.agent-edit.json');
export async function editStatus(root){
 const file=lockFile(root),info=await fileInfo(file);
 if(!info)return null;
 if(!info.isFile())return {id:null,startedAt:null,invalid:true};
 try{
  const data=JSON.parse(await readFile(file,'utf8'));
  if(typeof data.id!=='string'||!/^\w{8}(?:-\w{4}){3}-\w{12}$/.test(data.id)||!Number.isFinite(Date.parse(data.startedAt)))throw Error('Invalid lock');
  return {id:data.id,startedAt:data.startedAt};
 }catch(error){if(error.code==='ENOENT')return null;return {id:null,startedAt:null,invalid:true}}
}
export async function beginEdit(root){
 const session={id:randomUUID(),startedAt:new Date().toISOString()};
 try{await writeFile(lockFile(root),JSON.stringify(session)+'\n',{flag:'wx'})}
 catch(error){if(error.code==='EEXIST')throw Error('Agent editing is already active. Run uiloom edit status.');throw error}
 return session;
}
export async function endEdit(root,id,{recover=false}={}){
 const current=await editStatus(root);
 if(!current)throw Error('No active agent editing session.');
 if(current.invalid?!recover:current.id!==id)throw Error('Editing session changed; run uiloom edit status and check the session ID.');
 const info=await fileInfo(lockFile(root));
 if(!info?.isFile())throw Error('Invalid editing lock path. No changes made.');
 await unlink(lockFile(root));
 return current;
}
export async function requireEditable(root){
 if(await editStatus(root))throw Object.assign(Error('Agent editing is active. Workspace is temporarily read-only.'),{code:'AGENT_EDITING'});
}
