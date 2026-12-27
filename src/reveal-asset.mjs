import { spawn } from 'node:child_process';
import { lstat } from 'node:fs/promises';
import path from 'node:path';
import { readInventory } from './inventory.mjs';
import { workspaceFile } from './workspace.mjs';

// Only the user's explicit click on an indexed project-local asset may launch
// the platform file manager. Never open a URL or execute the asset itself.
export async function revealAsset(root,relative,{platform=process.platform,environment=process.env,spawnImpl=spawn}={}){
  if(typeof relative!=='string'||relative.length>1000||!relative.startsWith('assets/')||
    !(await readInventory(root)).assets.some(item=>item.path===relative))throw new Error('Only existing project assets can be revealed.');
  const absolute=await workspaceFile(root,relative).catch(()=>null);
  const info=absolute&&await lstat(absolute).catch(()=>null);
  if(!info?.isFile()||info.isSymbolicLink())throw new Error('Asset must be a regular project-local file.');
  let executable,args,mode;
  if(platform==='win32'){
    // Fixed system executable, never searched in an untrusted project directory.
    executable=path.win32.join(environment.SystemRoot||'C:\\Windows','explorer.exe');
    args=['/select,',absolute];mode='file';
  }else if(platform==='darwin'){
    executable='/usr/bin/open';args=['-R',absolute];mode='file';
  }else if(platform==='linux'&&(environment.DISPLAY||environment.WAYLAND_DISPLAY)){
    executable='/usr/bin/xdg-open';args=[path.dirname(absolute)];mode='folder';
  }else throw new Error('No supported graphical file manager is available. Copy the asset path instead.');
  return new Promise((resolve,reject)=>{
    const failure=()=>reject(new Error('Could not launch the file manager. Copy the asset path instead.'));
    let child;
    try{child=spawnImpl(executable,args,{shell:false,detached:true,stdio:'ignore',windowsHide:false})}catch{failure();return}
    child.once('error',failure);
    child.once('spawn',()=>{child.unref();resolve({requested:true,mode})});
  });
}
