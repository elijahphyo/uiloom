import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, readdir, unlink, realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileInfo, defaultWorkspace } from './workspace.mjs';

const directory=()=>path.join(process.env.UILOOM_HOME||path.join(homedir(),'.uiloom'),'projects');
export const isRegistryWorkspace=root=>[path.join(homedir(),'.uiloom'),...(process.env.UILOOM_HOME?[path.resolve(process.env.UILOOM_HOME)]:[])].some(global=>path.relative(global,root)==='');
export const workspaceId=root=>createHash('sha256').update(root).digest('hex');
const file=root=>path.join(directory(),workspaceId(root)+'.json');
const identityFile=root=>path.join(root,'.project.json');
const fold=name=>name.normalize('NFKC').toLowerCase();
async function atomic(file,value){
  const temp=file+'.'+randomUUID()+'.tmp';
  try{await writeFile(temp,JSON.stringify(value)+'\n',{flag:'wx'});await rename(temp,file)}
  finally{await unlink(temp).catch(()=>{})}
}
export async function identity(root){
  const metadata=identityFile(root),info=await fileInfo(metadata);
  if(!info)return null;
  if(!info.isFile())throw new Error('Project identity must be a regular file.');
  const data=JSON.parse(await readFile(metadata,'utf8'));
  if(typeof data.name!=='string'||!data.name.trim()||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(data.id))throw new Error('Invalid project identity.');
  return data;
}
export async function record(root){
  try{const data=JSON.parse(await readFile(file(root),'utf8'));return data.root===root?data:null}catch(error){if(error.code==='ENOENT')return null;throw error}
}
export async function saveRecord(root,fields){
  await mkdir(directory(),{recursive:true});await atomic(file(root),{...await record(root),...fields,root});
}
export async function forget(root){await unlink(file(root)).catch(error=>{if(error.code!=='ENOENT')throw error})}
export async function projects(){
  const filenames=await readdir(directory()).catch(error=>{if(error.code==='ENOENT')return [];throw error});
  const result=[];
  for(const name of filenames.filter(n=>/^[a-f0-9]{64}\.json$/.test(n))){
    const item=JSON.parse(await readFile(path.join(directory(),name),'utf8'));
    if(item.name&&typeof item.root==='string'&&!isRegistryWorkspace(item.root)&&name===workspaceId(item.root)+'.json'){
      const info=await fileInfo(item.root);
      const available=!!(info?.isDirectory()&&await realpath(item.root)===item.root);
      const actual=available?await identity(item.root).catch(()=>null):null;
      result.push({...item,available:available&&(!item.id||actual?.id===item.id)});
    }
  }
  return result.sort((a,b)=>a.name.localeCompare(b.name)||a.root.localeCompare(b.root));
}
export async function register(root,name,{explicit=false}={}){
  if(isRegistryWorkspace(root))throw Error('The global UILoom registry is not a project workspace.');
  if(!name?.trim()||name.length>100||/[\x00-\x1f\x7f]/.test(name))throw new Error('Use a project name of 1–100 printable characters.');
  const previous=await identity(root),all=await projects();
  const other=previous&&all.find(p=>p.id===previous.id&&p.root!==root);
  const duplicate=other?.available;
  if(duplicate&&!explicit)throw new Error('This is a copy of '+other.name+'. Run uiloom init "New unique name" to register it separately.');
  const id=duplicate?randomUUID():previous?.id??randomUUID();
  if(all.some(p=>p.id!==id&&p.root!==root&&fold(p.name)===fold(name.trim())))throw new Error('Project name already exists: '+name+'. Choose a unique name.');
  if(!previous||previous.id!==id||previous.name!==name.trim())await atomic(identityFile(root),{id,name:name.trim()});
  await saveRecord(root,{id,name:name.trim()});
  if(other&&!duplicate)await forget(other.root);
  return {root:path.dirname(root),workspace:root,id,name:name.trim()};
}
export async function resolveLocal(cwd){
  let root=await realpath(cwd);
  for(;;){
    const workspace=await defaultWorkspace(root);
    if(isRegistryWorkspace(workspace))return null;
    if(await fileInfo(workspace)){
      const data=await identity(workspace),entry=await record(workspace);
      if(data&&entry?.id===data.id&&entry.name===data.name)return {root,workspace,...data};
      return register(workspace,data?.name??path.basename(root));
    }
    const parent=path.dirname(root);if(parent===root)return null;root=parent;
  }
}
export async function probe(root,port){
  try{const response=await fetch('http://127.0.0.1:'+port+'/__uiloom/server',{signal:AbortSignal.timeout(600)});
    if(response.ok){const status=await response.json();if(status.workspace===workspaceId(root)&&typeof status.runtime==='string')return status}
  }catch{}
  return null;
}
export async function running(root,fallback){
  const entry=await record(root);
  for(const port of new Set([entry?.port,fallback].filter(n=>Number.isInteger(n)&&n>0&&n<=65535)))if(await probe(root,port))return port;
  return null;
}
export async function stopServer(root,port){
  if(!await probe(root,port))return false;
  const response=await fetch('http://127.0.0.1:'+port+'/__uiloom/server',{method:'POST',headers:{'x-uiloom-restart':workspaceId(root)},signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw new Error('The project server could not stop. It may be updating; retry shortly.');
  return true;
}

export function portFor(directory){
  const value=path.resolve(directory);
  let hash=0;
  for(let i=0;i<value.length;i++)hash=(hash*31+value.charCodeAt(i))>>>0;
  return 42000+hash%10000;
}
export async function assertNoOtherServers(except=null){
  const files=await readdir(directory()).catch(error=>{if(error.code==='ENOENT')return [];throw error});
  const records=await Promise.all(files.filter(n=>/^[a-f0-9]{64}\.json$/.test(n)).map(async name=>JSON.parse(await readFile(path.join(directory(),name),'utf8'))));
  const active=await Promise.all(records.filter(p=>typeof p.root==='string'&&p.root!==except).map(async p=>await running(p.root,portFor(p.root))?p.name??p.root:null));
  if(active.some(Boolean))throw new Error('Stop other running UILoom workspaces first: '+active.filter(Boolean).join(', ')+'. No changes were made.');
}
