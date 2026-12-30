#!/usr/bin/env node
// Launch from the owning project, independently of any agent or PATH registration.
import { fork,execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createInterface } from 'node:readline/promises';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile,realpath,rm } from 'node:fs/promises';
import { initWorkspace,refreshWorkspace,detachWorkspace } from './init.mjs';
import { installedVersion,checkInstalledUpdate } from './updates.mjs';

const entry = fileURLToPath(import.meta.url);
import { register,resolveLocal,projects,isRegistryWorkspace,saveRecord,forget,running,stopServer,identity,portFor,assertNoOtherServers } from './project-registry.mjs';
import {beginEdit,endEdit,editStatus,reportEditProgress,requireEditable} from './agent-edit.mjs';
import {AGENT_ACTIVITY_ENABLED} from './agent-activity.mjs';
import {feedbackCommand,feedbackProject,feedbackNotes,saveFeedback} from './feedback.mjs';
import {proposalFor} from './review-model.mjs';
import {reviewRevision} from './uiloom-model.mjs';
import { defaultWorkspace,fileInfo } from './workspace.mjs';
const run=promisify(execFile);
function reviewItem(screen,variant,proposal){
 const {reviewedScope,lastDecision,acknowledgedRevision,...item}=proposal;
 return {status:variant.status,screenName:screen.name,stateName:variant.name,title:screen.name+' / '+variant.name,...item,revision:reviewRevision(proposal)};
}
const listProposals=(manifest,workspace,predicate)=>(manifest?.proposals??[]).filter(predicate).flatMap(proposal=>{const screen=manifest.screens.find(s=>s.id===proposal.screen),state=screen?.variants.find(v=>v.id===proposal.state);return state?[{workspace,...reviewItem(screen,state,proposal)}]:[]});
const commands=[
 ['feedback show <workspace> <canvas> <note> <revision>','Read one note and thread'],
 ['feedback reply <workspace> <canvas> <note> <revision> <reply|question|blocked|verified> <text>','Post an agent reply'],
 ['feedback resolve|reopen <workspace> <canvas> <note> <revision> <reason>','Change status when delegated'],
 ['feedback link <workspace> <canvas> <note> <revision> <screen> <state>','Link a proposal'],
 ['feedback proposal <workspace> <screen> <state> <revision>','Read one decision'],
 ['review --defer <screen> <state> <revision>','Explicitly defer approved, unhandled work'],
 ['init <name>','Initialize a named project'],['list','List projects and running status'],
 ['start [name]','Open a project'],['stop [name]','Stop the project server'],
 ['update','Update CLI and managed guidance'],['remove [name]','Remove a project after confirmation'],
 ['uninstall','Uninstall only the global CLI'],['review [name]','List outstanding proposals and design notes'],['review --proposals [name]','List unacknowledged proposal decisions'],['review --notes [name]','List open design notes'],['review --resolved [name]','Find resolved notes and their revisions'],['review --pending [name]','List proposals awaiting user decision'],['review --decide <screen> <state> <revision> <decision> [comment]','Record an explicit user decision'],['review --history <screen>','List state IDs and decisions for one screen'],['review --ack <screen> <state> <revision>','Acknowledge a handled decision'],['edit begin','Begin an agent editing session'],['edit status','Check agent editing status'],...(AGENT_ACTIVITY_ENABLED?[['edit progress <id> <message> [preview-id] [element-id]','Report your current activity and optional preview target']]:[]),['edit end <id>','End your editing session'],['edit recover <id>','Recover a stopped editing session after confirmation'],['validate','Validate the design workspace'],
 ['instructions design|handoff','Read managed instructions'],['check-update','Check the installed release channel'],['help','Show this guide']
];
async function help(){
 const info=await installedVersion();
 console.log('\n  UILoom  v'+info.installed+'\n  Agent-first UI workspace\n');
 for(const [command,description] of commands)console.log('  '+command.padEnd(29)+description);
 console.log('\n  Options: --port <number> (start), --project <path> (workspace directory for start/validate/review/edit/feedback), --session <id> (review/feedback writes), --workspace <key> (review/edit), --version\n');
 const release=await checkInstalledUpdate();
 console.log('  '+(release.status==='update-available'?'Update available: '+release.latest:release.status==='up-to-date'?'Up to date':release.status==='ahead'?'Ahead of published '+release.channel:'Update status unavailable')+'\n');
}
async function ask(question){
 const rl=createInterface({input:process.stdin,output:process.stderr});
 try{return await rl.question(question)}catch{return ''}finally{rl.close()}
}
async function confirm(question){return /^y(es)?$/i.test((await ask(question+' [y/N] ')).trim())}
async function init(name){
 if(!name?.trim())throw new Error('Provide a name: uiloom init "My Project"');
 const root=await realpath(process.cwd()),workspace=await defaultWorkspace(root);
 if(isRegistryWorkspace(workspace))throw Error('Initialize inside a project folder, not the global UILoom registry.');
 const existing=await identityIfExists(workspace);
 if((await projects()).some(p=>p.root!==workspace&&p.name.toLowerCase()===name.trim().toLowerCase()&&p.id!==existing?.id))throw new Error('Project name already exists: '+name+'. Choose another.');
 const {updated}=await initWorkspace(root);
 const project=await register(workspace,name,{explicit:true});
 console.log('UILoom project: '+project.name+' ('+project.id+')\nWorkspace: '+workspace);
 console.log(updated?'Added or updated managed AGENTS.md guidance.':'Managed AGENTS.md guidance is already up to date.');
 console.log('Agent review guidance is included in AGENTS.md.');
 console.log('Run uiloom start to open the local workspace.');
}
async function identityIfExists(workspace){return (await fileInfo(workspace))?identity(workspace):null}
async function selected(name){
 if(!name){const local=await resolveLocal(process.cwd());if(local)return local;}
 const entries=await projects();
 if(name){const item=entries.find(p=>p.name.toLowerCase()===name.toLowerCase()||p.id===name);if(!item)throw new Error('Unknown project: '+name+'. Run uiloom list.');if(!item.available)throw new Error('Project folder is unavailable. Open its new location and run uiloom start.');return {...item,workspace:item.root,root:path.dirname(item.root)}}
 if(!entries.length)throw new Error('No registered projects. Run uiloom init "My Project" in a project folder.');
 if(!process.stdin.isTTY)throw new Error('Choose a project by name (uiloom list).');
 entries.forEach((p,i)=>console.error('  '+(i+1)+'. '+p.name+'  '+p.root+(p.available?'':' (unavailable)')));
 const index=Number(await ask('Select project number: '))-1,item=entries[index];
 if(!item?.available)throw new Error('No available project selected.');
 return {...item,workspace:item.root,root:path.dirname(item.root)};
}
let explicitRoot,expectedWorkspace;
async function reviewProject(name){
 const project=await locateReviewProject(name);
 if(expectedWorkspace&&(await feedbackProject(project.workspace)).workspace!==expectedWorkspace)throw Error('Workspace mismatch. No changes made.');
 return project;
}
async function locateReviewProject(name){
 if(explicitRoot){
  if(name)throw Error('Choose a project name or --project.');
  const workspace=await realpath(explicitRoot);
  if(isRegistryWorkspace(workspace)||!(await fileInfo(path.join(workspace,'uiloom.json')))?.isFile())throw Error('Expected a UILoom workspace containing uiloom.json.');
  return {workspace};
 }
 if(name){const project=await selected(name);if(isRegistryWorkspace(project.workspace)||!await identity(project.workspace))throw Error('Review requires an initialized UILoom project.');return project}
 let root=await realpath(process.cwd());
 for(;;){
  if(await fileInfo(path.join(root,'uiloom.json'))){
   if(path.basename(root)==='.uiloom'&&await identity(root))return {workspace:root};
   throw Error('Standalone UILoom workspace detected. Use --project . to select it explicitly.');
  }
  const workspace=await defaultWorkspace(root);
  if(await fileInfo(workspace)){
   if(isRegistryWorkspace(workspace)||!await identity(workspace))break;
   return {workspace};
  }
  const parent=path.dirname(root);if(parent===root)break;root=parent;
 }
 throw Error('Not inside an initialized UILoom project. Open its project folder and run uiloom review again. No project was selected or changed.');
}
async function portForProject(workspace){return running(workspace,portFor(workspace))}
async function displayProjects(){
 await resolveLocal(process.cwd());
 const entries=await projects();
 if(!entries.length){console.log('No projects registered. Run uiloom init "My Project".');return}
 for(const p of entries){const port=p.available?await portForProject(p.root):null;
 console.log(p.name+'  •  '+p.id+'\n  '+p.root+'  '+(!p.available?'Unavailable':port?'Running: http://127.0.0.1:'+port+'/index.html':'Stopped'))}
}
async function stopProject(project){const port=await portForProject(project.workspace);if(port&&await stopServer(project.workspace,port))console.log('Stopped '+project.name+'.');else console.log(project.name+' is not running.')}
async function removeProject(project){
 await requireEditable(project.workspace);
 if(!await confirm('Permanently delete '+project.workspace+' and its design files?')){console.log('Canceled.');return}
 if(await defaultWorkspace(project.root)!==project.workspace||!await fileInfo(project.workspace)||await realpath(project.workspace)!==project.workspace)throw new Error('Workspace path has changed; nothing was removed.');
 await stopProject(project);await requireEditable(project.workspace);if(await portForProject(project.workspace))throw Error('The workspace server is still running; retry after it stops.');await detachWorkspace(project.root);
 await rm(project.workspace,{recursive:true,force:false});await forget(project.workspace);
 console.log('Removed '+project.name+'. Other project files were preserved.');
}
async function uninstall(){
 const {detectGlobalInstall}=await import('./update-relaunch.mjs');
 const install=await detectGlobalInstall();
 if(!install)throw new Error('No global npm installation detected. Use your package manager.');
 if(!await confirm('Uninstall the global UILoom CLI? Project files will remain intact.')){console.log('Canceled.');return}
 await assertNoOtherServers();
 await run(process.execPath,[install.npm,'uninstall','--global','uiloom'],{cwd:path.dirname(install.globalRoot),windowsHide:true,timeout:60000});
 console.log('UILoom CLI uninstalled; projects preserved.');
}
async function refreshAll(){
 const errors=[];
 for(const project of await projects())if(project.available){try{const result=await refreshWorkspace(path.dirname(project.root));if(result?.updated)console.log('Refreshed managed guidance: '+project.name)}catch(error){errors.push(project.name+': '+error.message)}}
 if(errors.length)throw new Error('Some project guidance could not be refreshed: '+errors.join('; '));
}
async function updateAll(info){
 await resolveLocal(process.cwd());
 const {runCliUpdate}=await import('./cli-update.mjs');
 const result=await runCliUpdate({info,refresh:refreshAll,log:console.error});return result.cli??entry;

}

async function instructions(kind) {
  const base=path.resolve(path.dirname(entry),'..','instructions');
  const file=path.join(base,kind+'.md');
  const body=await readFile(file,'utf8').catch(error=>{
    if(error.code==='ENOENT')throw new Error('Bundled '+kind+' instructions are missing. Install the complete UILoom npm package.');
    throw error;
  });
  console.log('UILoom instructions v'+(await installedVersion()).installed+'\nInstruction file: '+file+'\nResolve relative references from: '+base+'\n\n'+body);
}

async function worker(directory,fresh=false,port=null) {
  try {
    const payload=fresh?(await once(process,'message'))[0]:null;
    const incoming=payload?.report;
    const report=incoming?.phase==='complete'?{...incoming,phase:'relaunching'}:incoming;
    const { openServer } = await import('./serve.mjs');
    const {createRelaunchController}=await import('./update-relaunch.mjs');
    const relaunch=createRelaunchController({report});
    const url = await openServer(directory,{relaunch,fresh,requestedPort:payload?.port??(port||null),autoPort:!fresh&&!port});
    const real=await realpath(directory);await saveRecord(real,{port:Number(new URL(url).port)});
    if(incoming?.phase==='complete'){
      let projectGuidance='skipped';
      // Only the owning project's ordinary .uiloom directory is eligible. Explicit alternate workspaces are not modified.
      if(path.basename(directory)==='.uiloom'){
        try{const result=await refreshWorkspace(path.dirname(directory));projectGuidance=result?(result.updated?'updated':'current'):'skipped'}catch{projectGuidance='failed'}
      }
      try{await refreshAll()}catch{projectGuidance='failed'}
      Object.assign(report,{phase:'complete',projectGuidance});
    }
    process.send({url}, () => process.disconnect());
  } catch (error) {
    process.send({error:error.message}, () => process.disconnect());
    process.exitCode = 1;
  }
}

async function start(directory,port=null,script=entry) {
  const child = fork(script,['--serve',directory,...(port?[String(port)]:[])],{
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
if(args[0]==='--serve'&&process.send&&args.length>=2&&args.length<=3){
 await worker(args[1],args[2]==='--relaunch',Number(args[2])||null);
}else{
 try{
  const [command,...rest]=args;
  let session;
  if(['review','feedback','edit'].includes(command)){
   while(rest.length>=2&&['--project','--workspace',...(command!=='edit'?['--session']:[])].includes(rest.at(-2))){
    const [key,value]=rest.splice(-2);
    if(!value.trim())throw Error('Missing option value.');
    if(key==='--project')explicitRoot=value;
    else if(key==='--workspace')expectedWorkspace=value;
    else session=value;
   }
  }
  if(!command||['help','--help','-h'].includes(command)&&!rest.length)await help();
  else if(command==='--refresh-all'&&!rest.length)await refreshAll();
  else if(command==='--refresh-guidance'&&!rest.length){const result=await refreshWorkspace(process.cwd());if(!result)throw Error('No initialized UILoom project.');console.log(result.updated?'Refreshed managed AGENTS.md guidance.':'Managed AGENTS.md guidance is already up to date.')}
  else if(command==='init'&&rest.length<=1)await init(rest[0]);
  else if(command==='list'&&!rest.length)await displayProjects();
  else if(command==='start'){
   let name,explicit,port;
   for(let i=0;i<rest.length;i++){
    const arg=rest[i];
    if(arg==='--port'&&!port){const raw=rest[++i];if(!/^\d+$/.test(raw??'')||Number(raw)<1||Number(raw)>65535)throw Error('Invalid port. Use a number from 1 to 65535.');port=Number(raw)}
    else if(arg==='--project'&&!explicit){explicit=rest[++i];if(!explicit)throw Error('Provide a workspace path after --project.')}
    else if(!arg.startsWith('-')&&!name)name=arg;
    else throw Error('Invalid start argument: '+arg+'. Run uiloom help.');
   }
   if(name&&explicit)throw Error('Choose a project name or --project, not both.');
   const project=explicit?{workspace:await realpath(explicit)}:await selected(name);
   const existing=await portForProject(project.workspace);
   let script=entry,refreshed=false;
   if(!explicit){
    const release=await checkInstalledUpdate();
    if(release.status==='update-available'){
     if(process.stdin.isTTY&&await confirm('UILoom '+release.latest+' is available. Update now?')){
      try{script=await updateAll(release);refreshed=true}catch(error){console.error('Update failed: '+error.message+' Continuing with the installed CLI.')}
     }else console.error('Update available: '+release.latest+'. Run uiloom update when ready.');
    }else if(release.status==='unavailable')console.error('Update check unavailable; starting normally.');
    if(!refreshed){const result=await refreshWorkspace(project.root);if(result?.updated)console.error('Updated project-local agent guidance.');}
   }
   console.log(await start(project.workspace,existing??port,script));
  }
  else if(command==='stop'&&rest.length<=1)await stopProject(await selected(rest[0]));
  else if(command==='remove'&&rest.length<=1)await removeProject(await selected(rest[0]));
  else if(command==='uninstall'&&!rest.length)await uninstall();
  else if(command==='update'&&!rest.length)await updateAll();
  else if(command==='feedback'){
   const {workspace}=await reviewProject();
   console.log(JSON.stringify(await feedbackCommand(workspace,rest,session),null,2));
  }
  else if(command==='edit'&&['begin','status','end','recover','progress'].includes(rest[0])){
   const project=await reviewProject(),action=rest[0],sessionId=rest[1];
   if(['begin','status'].includes(action)&&rest.length!==1||['end','recover'].includes(action)&&rest.length!==2||action==='progress'&&![3,4,5].includes(rest.length))throw Error('Invalid edit command. Run uiloom help.');
   if(action==='begin'){
    const session=await beginEdit(project.workspace);
    const port=await portForProject(project.workspace);
    if(port){
     try{const response=await fetch('http://127.0.0.1:'+port+'/__uiloom/edit-status',{signal:AbortSignal.timeout(10000)});if(!response.ok|| (await response.json()).id!==session.id)throw Error('Running viewer did not confirm the editing lock.');}
     catch(error){await endEdit(project.workspace,session.id);throw Error('Could not confirm the viewer is read-only. Retry after stopping or updating the running server. '+error.message);}
    }
    console.log(JSON.stringify(session));
   }else if(action==='status'){const session=await editStatus(project.workspace);console.log(session?JSON.stringify(session):'Workspace is editable.')}
   else if(action==='progress'){if(!AGENT_ACTIVITY_ENABLED)throw Error('Invalid edit command. Run uiloom help.');console.log(JSON.stringify(await reportEditProgress(project.workspace,sessionId,rest[2],rest[3],rest[4])))}
   else if(action==='end'){await endEdit(project.workspace,sessionId);console.log('Workspace is editable.')}
   else{
    const current=await editStatus(project.workspace);
    if(!current||(!current.invalid&&current.id!==sessionId)||current.invalid&&sessionId!=='invalid')throw Error('Session changed; run uiloom edit status.');
    if(!process.stdin.isTTY||!await confirm('Only recover when the previous agent has stopped. Unlock workspace?'))throw Error('Recovery canceled; editing lock remains.');
    await endEdit(project.workspace,current.id,{recover:true});console.log('Workspace is editable.');
   }
  }
  else if(command==='review'&&rest[0]==='--decide'&&(rest.length===5||rest.length===6)){
   const {projectSnapshot}=await import('./uiloom-model.mjs'),project=await reviewProject(),{manifest,tag}=await projectSnapshot(project.workspace);
   const screen=manifest?.screens.find(s=>s.id===rest[1]),variant=screen?.variants.find(v=>v.id===rest[2]),suggestion=proposalFor(manifest,rest[1],rest[2]),decision=rest[4];
   if(!variant||!suggestion||reviewRevision(suggestion)!==rest[3])throw Error('Proposal changed or is missing; retrieve its current revision first.');
   if(!['approved','rejected'].includes(decision))throw Error('Decision must be approved or rejected.');
   if(decision==='approved'&&!suggestion.proposal)throw Error('Approval requires a proposal description.');
   Object.assign(suggestion,{decision,acknowledged:false,revision:randomUUID(),...(rest[5]!==undefined&&{note:rest[5].trim()||undefined})});
   await saveFeedback(project.workspace,manifest,tag,session);
   console.log(JSON.stringify(reviewItem(screen,variant,suggestion),null,2));
  }
  else if(command==='review'&&rest[0]==='--pending'&&rest.length<=2){
   const {readManifest}=await import('./uiloom-model.mjs'),project=await reviewProject(rest[1]),manifest=await readManifest(project.workspace);
   const pending=listProposals(manifest,(await feedbackProject(project.workspace)).workspace,p=>p.decision==='pending');
   console.log(pending.length?JSON.stringify(pending,null,2):'No proposals awaiting user decision.');
  }
  else if(command==='review'&&rest[0]==='--history'&&(rest.length===2||rest.length===3)){
   const {readManifest}=await import('./uiloom-model.mjs'),project=await reviewProject(rest[2]),manifest=await readManifest(project.workspace),screen=manifest?.screens.find(s=>s.id===rest[1]);
   if(!screen)throw Error('Unknown screen ID: '+rest[1]);
   console.log(JSON.stringify(screen.variants.map(v=>{const p=proposalFor(manifest,screen.id,v.id);return {id:v.id,name:v.name,status:v.status,...(p&&{decision:p.decision,note:p.note,history:p.history??[],deferred:p.deferred,acknowledged:!!p.acknowledged,revision:reviewRevision(p)})}}),null,2));
  }
  else if(command==='review'&&['--ack','--defer'].includes(rest[0])&&(rest.length===4||rest.length===5)){
   const {projectSnapshot}=await import('./uiloom-model.mjs'),project=await reviewProject(rest[4]),{manifest,tag}=await projectSnapshot(project.workspace);
   const suggestion=proposalFor(manifest,rest[1],rest[2]);
   if(!suggestion||suggestion.decision==='pending'||reviewRevision(suggestion)!==rest[3])throw Error('Proposal decision changed or is missing; run uiloom review again.');
   const unfinished=suggestion.decision==='approved'&&manifest.screens.find(s=>s.id===suggestion.screen).variants.find(v=>v.id===suggestion.state).status==='unhandled';
   if(unfinished&&rest[0]!=='--defer')throw Error('Approved state is unhandled. Verify implementation before acknowledgment or explicitly use --defer.');
   if(!unfinished&&rest[0]==='--defer')throw Error('Only approved unhandled work can be deferred.');
   if(!suggestion.acknowledged){
    suggestion.acknowledged=true;suggestion.acknowledgedRevision=rest[3];suggestion.deferred=unfinished;
    await saveFeedback(project.workspace,manifest,tag,session);
   }
   console.log(unfinished?'Proposal deferred.':'Proposal decision acknowledged.');
  }
  else if(command==='review'&&(rest.length===0||rest.length===1||rest.length===2&&['--notes','--resolved','--proposals'].includes(rest[0]))){
   const filter=['--notes','--resolved','--proposals'].includes(rest[0])?rest[0]:null;
   if(!filter&&rest[0]?.startsWith('-'))throw Error('Invalid review argument: '+rest[0]);
   const {readManifest}=await import('./uiloom-model.mjs'),project=await reviewProject(filter?rest[1]:rest[0]),manifest=await readManifest(project.workspace);
   const target=await feedbackProject(project.workspace);
   const proposals=filter==='--notes'||filter==='--resolved'?[]:listProposals(manifest,target.workspace,p=>['approved','rejected'].includes(p.decision)&&!p.acknowledged);
   const notes=filter==='--proposals'?[]:feedbackNotes(manifest,target).filter(n=>(n.status==='resolved')===(filter==='--resolved'));
   if(filter==='--resolved')console.log(notes.length?JSON.stringify(notes,null,2):'No resolved design notes.');
   else if(filter==='--notes')console.log(notes.length?JSON.stringify(notes,null,2):'No open design notes.');
   else if(filter==='--proposals')console.log(proposals.length?JSON.stringify(proposals,null,2):'No pending proposal decisions.');
   else console.log(proposals.length||notes.length?JSON.stringify({proposals,notes},null,2):'No pending review actions.');
  }
  else if(command==='validate'&&(rest.length===0||rest.length===2&&rest[0]==='--project')){
   const {validateProject}=await import('./validate.mjs');const result=await validateProject(rest[1]?path.resolve(rest[1]):await defaultWorkspace());
   for(const warning of result.warnings)console.warn('Warning: '+warning);
   console.log(result.name+' - manifest and source paths valid. '+result.warnings.length+' warning(s). Playback not tested.');
  }
  else if(['--version','-v'].includes(command)&&!rest.length)console.log((await installedVersion()).installed);
  else if(command==='check-update'&&!rest.length){const result=await checkInstalledUpdate();console.log('Installed: '+result.installed+' ('+result.channel+')');if(result.status==='unavailable')throw Error(result.error);console.log('Published: '+result.latest+' ('+result.channel+')');console.log(result.status==='update-available'?'Update available. Run uiloom update.':'No newer release.')}
  else if(command==='instructions'&&rest.length===1&&['design','handoff'].includes(rest[0]))await instructions(rest[0]);
  else{
   const names=commands.map(([name])=>name.split(' ')[0]);
   const suggestion=names.find(n=>command&&n!==command&&n[0]===command[0]&&Math.abs(n.length-command.length)<=1&&[...command].filter((c,i)=>c!==n[i]).length<=2);
   throw Error((names.includes(command)?'Invalid arguments for ':'Unknown command: ')+command+'. '+(suggestion&&suggestion!==command?'Did you mean '+suggestion+'? ':'')+'Run uiloom help to view available commands.');
  }
 }catch(error){console.error('UILoom: '+error.message);process.exitCode=1;}
}
