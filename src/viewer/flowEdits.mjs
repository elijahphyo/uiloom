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

// A properties row targets an exact edge. A new wire targets only the selected flow.
export function connectionTarget(graph, connection, flowId) {
  const {edgeId,from,action}=connection;
  const flow=graph.flows.find(f=>f.id===flowId);
  const matches=graph.edges.filter(e=>e.from===from && e.action===action && (!flow||flow.edges.includes(e.id)));
  const edge=edgeId ? graph.edges.find(e=>e.id===edgeId) : matches.length===1 ? matches[0] : undefined;
  const owners=edge ? graph.flows.filter(f=>f.edges.includes(edge.id)) : [];
  return {edge,owners,flow,ambiguous:!edgeId && matches.length>1};
}

export function changeConnection(graph,connection,flowId,newId) {
  const {from,to,action,edgeId,scope}=connection;
  const {edge,owners,flow,ambiguous}=connectionTarget(graph,connection,flowId);
  const source=graph.nodes.find(n=>n.id===from);
  const target=graph.nodes.find(n=>n.id===to);
  if (!source||!target||source.device!==target.device) throw new Error('Choose a target on the same device.');
  if (ambiguous || (edgeId && edge?.from!==from)) throw new Error('Select the exact output in Properties.');
  if (edge && edge.action===action && edge.to===to) return graph;
  if (!edge && flow && graph.nodes.find(n=>n.id===flow.start)?.device!==source.device)
    throw new Error('Select a flow on this device.');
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
