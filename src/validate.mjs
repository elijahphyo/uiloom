import {readManifest,renderSources} from './uiloom-model.mjs';
import {SINGLE_CANVAS} from './review-model.mjs';
import {workspaceFile} from './workspace.mjs';

export function graphWarnings(manifest) {
  const warnings=[];
  const statuses=new Map(manifest.screens.flatMap(s=>s.variants.map(v=>[s.id+'/'+v.id,v.status])));
  for(const p of manifest.proposals??[]){
    const key=p.screen+'/'+p.state;
    if(!p.proposal)warnings.push(key+' has no proposal description.');
    if(statuses.get(key)==='implemented'&&p.decision!=='approved')
      warnings.push(key+' is implemented with a '+p.decision+' proposal. Check the approved scope.');
  }
  for(const board of manifest.boards??[manifest]){
    const warn=message=>warnings.push((board.id??SINGLE_CANVAS.id)+' / '+message);
    const nodes=new Map(board.nodes.map(n=>[n.id,n]));
    const edges=new Map(board.edges.map(e=>[e.id,e]));
    const placements=new Map(), routes=new Map(), memberships=new Set();
    const checkTarget=(id,label)=>{
      const n=nodes.get(id);
      const key=n.screen+'/'+n.variant;
      if(statuses.get(key)==='unhandled')warn(label+' points to unhandled '+key+' on '+n.device+'.');
    };
    for(const node of board.nodes){
      const key=[node.screen,node.variant,node.device].join('/');
      if(placements.has(key))warn('nodes '+placements.get(key)+' and '+node.id+' both place '+key+'.');
      else placements.set(key,node.id);
    }
    for(const flow of board.flows){
      checkTarget(flow.start,'flow '+flow.id+' start');
      const outgoing=new Map();
      for(const id of flow.edges){
        memberships.add(id);
        const edge=edges.get(id);
        if(!outgoing.has(edge.from))outgoing.set(edge.from,[]);
        outgoing.get(edge.from).push(edge.to);
      }
      const reachable=new Set([flow.start]);
      for(const from of reachable)for(const to of outgoing.get(from)??[])reachable.add(to);
      for(const id of flow.edges)if(!reachable.has(edges.get(id).from))
        warn('flow '+flow.id+' / edge '+id+' is unreachable from '+flow.start+'.');
    }
    for(const edge of board.edges){
      checkTarget(edge.to,'edge '+edge.id);
      const key=edge.from+'/'+edge.action;
      if(!routes.has(key))routes.set(key,[]);
      routes.get(key).push(edge.id);
    }
    for(const [key,ids] of routes)if(ids.length>1&&ids.some(id=>!memberships.has(id)))
      warn(key+' has ambiguous connections outside named flows ('+ids.join(', ')+').');
  }
  return warnings;
}

export async function validateProject(directory) {
  const manifest=await readManifest(directory);
  if(!manifest)throw new Error('No uiloom.json in '+directory+'.');
  const issues=[];
  for(const source of renderSources(manifest)){
    let file;
    try { file=await workspaceFile(directory,source); }
    catch (error) { if(!['ENOENT','ENOTDIR'].includes(error.code))throw error; }
    if(!file) {
      const refs=manifest.screens.flatMap(s=>s.variants.filter(v=>v.status==='implemented'&&(v.source??s.source)===source).map(v=>s.id+'/'+v.id));
      issues.push(refs.join(', ')+': missing or invalid source '+source);
    }
  }
  if(issues.length)throw new Error(issues.join('\n'));
  return {name:manifest.name, warnings:graphWarnings(manifest)};
}
