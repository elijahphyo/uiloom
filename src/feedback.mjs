import {createHash,randomUUID} from 'node:crypto';
import {realpath} from 'node:fs/promises';
import {identity,workspaceId,record} from './project-registry.mjs';
import {SINGLE_CANVAS,noteLabel,proposalFor} from './review-model.mjs';
import {projectSnapshot,reviewRevision,writeManifest} from './uiloom-model.mjs';
import {beginEdit,endEdit,editStatus} from './agent-edit.mjs';

export async function feedbackProject(directory){
  const root=await realpath(directory), info=await identity(root);
  return {root,workspace:workspaceId(info?JSON.stringify([root,info.id]):root),projectId:info?.id??null};
}

function canvases(m){
  return m?.boards??(m?[{...SINGLE_CANVAS,nodes:m.nodes,annotations:m.annotations}]:[]);
}

export function feedbackNotes(m,project){
  return canvases(m).flatMap(b=>(b.annotations??[]).map(a=>{
    const n=b.nodes.find(node=>node.id===a.node);
    const screen=m.screens.find(s=>s.id===n.screen), state=screen.variants.find(v=>v.id===n.variant);
    const device=m.devices.find(d=>d.id===n.device);
    const source=state.source??screen.source;
    const revision=createHash('sha256').update(JSON.stringify([project.workspace,project.projectId,b.id,a,n.screen,n.variant,device,state.fixture,source])).digest('hex');
    return {workspace:project.workspace,canvas:b.id,canvasName:b.name,screen:n.screen,screenName:screen.name,state:n.variant,stateName:state.name,
      device:n.device,viewport:{width:device.width,height:device.height},source,scope:'preview',status:'open',...a,label:noteLabel(a),revision};
  }));
}

export async function feedbackIndex(root){
  const project=await feedbackProject(root),{manifest,tag}=await projectSnapshot(root);
  const registered=!!project.projectId&&(await record(project.root))?.id===project.projectId;
  return {...project,registered,tag,notes:feedbackNotes(manifest,project).map(({canvas,id,revision})=>({canvas,id,revision})),
    proposals:(manifest?.proposals??[]).map(p=>({screen:p.screen,state:p.state,revision:reviewRevision(p)}))};
}

// A quick reply or decision owns its short lock. Longer work must present the
// existing session ID, and all writes still check the original manifest tag.
export async function saveFeedback(root,manifest,tag,session){
  const owned=session?null:await beginEdit(root);
  try{
    if(!owned&&(await editStatus(root))?.id!==session)throw Error('Editing session changed. Check your session ID.');
    return await writeManifest(root,manifest,tag);
  }finally{if(owned)await endEdit(root,owned.id)}
}

export async function feedbackCommand(root,[action,workspace,board,id,expected,...args],session){
  const project=await feedbackProject(root);
  if(project.workspace!==workspace)throw Error('Workspace mismatch. Reopen the intended project and copy a fresh instruction.');
  const {manifest,tag}=await projectSnapshot(root);
  if(action==='proposal'&&!args.length){
    const proposal=proposalFor(manifest,board,id);
    if(!proposal||reviewRevision(proposal)!==expected)throw Error('Proposal changed or is missing.');
    const state=manifest.screens.find(s=>s.id===board).variants.find(v=>v.id===id);
    return {...proposal,workspace,status:state.status,revision:expected};
  }
  const find=()=>feedbackNotes(manifest,project).find(n=>n.canvas===board&&n.id===id);
  const item=find();
  if(!item||item.revision!==expected)throw Error('Note changed or is missing. Read the latest feedback and confirm scope before retrying.');
  if(action==='show'&&!args.length)return item;
  const note=canvases(manifest).find(b=>b.id===board).annotations.find(a=>a.id===id);
  let kind=action,text;
  if(action==='reply'&&args.length===2&&['question','blocked','verified','reply'].includes(args[0])){
    [kind,text]=args;
  }else if(action==='link'&&args.length===2&&proposalFor(manifest,...args)){
    const [screen,state]=args;
    (note.links??=[]).push({screen,state});
    text='Linked proposal '+screen+' / '+state;
  }else if(['resolve','reopen'].includes(action)&&args.length===1){
    if((note.status==='resolved')===(action==='resolve'))throw Error('Note already has this status.');
    const latest=note.thread?.at(-1);
    if(action==='resolve'&&(latest?.author!=='agent'||latest?.kind!=='verified'))throw Error('Post verification evidence before delegated resolution.');
    note.status=action==='resolve'?'resolved':'open';
    [text]=args;
  }else throw Error('Invalid feedback action, arguments or proposal. Run uiloom help.');
  if(note.status==='resolved'&&action!=='resolve')throw Error('Reopen this note before replying.');
  (note.thread??=[]).push({id:randomUUID(),author:'agent',kind,text,at:new Date().toISOString()});
  const saved=await saveFeedback(root,manifest,tag,session);
  return feedbackNotes(saved,project).find(n=>n.canvas===board&&n.id===id);
}
