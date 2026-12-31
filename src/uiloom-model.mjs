import {liveGroupKey} from './live-screen.mjs';
import { readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import path from 'node:path';
import { fileInfo } from './workspace.mjs';
import {COMMENT_WORD_LIMIT,countCommentWords,proposalFor,SINGLE_CANVAS} from './review-model.mjs';
import { normalizeAnnotationTarget } from './annotation-model.mjs';
import {KINDS, SURFACES, productFor, surfaceFor} from './screen-types.mjs';
import {presetById,presetFor} from './device-presets.mjs';

export const MANIFEST = 'uiloom.json';
export const BOARD_BACKUP = 'uiloom.before-boards.json';
export {KINDS, productFor, surfaceFor};
const platforms = ['mobile', 'website', 'desktop'];
const products = ['app','website','mixed'];
const bad = message => { throw new Error(message); };
function aliased(record,key,legacy) {
  if (Object.hasOwn(record,key) && Object.hasOwn(record,legacy) && !isDeepStrictEqual(record[key],record[legacy])) {
    bad(`Conflicting ${key} and ${legacy} on ${record.id??record.key??record.screen??'record'}. Keep only ${key}.`);
  }
  return record[key]??record[legacy];
}

// A saved decision covers one proposal. The CLI token additionally covers the
// exact comment and decision, even if a file author reused the revision ID.
const digest = values => createHash('sha256').update(JSON.stringify(values)).digest('hex');
const proposalScope = p => digest([p.screen,p.state,p.proposal??'']);
export const reviewRevision = p => digest([proposalScope(p),p.revision??'',p.decision,p.note??'']);
const str = (value, name, max = 200) => typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : bad(`Invalid ${name}.`);
const id = (value, name) => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/.test(value) ? value : bad(`Invalid ${name} ID.`);
const list = (value, name) => Array.isArray(value) && value.length <= 10000 ? value : bad(`Invalid ${name} list.`);
const obj = (value, name) => value && typeof value === 'object' && !Array.isArray(value) ? value : bad(`Invalid ${name}.`);
const number = (value, name, positive = false) => Number.isFinite(value) && Math.abs(value) <= 1e7 && (!positive || value > 0) ? value : bad(`Invalid ${name}.`);
const choice = (value, choices, name) => choices.includes(value) ? value : bad(`Invalid ${name}.`);
function unique(items, name) { const map = new Map(); for (const item of items) { if (map.has(item.id)) bad(`Duplicate ${name} ID: ${item.id}.`); map.set(item.id, item); } return map; }
function reference(map, value, label) { if (!map.has(value)) bad(`Unknown ${label}: ${value}.`); return value; }

function entries(values, field, validate) {
  return list(values,field).map((value,index)=>{
    try { return validate(value); }
    catch (error) {
      const label=typeof value?.id==='string' && /^[a-zA-Z0-9_.-]{1,100}$/.test(value.id) ? value.id : index;
      throw new Error(field+'['+label+']: '+error.message, {cause:error});
    }
  });
}
function sourcePath(value, renderer) {
  if (value == null) return null;
  if (typeof value !== 'string' || !value || value.includes('\\') || /[\x00-\x1f?#]/.test(value) || path.posix.isAbsolute(value) || path.win32.isAbsolute(value) || value.split('/').includes('..')) bad('Source must be a relative project path.');
  const normalized = path.posix.normalize(value);
  if (!(renderer === 'react' ? /\.[jt]sx$/ : /\.html$/i).test(normalized)) bad(`Invalid ${renderer} source file: ${value}.`);
  return normalized;
}
function references(values, map, label) { const refs = list(values, label).map(value => reference(map, value, label)); if (new Set(refs).size !== refs.length) bad(`Duplicate ${label}.`); return refs; }

export function validTweakValue(definition, value) {
  if (definition.type === 'number') return Number.isFinite(value) && Math.abs(value) <= 1e7 && (definition.min === undefined || value >= definition.min) && (definition.max === undefined || value <= definition.max);
  if (definition.type === 'string') return typeof value === 'string' && value.length <= 5000;
  if (definition.type === 'boolean') return typeof value === 'boolean';
  if (definition.type === 'select') return typeof value === 'string' && definition.options.some(option => option.value === value);
  return false;
}
function validateTweaks(input, screenMap) {
  const keys = new Set();
  return list(input, 'tweaks').map(value => {
    const t = obj(value, 'tweak');
    const key = id(t.key, 'tweak');
    if (keys.has(key) || key === 'prototype' || Object.hasOwn(Object.prototype,key)) bad(`Invalid or duplicate tweak key: ${key}.`);
    keys.add(key);
    const type = choice(t.type, ['number','string','boolean','select','event'], 'tweak type');
    const definition = {key,label:str(t.label,'tweak label'),type,...(type!=='event'&&{default:t.default})};
    if(t.category!=null)definition.category=choice(t.category,['data','environment','events'],'tweak category');
    if(type==='event'&&(t.default!==undefined||definition.category&&definition.category!=='events'))bad('Event tweaks are actions, not saved values.');
    if(type!=='event'&&definition.category==='events')bad('Events require event tweak type.');
    if (t.screen != null) definition.screen = reference(screenMap,t.screen,'tweak screen');
    if(t.screens!=null){if(t.screen!=null)bad('Use either screen or screens for tweak scope.');definition.screens=references(t.screens,screenMap,'tweak screens');if(!definition.screens.length)bad('Tweak screens cannot be empty.');}
    const states=aliased(t,'states','variants');
    if(states!=null){const scoped=definition.screens??(definition.screen?[definition.screen]:[]);if(!scoped.length)bad('State scopes require a screen scope.');const variants=list(states,'tweak states').map(v=>id(v,'tweak state'));if(!variants.length||new Set(variants).size!==variants.length||scoped.some(screen=>variants.some(variant=>!screenMap.get(screen).variants.some(v=>v.id===variant))))bad('Tweak states must exist on every scoped screen.');definition.variants=variants;}
    if (type === 'number') {
      for (const field of ['min','max','step']) if (t[field] != null) definition[field]=number(t[field],`tweak ${field}`,field==='step');
      if (definition.min !== undefined && definition.max !== undefined && definition.min > definition.max) bad('Tweak minimum must not exceed its maximum.');
    } else if (['min','max','step'].some(field=>t[field]!=null)) bad('Numeric limits are only valid for number tweaks.');
    if (type === 'select') {
      const options = list(t.options,'tweak options');
      if (!options.length || options.length > 100) bad('Select tweaks require 1 to 100 options.');
      const values = new Set();
      definition.options = options.map(value => {
        const option = obj(value,'tweak option');
        if (typeof option.value !== 'string' || option.value.length > 200 || values.has(option.value)) bad('Invalid or duplicate tweak option value.');
        values.add(option.value);
        return {value:option.value,label:str(option.label,'tweak option label')};
      });
    } else if (t.options != null) bad('Tweak options require select type.');
    if (type!=='event'&&!validTweakValue(definition,t.default)) bad(`Invalid default for tweak ${key}.`);
    return definition;
  });
}
function anchor(a){
  const unit=(v,name)=>Number.isFinite(v)&&v>=0&&v<=1?v:bad('Invalid annotation '+name+': expected a fraction from 0 to 1.');
  const element=a.element==null?null:normalizeAnnotationTarget(a.element);
  if(a.element!=null&&!element)bad('Invalid annotation element metadata.');
  const target={x:unit(a.x,'x'),y:unit(a.y,'y'),...(element&&{element})};
  if(a.context!=null){
    const c=obj(a.context,'annotation context');
    target.context={theme:choice(c.theme,['light','dark','default'],'annotation theme'),width:number(c.width,'viewport width',true),height:number(c.height,'viewport height',true),
      screen:id(c.screen,'screen'),state:id(c.state,'state'),device:id(c.device,'device'),source:str(c.source,'annotation source',512)};
  }
  return target;
}
function feedbackFields(a){
  const fields=anchor(a);
  if(a.scope!=null)fields.scope=choice(a.scope,['preview','devices','component'],'annotation scope');
  if(fields.scope==='component'&&!fields.element?.component)bad('Shared scope requires an identified component.');
  if(a.previousTargets!=null)fields.previousTargets=list(a.previousTargets,'previous targets').map(t=>anchor(obj(t,'previous target')));
  if(a.thread!=null){
    fields.thread=list(a.thread,'annotation thread').map(item=>{
      const e=obj(item,'thread event'),author=choice(e.author,['user','agent'],'event author');
      const kind=choice(e.kind,author==='agent'?['reply','question','blocked','verified','resolve','reopen','link']:['reply','edit','resolve','reopen','reattach','link'],'event kind');
      if(typeof e.at!=='string'||e.at.length>40||!Number.isFinite(Date.parse(e.at)))bad('Invalid event time.');
      return {id:id(e.id,'event'),author,kind,text:str(e.text,'event text',2000),at:e.at};
    });
    unique(fields.thread,'thread event');
  }
  if(a.links!=null)fields.links=list(a.links,'proposal links').map(l=>({screen:id(l?.screen,'linked screen'),state:id(l?.state,'linked state')}));
  return fields;
}
function decisionRecord(p){
  const record={decision:choice(p.decision,['pending','approved','rejected'],'previous decision')};
  for(const key of ['proposal','note'])if(p[key]!=null)record[key]=str(p[key],key,2000);
  if(p.revision!=null)record.revision=id(p.revision,'previous revision');
  return record;
}
function validateGraph(raw,screenMap) {
  const nodes = entries(raw.nodes, 'nodes', value => {
    const n = obj(value, 'node'); const screen = screenMap.get(reference(screenMap, n.screen, 'node screen'));
    const state=reference(new Map(screen.variants.map(v => [v.id, v])), aliased(n,'state','variant'), 'node state');
    if (!screen.devices.includes(n.device)) bad(`Unsupported device for node ${n.id}.`);
    return { id:id(n.id,'node'), screen:n.screen, variant:state, device:n.device, x:number(n.x,'node x'), y:number(n.y,'node y'), ...(n.height != null && {height:number(n.height,'node height',true)}) };
  });
  const nodeMap = unique(nodes, 'node');
  const edges = entries(raw.edges, 'edges', value => {
    const e = obj(value, 'edge'); const from = nodeMap.get(reference(nodeMap,e.from,'edge source')); const to = nodeMap.get(reference(nodeMap,e.to,'edge destination'));
    if (from.device !== to.device) bad('Connection must stay in the same responsive device lane.');
    reference(new Map(screenMap.get(from.screen).actions.map(a => [a.id,a])), e.action,'edge action');
    const waypoint = e.waypoint == null ? null : obj(e.waypoint, 'edge waypoint');
    const routing = e.routing == null ? null : choice(e.routing, ['freeform','orthogonal'], 'edge routing');
    const routePoints = e.routePoints == null ? null : list(e.routePoints, 'edge route points');
    if (routePoints && (routing !== 'orthogonal' || !routePoints.length || routePoints.length > 8)) bad('Orthogonal edge routes require 1 to 8 route points when provided.');
    const points = routePoints?.map(value => { const p = obj(value,'route point'); return {x:number(p.x,'route point x'),y:number(p.y,'route point y')}; });
    const cornerRadius = e.cornerRadius == null ? null : e.cornerRadius;
    if (cornerRadius !== null && (routing !== 'orthogonal' || !Number.isFinite(cornerRadius) || cornerRadius < 0 || cornerRadius > 48)) bad('Invalid orthogonal edge corner radius.');
    return { id:id(e.id,'edge'),from:e.from,action:e.action,to:e.to,
      ...(waypoint && {waypoint:{x:number(waypoint.x,'waypoint x'),y:number(waypoint.y,'waypoint y')}}),
      ...(routing && {routing}), ...(points && {routePoints:points}), ...(cornerRadius !== null && {cornerRadius}) };
  });
  const edgeMap = unique(edges,'edge');
  const flows = entries(raw.flows, 'flows', value => {
    const f = obj(value,'flow'); const start = reference(nodeMap,f.start,'flow start'); const selected = references(f.edges ?? [],edgeMap,'flow edge');
    // A screen action resolves to one destination inside a flow. Other outcomes can use their own action IDs or separate flows.
    const outcomes = new Set();
    for (const edgeId of selected) { const e = edgeMap.get(edgeId); const key = `${e.from}\0${e.action}`; if(outcomes.has(key)) bad(`Ambiguous action in flow ${f.id}.`); outcomes.add(key); }
    return { id:id(f.id,'flow'), name:str(f.name,'flow name'),start,edges:selected };
  });
  unique(flows,'flow');
  const annotations=raw.annotations==null?null:list(raw.annotations,'annotations').map(value=>{
    const a=obj(value,'annotation');
    return {id:id(a.id,'annotation'),node:reference(nodeMap,a.node,'annotation node'),...feedbackFields(a),text:str(a.text,'annotation text',2000),...(a.status!=null&&{status:choice(a.status,['open','resolved'],'annotation status')})};
  });
  if(annotations)unique(annotations,'annotation');
  return {nodes,edges,flows,...(annotations&&{annotations})};
}

export function validateManifest(input) {
  const raw = obj(input, 'project');
  if (raw.version !== 1) bad('Unsupported UILoom manifest version.');
  const platform = choice(raw.platform, platforms, 'platform');
  const product = raw.product == null ? null : choice(raw.product,products,'product');
  const effectiveProduct = productFor({platform,...(product&&{product})});
  const devices = list(raw.devices, 'devices').map(value => { const d = obj(value, 'device'); const profile=d.profile===undefined?null:presetById(d.profile);if(d.profile!==undefined&&(!profile||profile.width!==d.width||profile.height!==d.height))bad('Device profile must match its logical viewport.');return { id: id(d.id, 'device'), name: str(d.name, 'device name'), width: number(d.width, 'device width', true), height: number(d.height, 'device height', true), ...(profile&&{profile:profile.id}) }; });
  const deviceMap = unique(devices, 'device');
  if (!devices.length) bad('Choose at least one device.');
  const legacyProposals=[];
  const screens = entries(raw.screens, 'screens', value => {
    const s = obj(value, 'screen');
    const renderer = choice(s.renderer, ['html', 'react'], 'renderer');
    const liveStates=aliased(s,'liveStates','liveVariants');if(liveStates!==undefined&&typeof liveStates!=='boolean')bad('liveStates must be boolean.');
    const liveGroup=s.liveGroup==null?null:id(s.liveGroup,'live group');if(liveGroup&&!(liveStates??(renderer==='react')))bad('liveGroup requires live states.');
    const themes=s.themes==null?null:list(s.themes,'screen themes').map(t=>choice(t,['light','dark'],'theme'));
    if(themes&&(!themes.length||new Set(themes).size!==themes.length))bad('Screen themes must be unique and nonempty.');
    const surface = s.surface == null ? null : choice(s.surface,SURFACES,'screen surface');
    if (effectiveProduct === 'mixed' && !surface) bad('Mixed projects require an explicit surface for each screen.');
    if (surface && effectiveProduct !== 'mixed' && surface !== (effectiveProduct === 'website' ? 'web' : 'app')) bad('Screen surface is incompatible with the project product.');
    const source = sourcePath(s.source, renderer);
    const supported = references(s.devices, deviceMap, 'screen device');
    if (!supported.length) bad('Screen requires at least one supported device.');
    const variants = entries(aliased(s,'states','variants'), 'states', value => {
      const v = obj(value, 'variant'); const kind = choice(v.kind, KINDS, 'state kind, expected '+KINDS.join(', ')); const status = choice(v.status, ['implemented', 'unhandled'], 'state status');
      const override = sourcePath(v.source, renderer);
      if (status === 'implemented' && !(override || source)) bad('Implemented state requires a source.');
      if(v.suggestion!=null)legacyProposals.push({...v.suggestion,screen:s.id,state:v.id});
      return { id: id(v.id, 'variant'), name: str(v.name, 'state name'), kind, status, ...(v.fixture !== undefined && { fixture: obj(v.fixture, 'fixture') }), ...(override && {source:override}) };
    });
    unique(variants, 'variant');
    if (!variants.some(v => v.id === 'default' && v.kind === 'default')) bad('Screen requires the canonical default state (id and kind default).');
    const variantNames = new Set();
    for (const v of variants) {
      const key = v.name.toLowerCase();
      if (variantNames.has(key)) bad(`Duplicate state name: ${v.name}.`);
      variantNames.add(key);
    }
    const actions = list(s.actions ?? [], 'actions').map(value => { const a = obj(value, 'action'); str(a.name, 'action name'); return { id:id(a.id, 'action'), name:a.name }; });
    unique(actions, 'action');
    return { id:id(s.id, 'screen'), name:str(s.name, 'screen name'), source, renderer, devices:supported, variants, actions,...(surface&&{surface}),...(liveStates!==undefined&&{liveVariants:liveStates}),...(liveGroup&&{liveGroup}),...(themes&&{themes}) };
  });
  const screenMap = unique(screens, 'screen');
  const proposalKeys=new Set(),proposals=[];
  for(const input of [...list(raw.proposals??[],'proposals'),...legacyProposals]){
    const p=obj(input,'proposal'),screen=reference(screenMap,p.screen,'proposal screen'),state=id(aliased(p,'state','variant'),'proposal state');
    if(!screenMap.get(screen).variants.some(v=>v.id===state))bad('Unknown proposal state: '+state);
    const key=screen+'/'+state;if(proposalKeys.has(key))bad('Duplicate proposal for '+key);proposalKeys.add(key);
    const proposal={screen,state,decision:choice(p.decision??'pending',['pending','approved','rejected'],'proposal decision')};
    if(p.acknowledged!=null){if(typeof p.acknowledged!=='boolean')bad('Invalid proposal acknowledgment.');proposal.acknowledged=p.acknowledged;}
    if(p.revision!=null)proposal.revision=id(p.revision,'proposal revision');
    for(const field of ['proposal','note'])if(p[field]!=null)proposal[field]=str(p[field],'proposal '+field,2000);
    if(proposal.note&&countCommentWords(proposal.note)>COMMENT_WORD_LIMIT)bad('Proposal comment exceeds '+COMMENT_WORD_LIMIT+' words.');
    if(proposal.decision!=='pending'){
      const scope=proposalScope(proposal);
      if(p.reviewedScope!=null && p.reviewedScope!==scope){
        proposal.decision='pending';
        proposal.acknowledged=false;
      }else if(proposal.proposal)proposal.reviewedScope=scope;
    }
    // Keep a copy of the last reviewed wording so direct file edits also retain history.
    const history=list(p.history??[],'decision history').map(item=>decisionRecord(obj(item,'prior review')));
    const last=p.lastDecision&&decisionRecord(obj(p.lastDecision,'last review'));
    const current=decisionRecord(proposal);
    if(last&&!isDeepStrictEqual(last,current))history.push(last);
    if(history.length)proposal.history=history;
    if(proposal.decision!=='pending'||proposal.note)proposal.lastDecision=current;
    if(p.deferred!=null&&typeof p.deferred!=='boolean')bad('Invalid proposal deferral.');
    if(proposal.acknowledged){
      const token=reviewRevision(proposal);
      const unfinished=proposal.decision==='approved'&&screenMap.get(screen).variants.find(v=>v.id===state).status==='unhandled';
      const changed=p.acknowledgedRevision!=null&&p.acknowledgedRevision!==token||last&&!isDeepStrictEqual(last,current);
      if(proposal.decision==='pending'||changed||unfinished!==!!p.deferred)proposal.acknowledged=false;
      else{
        proposal.acknowledgedRevision=token;
        if(p.deferred===true)proposal.deferred=true;
      }
    }
    proposals.push(proposal);
  }
  const graph = validateGraph(raw,screenMap);
  let boards=null;
  if(raw.boards!=null){
    if(graph.nodes.length||graph.edges.length||graph.flows.length||graph.annotations?.length)bad('Board workspaces must leave root graph arrays empty.');
    boards=entries(raw.boards, 'boards', value =>{
      const board=obj(value,'board'),scope=board.devices==null?null:references(board.devices,deviceMap,'canvas devices'),graph=validateGraph(board,screenMap);
      if(scope&&(!scope.length||graph.nodes.some(n=>!scope.includes(n.device))))bad('Canvas devices must include every placed preview device.');
      return {id:id(board.id,'board'),name:str(board.name,'board name'),...(scope&&{devices:scope}),...graph};
    });
    if(!boards.length)bad('Choose at least one board.');
    unique(boards,'board');
    const names=new Set();
    for(const board of boards){const name=board.name.toLowerCase();if(names.has(name))bad(`Duplicate board name: ${board.name}.`);names.add(name);}
  }
  for(const board of boards??[graph])for(const a of board.annotations??[]){
    const seen=new Set();
    for(const l of a.links??[]){
      const key=l.screen+'/'+l.state;
      if(!proposalKeys.has(key)||seen.has(key))bad('Missing or duplicate proposal link '+key);
      seen.add(key);
    }
  }
  const tweaks = raw.tweaks == null ? null : validateTweaks(raw.tweaks,screenMap);
  return {version:1,name:str(raw.name,'project name'),platform,...(product&&{product}),devices,screens,...(proposals.length&&{proposals}),...graph,...(boards && {boards}),...(tweaks && {tweaks})};
}

export async function manifestFilename(root) {
  const canonical=await fileInfo(path.join(root,MANIFEST));
  if(canonical&&!canonical.isFile())bad('The project manifest must be a regular file, not a link.');
  return MANIFEST;
}
const contentTag = bytes => bytes === null ? null : '"' + createHash('sha256').update(bytes).digest('hex') + '"';
async function manifestBytes(root) {
  const filename = await manifestFilename(root);
  try { return await readFile(path.join(root,filename)); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
const parseManifest = bytes => bytes === null ? null : validateManifest(JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,'')));
export async function readManifest(root) {
  return parseManifest(await manifestBytes(root));
}
// Preview bursts may request dozens of frames for the same board. Compare
// actual bytes on each GET so even a same-size external edit is visible.
export function renderManifestReader(root) {
  let previous, validated;
  return async () => {
    const bytes = await manifestBytes(root);
    if (bytes && previous?.equals(bytes)) return validated;
    const manifest = parseManifest(bytes);
    previous = bytes;
    validated = manifest;
    return manifest;
  };
}
export async function projectSnapshot(root) {
  const bytes = await manifestBytes(root);
  return {manifest:parseManifest(bytes),tag:contentTag(bytes)};
}
const storedNodes=nodes=>nodes.map(({variant,...node})=>({...node,state:variant}));
const serialize = manifest => JSON.stringify({...manifest,
  screens:manifest.screens.map(({variants,liveVariants,...screen})=>({...screen,states:variants,...(liveVariants!==undefined&&{liveStates:liveVariants})})),
  nodes:storedNodes(manifest.nodes),
  ...(manifest.boards&&{boards:manifest.boards.map(board=>({...board,nodes:storedNodes(board.nodes)}))}),
  ...(manifest.tweaks&&{tweaks:manifest.tweaks.map(({variants,...tweak})=>({...tweak,...(variants&&{states:variants})}))})
},null,2)+'\n';
export const savedTag = manifest => contentTag(serialize(manifest));

export async function writeManifest(root, input, expectedTag, beforeRetry) {
  const manifest = validateManifest(input);
  // Keep existing legacy approvals readable without creating new blank approvals.
  const blank=manifest.proposals?.filter(p=>p.decision==='approved'&&!p.proposal);
  if(blank?.length){
    const previous=await readManifest(root);
    for(const p of blank){
      const prior=proposalFor(previous,p.screen,p.state);
      if(prior?.decision!=='approved'||prior.proposal)bad('Approval requires a proposal description.');
    }
  }
  const filename=await manifestFilename(root);
  const file = path.join(root,filename), tmp = `${file}.${randomUUID()}.tmp`;
  const check = bytes => {
    if (expectedTag !== undefined && contentTag(bytes) !== expectedTag) {
      throw Object.assign(new Error('The project changed on disk. Reload before saving.'), {code:'STALE_PROJECT'});
    }
  };
  // Save original bytes once, only on an explicit valid single-to-multiple canvas write. Opening never migrates.
  if(manifest.boards){
    let previous;
    try{previous=await readFile(file);}catch(error){if(error.code!=='ENOENT')throw error;}
    check(previous ?? null);
    if(previous){
      let wasBoards=false;
      try{wasBoards=Array.isArray(JSON.parse(previous.toString('utf8').replace(/^\uFEFF/,'')).boards);}catch{}
      if(!wasBoards){try{await writeFile(path.join(root,BOARD_BACKUP),previous,{flag:'wx'});}catch(error){if(error.code!=='EEXIST')throw error;}}
    }
  }
  try {
    await writeFile(tmp,serialize(manifest),{flag:'wx'});
    // Compare inside the server write queue, including direct edits outside the watcher.
    for(let attempt=0;;attempt++){
      if(expectedTag!==undefined)check(await manifestBytes(root));
      try{await rename(tmp,file);break}
      catch(error){
        // A Windows preview reader or scanner can briefly deny replacement.
        // Retry only guarded writes; recheck edit lock and revision each time.
        if(process.platform!=='win32'||expectedTag===undefined||!beforeRetry||attempt===4||!['EPERM','EBUSY','EACCES'].includes(error.code))throw error;
        await new Promise(resolve=>setTimeout(resolve,30*2**attempt));
        await beforeRetry();
      }
    }
  } catch (error) { await unlink(tmp).catch(()=>{}); throw error; }
  return manifest;
}
export function renderSources(manifest) {
  if (!manifest) return [];
  return [...new Set(manifest.screens.flatMap(s => s.variants.filter(v=>v.status==='implemented').map(v => v.source ?? s.source)))];
}
export function resolveRender(manifest, screenId, variantId, deviceId, requestedTheme) {
  const screen = manifest?.screens.find(s=>s.id===screenId), variant = screen?.variants.find(v=>v.id===variantId), device = manifest?.devices.find(d=>d.id===deviceId);
  if (!screen || !variant || !device || variant.status!=='implemented' || !screen.devices.includes(deviceId)) return null;
  const source=variant.source??screen.source;
  const liveVariants=screen.liveVariants??(screen.renderer==='react');
  if(requestedTheme!=null&&!['light','dark'].includes(requestedTheme))return null;
  const theme=screen.themes?.includes(requestedTheme)?requestedTheme:screen.themes?.[0];
  const allowedVariants=liveVariants?screen.variants.filter(v=>v.status==='implemented'&&(v.source??screen.source)===source).map(v=>({id:v.id,fixture:v.fixture??{}})):theme?[{id:variant.id,fixture:variant.fixture??{}}]:[];
  const group=liveGroupKey(screen,source,surfaceFor(manifest,screen));
  const allowedRoutes=group?manifest.screens.filter(s=>s.devices.includes(deviceId)&&liveGroupKey(s,source,surfaceFor(manifest,s))===group).map(s=>({screen:s.id,variants:s.variants.filter(v=>v.status==='implemented'&&(v.source??s.source)===source).map(v=>({id:v.id,fixture:v.fixture??{}}))})).filter(r=>r.variants.length):null;
  return {source,renderer:screen.renderer,liveVariants,allowedVariants,...(allowedRoutes&&{allowedRoutes}),allowedThemes:screen.themes,context:{screen:screen.id,variant:variant.id,device:deviceId,viewport:{width:device.width,height:device.height},...(presetFor(device)&&{deviceProfile:presetFor(device)}),surface:surfaceFor(manifest,screen),...(theme&&{theme}),fixture:variant.fixture ?? {},...(manifest.tweaks?.length && {tweaks:manifest.tweaks})}};
}

// A route-entry hint is transient and only resolves a declared cross-screen edge in the selected board.
export function resolveRouteEntry(manifest, context, query) {
  if(!manifest||!context)return null;
  const boardId=query.get('entryBoard'),fromNodeId=query.get('entryFromNode'),toNodeId=query.get('entryToNode'),fromScreen=query.get('entryFrom'),action=query.get('entryAction');
  if(!boardId||!fromNodeId||!toNodeId||!fromScreen||!action)return null;
  const board=manifest.boards?manifest.boards.find(b=>b.id===boardId):boardId===SINGLE_CANVAS.id?manifest:null;
  if(!board)return null;
  const from=board.nodes.find(n=>n.id===fromNodeId),to=board.nodes.find(n=>n.id===toNodeId);
  if(!from||!to||from.screen!==fromScreen||from.screen===to.screen||from.device!==context.device||to.screen!==context.screen||to.variant!==context.variant||to.device!==context.device)return null;
  if(!resolveRender(manifest,from.screen,from.variant,from.device)||!board.edges.some(e=>e.from===from.id&&e.to===to.id&&e.action===action))return null;
  return {fromScreen,action};
}
