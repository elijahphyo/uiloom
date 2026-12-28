/* Standalone trusted helper copied outside the package before updating it. */
import path from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { mkdir,mkdtemp,readFile,realpath,rename,rm,unlink,rmdir } from 'node:fs/promises';
import { execFile,fork } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';

const run=promisify(execFile);
const versionPattern=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const isVersion=v=>typeof v==='string'&&v.length<=100&&versionPattern.test(v);

export async function validatePackage(directory,version){
  const manifest=JSON.parse(await readFile(path.join(directory,'package.json'),'utf8'));
  if(manifest.name!=='uiloom'||manifest.version!==version||manifest.bin?.uiloom!=='src/cli.mjs')throw new Error('Unexpected package identity.');
  const localRequire=createRequire(path.join(directory,'package.json'));
  const nested=await realpath(path.join(directory,'node_modules'));
  for(const dep of Object.keys(manifest.dependencies??{})){
    const resolved=await realpath(localRequire.resolve(dep));
    if(!resolved.startsWith(nested+path.sep))throw new Error('Staged dependency is not isolated.');
  }
  const {stdout}=await run(process.execPath,[path.join(directory,'src','cli.mjs'),'--version'],{cwd:directory,windowsHide:true,timeout:15000});
  if(stdout.trim()!==version)throw new Error('Staged launcher returned an unexpected version.');
  await run(process.execPath,['--input-type=module','-e','await import(process.argv[1])',pathToFileURL(path.join(directory,'src','serve.mjs')).href],{cwd:directory,windowsHide:true,timeout:15000});
}

export async function npmStage(config,stage){
  await run(process.execPath,[config.npm,'install','--prefix',stage,'--registry=https://registry.npmjs.org/','--ignore-scripts','--install-strategy=nested','--no-audit','--no-fund','--package-lock=false','--save-exact','uiloom@'+config.target],{
    cwd:stage,windowsHide:true,timeout:240000,maxBuffer:1024*1024
  });
  const packageDir=path.join(stage,'node_modules','uiloom');
  await validatePackage(packageDir,config.target);
  return packageDir;
}

async function relaunch(config,version,report){
  const entry=path.join(config.installed,'src','cli.mjs');
  const child=fork(entry,['--serve',config.directory,'--relaunch'],{detached:true,windowsHide:true,stdio:['ignore','ignore','ignore','ipc'],cwd:config.directory});
  try{
    const url=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('Workspace relaunch timed out.')),15000);
      const finish=(error,value)=>{clearTimeout(timer);error?reject(error):resolve(value)};
      child.once('error',finish);child.once('exit',()=>finish(new Error('Workspace worker exited.')));
      child.on('message',message=>message?.url?finish(null,message.url):finish(new Error('Workspace worker failed.')));
      child.send({report,port:config.port});
    });
    if(url!=='http://127.0.0.1:'+config.port+'/index.html')throw new Error('Workspace reopened at an unexpected address.');
    const result=await (await fetch(new URL('/__uiloom/version',url),{signal:AbortSignal.timeout(5000)})).json();
    if(result.installed!==version)throw new Error('Relaunched workspace version could not be verified.');
    child.unref();
  }catch(error){
    if(child.exitCode===null){child.kill();await Promise.race([once(child,'exit').catch(()=>{}),delay(5000)])}
    throw error;
  }
}

// A staging failure never changes the active package; a failed launch restores its old directory before retry.
export async function replaceAndRelaunch(config,stage,packageDir,{launch=relaunch}={}){
  const backup=path.join(stage,'previous-uiloom');
  let backedUp=false,swapped=false;
  try{
    await rename(config.installed,backup);backedUp=true;
    await rename(packageDir,config.installed);swapped=true;
    await launch(config,config.target,{phase:'complete',target:config.target,previousVersion:config.version});
    return {ok:true};
  }catch{
    try{
      if(swapped)await rename(config.installed,path.join(stage,'failed-uiloom'));
      if(backedUp)await rename(backup,config.installed);
      await launch(config,config.version,{phase:'failed',recovered:true,target:config.target,message:'The update could not be started. The previous version was restored.'});
      return {ok:false,recovered:true};
    }catch{return {ok:false,recovered:false}}
  }
}

async function helperMain(config){
  if(!isVersion(config?.version)||!isVersion(config?.target)||config.target===config.version||
     config.installed!==path.join(config.globalRoot,'uiloom')||await realpath(config.globalRoot)!==config.globalRoot||
     !Number.isInteger(config.port)||!Number.isInteger(config.parentPid))throw new Error('Invalid update configuration.');
  const lock=path.join(config.globalRoot,'.uiloom-update-lock');
  let locked=false,stage,keepStage=false;
  try{
    await mkdir(lock);locked=true;
    stage=await mkdtemp(path.join(config.globalRoot,'.uiloom-stage-'));
    const packageDir=await npmStage(config,stage);
    // Check the exact old installation is still in place before asking its worker to stop.
    if(JSON.parse(await readFile(path.join(config.installed,'package.json'),'utf8')).version!==config.version)throw new Error('Installed version changed during update.');
    const commit=new Promise(resolve=>{
      process.once('message',message=>resolve(message?.type==='commit'));
      process.once('disconnect',()=>resolve(false));
    });
    process.send({type:'ready'});
    if(!await commit)return;
    // The owning worker closes its listener and exits to release any Windows handles.
    let stopped=false;
    for(let i=0;i<100;i++){
      try{process.kill(config.parentPid,0)}catch(error){if(error.code==='ESRCH'){stopped=true;break}throw error}
      await delay(50);
    }
    if(!stopped)return; // Never replace the package while its owning worker is still alive.
    const result=await replaceAndRelaunch(config,stage,packageDir);
    keepStage=!result.ok&&!result.recovered;
  }catch{
    if(process.connected)process.send({type:'failed',message:'The verified release could not be staged. The current installation was kept.'});
  }finally{
    if(stage&&!keepStage)await rm(stage,{recursive:true,force:true}).catch(()=>{});
    if(locked)await rm(lock,{recursive:true,force:true}).catch(()=>{});
  }
}

if(process.send&&process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  process.once('message',async message=>{
    if(message?.type!=='start')return;
    try{await helperMain(message.config)}catch{if(process.connected)process.send({type:'failed',message:'Update preparation failed. The current version was kept.'})}
    finally{if(process.connected)process.disconnect();const entry=fileURLToPath(import.meta.url),directory=path.dirname(entry);if(path.basename(entry)==='helper.mjs'&&path.basename(directory).startsWith('uiloom-relaunch-')&&path.dirname(directory)===path.resolve(tmpdir())){await unlink(entry).catch(()=>{});await rmdir(directory).catch(()=>{})}}
  });
}
