#!/usr/bin/env node
// Launch from the owning project, independently of any agent or PATH registration.
import { fork } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { initWorkspace } from './init.mjs';

const entry = fileURLToPath(import.meta.url);
const usage = 'Usage: uiloom init\n       uiloom start [--project <design-workspace-directory>]\n       uiloom instructions design|handoff';

async function init() {
  const {workspace,updated}=await initWorkspace(process.cwd());
  console.log('UILoom workspace: '+workspace);
  console.log(updated?'Added or updated managed AGENTS.md guidance.':'Managed AGENTS.md guidance is already up to date.');
  console.log('Run uiloom start to open the local workspace.');
}

async function instructions(kind) {
  const base=path.resolve(path.dirname(entry),'..','instructions');
  const file=path.join(base,kind+'.md');
  const body=await readFile(file,'utf8').catch(error=>{
    if(error.code==='ENOENT')throw new Error('Bundled '+kind+' instructions are missing. Install the complete UILoom npm package.');
    throw error;
  });
  console.log('Instruction file: '+file+'\nResolve relative references from: '+base+'\n\n'+body);
}

async function worker(directory) {
  try {
    const { openServer } = await import('./serve.mjs');
    const url = await openServer(directory);
    process.send({url}, () => process.disconnect());
  } catch (error) {
    process.send({error:error.message}, () => process.disconnect());
    process.exitCode = 1;
  }
}

async function start(directory) {
  const child = fork(entry,['--serve',directory],{
    detached:true,windowsHide:true,stdio:['ignore','ignore','ignore','ipc']
  });
  return new Promise((resolve,reject)=>{
    let settled=false;
    function finish(error,url) {
      if(settled)return;
      settled=true;clearTimeout(timer);
      if(error){child.kill();reject(error);}
      else {child.unref();resolve(url);}
    }
    const timer=setTimeout(()=>finish(new Error('Timed out starting the workspace. Try the foreground serve command for diagnostics.')),15000);
    child.once('error',error=>finish(error));
    child.once('exit',code=>finish(new Error('Workspace server exited before reporting readiness ('+code+').')));
    child.on('message',message=>{
      if(typeof message?.url==='string'&&/^http:\/\/127\.0\.0\.1:\d+\/index\.html$/.test(message.url))finish(null,message.url);
      else if(typeof message?.error==='string')finish(new Error(message.error));
      else finish(new Error('Workspace server returned an invalid response.'));
    });
  });
}

const args=process.argv.slice(2);
if(args.length===2&&args[0]==='--serve'&&process.send) {
  await worker(args[1]);
}else{
  try{
    if(args[0]==='start'&&(args.length===1||(args.length===3&&args[1]==='--project'&&args[2])))console.log(await start(args[2]?path.resolve(args[2]):(await initWorkspace(process.cwd())).workspace));
    else if(args[0]==='init'&&args.length===1)await init();
    else if(args[0]==='instructions'&&args.length===2&&['design','handoff'].includes(args[1]))await instructions(args[1]);
    else throw new Error(usage);
  }catch(error){console.error('UILoom: '+error.message);process.exitCode=1;}
}
