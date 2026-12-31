// An index belongs to a single immutable board revision. Never key it by a
// project-global node ID: different boards can use the same placement IDs.
const indexes = new WeakMap();
const byId = rows => new Map(rows.map(row => [row.id, row]));
function append(map, key, value) {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
}
export function index(graph) {
  if (indexes.has(graph)) return indexes.get(graph);
  const outgoing = new Map(), incoming = new Map(), owners = new Map(), groups = new Map();
  const edges = byId(graph.edges), flows = new Map();
  for (const edge of graph.edges) {
    append(outgoing, edge.from, edge);
    append(incoming, edge.to, edge);
  }
  for (const flow of graph.flows) {
    const members = new Set([flow.start]), ids = new Set(flow.edges);
    for (const id of ids) {
      const edge = edges.get(id);
      if (!edge) continue;
      members.add(edge.from);
      members.add(edge.to);
      append(owners, id, flow);
    }
    flows.set(flow.id, { flow, members, ids });
  }
  for (const n of graph.nodes) append(groups, groupKey(n), n);
  const result = {edges, outgoing, incoming, owners, flows, groups,
    nodes:byId(graph.nodes), screens:byId(graph.screens), devices:byId(graph.devices)};
  indexes.set(graph, result);
  return result;
}

export const groupKey = n => JSON.stringify([n.device,n.screen]);

// null is the explicit Explore board scope. A missing named flow must never
// widen playback to the entire board.
export function resolveAction(graph, source, action, scope) {
  const {outgoing, flows, nodes, screens} = index(graph);
  const matches = (outgoing.get(source) ?? []).filter(e => e.action === action);
  const scoped = scope == null ? matches : matches.filter(e => flows.get(scope)?.ids.has(e.id));
  if (!scoped.length) return {status:matches.length ? 'outside' : 'missing'};
  const destinations = new Map(scoped.map(e=>[e.to,e]));
  if (destinations.size > 1) return {status:'ambiguous',choices:[...destinations.values()]};
  const edge = scoped[0], node = nodes.get(edge.to);
  if (!node || node.device !== nodes.get(source)?.device) return {status:'missing'};
  if (screens.get(node.screen)?.variants.find(v=>v.id===node.variant)?.status !== 'implemented')
    return {status:'unhandled',node};
  return {status:'ready',edge,node};
}

export function flowLabel(graph,flow) {
  return graph.flows.some(f=>f.id!==flow.id&&f.name===flow.name)
    ? flow.name+' · '+flow.edges.length+' links · '+flow.id : flow.name;
}

export function inScope(graph,id,scope) {
  return scope==null || !!index(graph).flows.get(scope)?.ids.has(id);
}

export function canEnter(graph,node,scope) {
  return !!node && (scope==null || !!index(graph).flows.get(scope)?.members.has(node.id));
}

export function restoreGroups(graph,stored) {
  const {groups}=index(graph);
  return new Set(Array.isArray(stored)?stored.filter(key=>groups.get(key)?.length>1):[]);
}

export function groupView(graph, visible, collapsed, selected) {
  const representatives=new Map(), groups=[];
  for (const [key,members] of index(graph).groups) {
    if (members.length<2) continue;
    const screen=index(graph).screens.get(members[0].screen);
    const first=screen?.variants.find(v=>v.kind==='default')?.id;
    const primary=members.find(n=>n.id===selected)??members.find(n=>n.variant==='default')??members.find(n=>n.variant===first)??members[0];
    const folded=collapsed.has(key);
    groups.push({key,members,primary,folded});
    if (folded) for (const n of members) representatives.set(n.id,primary.id);
  }
  return {groups,representatives, nodes:visible.filter(n=>!representatives.has(n.id)||representatives.get(n.id)===n.id)};
}

// Only the presentation is bundled. Each direction keeps its exact action,
// owners and route. Opening an authored route exposes its own bend.
export function projectPaths(edges, view, selected, focused) {
  const shown = new Set(view.nodes.map(n=>n.id));
  const rep = id => view.representatives.get(id)??id;
  const pairs = new Map();
  for (const e of edges) {
    const from=rep(e.from),to=rep(e.to);
    if (!shown.has(from)||!shown.has(to)||(from===to && view.representatives.has(e.from))) continue;
    if (focused && from!==rep(selected) && to!==rep(selected)) continue;
    const key=JSON.stringify(from<to?[from,to]:[to,from]);
    if (!pairs.has(key)) pairs.set(key,{from,to,actions:[],reverse:false});
    const pair=pairs.get(key);
    pair.actions.push(e);
    if (from!==pair.from) pair.reverse=true;
  }
  return [...pairs.values()];
}

// Limit only the overview. Explicit All and exact inspections stay available.
export function visibleActions(graph,edges,mode,selected,view,chosen,visited) {
  if(mode==='none')return [];
  if(chosen)return edges.filter(e=>e.id===chosen);
  if(!selected||mode==='all')return edges;
  const rep=id=>view.representatives.get(id)??id;
  const focus=rep(selected);
  const incident=edges.filter(e=>rep(e.from)===focus||rep(e.to)===focus);
  if(incident.length>12){
    // Reduce the number of paths, never the actions on a path. If the last
    // visit arrived on an inbound-only path it still needs its arrowhead.
    const destinations=new Set();
    for(const e of incident){
      if(rep(e.from)===focus)destinations.add(rep(e.to));
      if(e.id===visited)destinations.add(rep(e.from));
    }
    return incident.filter(e=>rep(e.from)===focus||destinations.has(rep(e.from)));
  }
  return mode==='selected'||edges.length>100?incident:edges;
}

export function journeyNodes(graph,flow) {
  const {nodes,outgoing,flows}=index(graph),ids=flows.get(flow.id).ids;
  const seen=new Set([flow.start]);
  for(const from of seen)for(const e of outgoing.get(from)??[])if(ids.has(e.id))seen.add(e.to);
  return Array.from(seen,id=>nodes.get(id)).filter(Boolean);
}
