import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile, realpath, lstat, mkdtemp, copyFile, rm, access } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import { execFile, fork } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes } from 'node:crypto';
import { assertNoOtherServers } from './project-registry.mjs';
import { checkInstalledUpdate } from './updates.mjs';

const run=promisify(execFile);
const packageRoot=fileURLToPath(new URL('../',import.meta.url));
const helper=fileURLToPath(new URL('./relaunch-helper.mjs',import.meta.url));
export const unsupportedUpdate='Update & relaunch requires a global npm installation started with uiloom start. Use the terminal command instead.';

export async function detectGlobalInstall(){
  try{
    const nodeDirs=new Set([path.dirname(process.execPath),path.dirname(await realpath(process.execPath))]);
    const candidates=[...nodeDirs].flatMap(dir=>[path.join(dir,'node_modules/npm/bin/npm-cli.js'),path.resolve(dir,'../lib/node_modules/npm/bin/npm-cli.js')]);
    if(process.platform!=='win32')candidates.push('/usr/share/nodejs/npm/bin/npm-cli.js');
    let npm;
    for(const file of candidates){try{await access(file);npm=await realpath(file);break}catch{}}
    if(!npm)return null;
    const {stdout}=await run(process.execPath,[npm,'root','--global'],{cwd:homedir(),timeout:5000,windowsHide:true});
    const globalRoot=await realpath(stdout.trim());
    const installed=path.join(globalRoot,'uiloom');
    const metadata=JSON.parse(await readFile(path.join(installed,'package.json'),'utf8'));
    if(!(await lstat(installed)).isDirectory()||await realpath(packageRoot)!==await realpath(installed)||metadata.name!=='uiloom'||metadata.bin?.uiloom!=='src/cli.mjs')return null;
    return {globalRoot,installed,npm,version:metadata.version};
  }catch{return null}
}

export function createRelaunchController({detect=detectGlobalInstall,check=checkInstalledUpdate,launch=launchHelper,report=null,guard=assertNoOtherServers}={}){
  let capability, token=null, authorizedVersion=null, tokenExpires=0, running=false, state=report??{phase:'idle'};
  const install=()=>capability??=detect();
  return {
    get busy(){return running},
    async status(){const found=await install();return {...state,available:!!found,...(!found?{reason:unsupportedUpdate}:{})}},
    async authorize(result){
      const found=await install();
      if(!found||running||result.status!=='update-available'||result.installed!==found.version)return result;
      token=randomBytes(32).toString('hex');authorizedVersion=result.latest;tokenExpires=Date.now()+120000;
      return {...result,relaunchToken:token};
    },
    async begin(input,context){
      if(!input||Object.keys(input).length!==2||input.confirm!==true||typeof input.token!=='string'||input.token!==token||Date.now()>=tokenExpires)throw new Error('Check for updates and confirm the verified release first.');
      if(running)throw new Error('An update is already in progress.');
      const installInfo=await install();
      if(!installInfo)throw new Error(unsupportedUpdate);
      // Reserve the job before another concurrent request can reuse the authorization.
      if(running||input.token!==token)throw new Error('An update is already in progress.');
      running=true;token=null;
      try{
        const current=await check();
        if(current.status!=='update-available'||current.latest!==authorizedVersion||current.installed!==installInfo.version)throw new Error('The available release changed. Check again before updating.');
        await guard(context.directory);
        state={phase:'installing',target:current.latest,previousVersion:current.installed};
        launch({...installInfo,target:current.latest,directory:context.directory,port:context.port,parentPid:process.pid},
          async()=>{await guard(context.directory);state={...state,phase:'relaunching'};return context.close()},
          message=>{running=false;state={...state,phase:'failed',message}},context.reopen);
        return state;
      }catch(error){running=false;throw error}
    }
  };
}

async function launchHelper(config,close,onFailure,reopen){
  let temp,child,committed=false,finished=false;
  const fail=async message=>{
    if(finished)return;finished=true;
    if(!committed){
      if(child?.connected)child.send({type:'abort'});
      if(!child&&temp)await rm(temp,{recursive:true,force:true}).catch(()=>{});
      onFailure(message);
    }
  };
  try{
    temp=await mkdtemp(path.join(tmpdir(),'uiloom-relaunch-'));
    const entry=path.join(temp,'helper.mjs');
    await copyFile(helper,entry);
    child=fork(entry,[],{detached:true,windowsHide:true,stdio:['ignore','ignore','ignore','ipc'],cwd:temp});
    child.on('error',()=>fail('Could not start the update helper. The current version was kept.'));
    child.on('exit',()=>fail('The update helper stopped. The current version was kept.'));
    child.on('message',async message=>{
      if(message?.type==='failed'){await fail(message.message);return}
      if(message?.type!=='ready'||finished)return;
      try{
        await close();
        if(finished){await reopen?.().catch(()=>{});return}
        committed=true;finished=true;
        child.send({type:'commit'},async error=>{
          if(error){onFailure('Could not hand over the relaunch. Reopening the current version.');await reopen?.().catch(()=>onFailure('Could not reopen the current version. Run uiloom start.'));return}
          child.disconnect();child.unref();
          // Only the detached CLI worker can reach this path. Exit to release Windows package handles.
          process.exit(0);
        });
      }catch{await fail('Could not close the workspace safely. The current version was kept.')}
    });
    child.send({type:'start',config});
  }catch{await fail('Could not prepare the update. The current version was kept.')}
}
