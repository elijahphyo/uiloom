import {index,inScope} from './flowGraph.mjs';
import {surfaceFor} from '../screen-types.mjs';

export function compatibleFlows(graph,node,device=node?.device) {
  if (!node) return [];
  const surface = n => surfaceFor(graph,graph.screens.find(s=>s.id===n.screen));
  const edges = new Set(graph.edges.filter(e=>e.from===node.id||e.to===node.id).map(e=>e.id));
  return graph.flows.filter(flow=>{
    const start=graph.nodes.find(n=>n.id===flow.start);
    return start?.device===device && (surface(start)===surface(node)||flow.edges.some(id=>edges.has(id)));
  });
}

export function availableActions(graph,from,flowId) {
  const {nodes,screens,outgoing,flows}=index(graph);
  const node=nodes.get(from);
  if(!node || flowId!=null && nodes.get(flows.get(flowId)?.flow.start)?.device!==node.device)return [];
  const used=new Set((outgoing.get(from)??[]).filter(e=>inScope(graph,e.id,flowId)).map(e=>e.action));
  return screens.get(node.screen).actions.filter(a=>!used.has(a.id));
}

// Adding never infers permission to redirect a matching trigger.
export function connectionTarget(graph,{edgeId},flowId) {
  const {flows,edges,owners}=index(graph);
  return {edge:edges.get(edgeId),owners:owners.get(edgeId)??[],flow:flows.get(flowId)?.flow};
}

export function changeConnection(graph,connection,flowId,newId) {
  const {from,to,action,edgeId,scope}=connection;
  const {edge,owners,flow}=connectionTarget(graph,connection,flowId);
  const source=graph.nodes.find(n=>n.id===from);
  const target=graph.nodes.find(n=>n.id===to);
  if (!source||!target||source.device!==target.device) throw new Error('Choose a target on the same device.');
  if (flowId!=null && !flow) throw new Error('Select an existing journey.');
  if (edgeId ? edge?.from!==from || edge?.action!==action || !inScope(graph,edgeId,flowId)
             : !availableActions(graph,from,flowId).some(a=>a.id===action)) throw new Error('Select the exact action in Connections.');
  if (edge && edge.action===action && edge.to===to) return graph;
  if (scope && scope!=='*' && flow && scope!==flow.id) throw new Error('Switch to the owning journey first.');
  const single=owners.length>1 && scope!=='*' ? owners.find(f=>f.id===(scope??flowId)) : null;
  if (owners.length>1 && !single && scope!=='*') throw new Error('Choose which flow to change.');
  const affected=single ? [single] : owners;
  if (affected.some(f=>graph.edges.some(e=>e.id!==edge.id && e.from===from && e.action===action && f.edges.includes(e.id))))
    throw new Error('This trigger already has a destination in the selected flow.');
  if (edge && !single) {
    // A new endpoint invalidates hand-edited geometry. A trigger rename does not.
    const replacement=edge.to===to ? {...edge,action} : {id:edge.id,from,to,action};
    return {...graph,edges:graph.edges.map(e=>e===edge ? replacement : e)};
  }
  const next={id:newId,from,to,action};
  return {...graph,edges:[...graph.edges,next],flows:graph.flows.map(f=>{
    if (single) return f===single ? {...f,edges:f.edges.map(id=>id===edge.id?newId:id)} : f;
    return f===flow ? {...f,edges:[...f.edges,newId]} : f;
  })};
}

// Editing one owner's bend must not change any other journey's route.
export function changeRoute(graph,next,flowId,scope,newId) {
  const {edge,owners}=connectionTarget(graph,{edgeId:next.id},flowId);
  if(!edge||!inScope(graph,next.id,flowId)||edge.from!==next.from||edge.to!==next.to||edge.action!==next.action)
    throw new Error('Select the exact action in Connections.');
  if(owners.length<2||scope==='*')
    return {...graph,edges:graph.edges.map(e=>e===edge?next:e)};
  const owner=owners.find(f=>f.id===scope);
  if(!owner||flowId!=null&&owner.id!==flowId)throw new Error('Choose which flow to change.');
  return {...graph,edges:[...graph.edges,{...next,id:newId}],flows:graph.flows.map(f=>f===owner?
    {...f,edges:f.edges.map(id=>id===edge.id?newId:id)}:f)};
}

export function disconnect(graph,edgeId,scope) {
  const owners=graph.flows.filter(flow=>flow.edges.includes(edgeId));
  if(owners.length>1 && scope!=='*' && !owners.some(f=>f.id===scope))
    throw new Error('Choose which flow to disconnect.');
  const shared=owners.length>1 && scope!=='*';
  return {
    ...graph,
    edges:shared ? graph.edges : graph.edges.filter(e=>e.id!==edgeId),
    flows:graph.flows.map(f=>shared && f.id!==scope ? f : {...f,edges:f.edges.filter(id=>id!==edgeId)}),
  };
}

export function removePreview(graph,nodeId,replacements) {
  const node=graph.nodes.find(n=>n.id===nodeId);
  const nodes=graph.nodes.filter(n=>n.id!==nodeId);
  const edges=graph.edges.filter(e=>e.from!==nodeId&&e.to!==nodeId);
  const remaining=new Set(edges.map(e=>e.id));
  const flows=graph.flows.flatMap(flow=>{
    let start=flow.start;
    if (start===nodeId) {
      start=replacements.get(flow.id);
      if (start==='') return [];
      if (!nodes.some(n=>n.id===start && n.device===node.device)) throw new Error('Select a new start or remove the flow.');
    }
    return [{...flow,start,edges:flow.edges.filter(id=>remaining.has(id))}];
  });
  return {...graph,nodes,edges,flows,...(graph.annotations&&{annotations:graph.annotations.filter(a=>a.node!==nodeId)})};
}
