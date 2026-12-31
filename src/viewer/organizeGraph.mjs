/** Organize actual workflow paths or logical artboard inventory, then device lanes.
 * The supplied measure() returns outer shell geometry in world coordinates.
 * Positions in the returned manifest remain the content origin.
 */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const overlap=(a,b,gap=0)=>a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y;
function extent(boxes){if(!boxes.length)return{x:0,y:0,w:0,h:0};const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));return{x,y,w:Math.max(...boxes.map(b=>b.x+b.w))-x,h:Math.max(...boxes.map(b=>b.y+b.h))-y};}
function laneLayout(manifest,nodes,measure,preferredFlowId,portOffsets){
 const nodeMap=new Map(nodes.map(n=>[n.id,n])),order=new Map(nodes.map((n,i)=>[n.id,i]));
 const edges=manifest.edges.filter(e=>nodeMap.has(e.from)&&nodeMap.has(e.to)&&e.from!==e.to);
 const flows=manifest.flows.filter(f=>nodeMap.has(f.start)).sort((a,b)=>Number(b.id===preferredFlowId)-Number(a.id===preferredFlowId));
 const starts=[...new Set(flows.map(f=>f.start))],incoming=new Map(nodes.map(n=>[n.id,[]])),outgoing=new Map(nodes.map(n=>[n.id,[]]));
 for(const e of edges){incoming.get(e.to).push(e);outgoing.get(e.from).push(e)}
 // A downstream screen can also start another named journey; do not let
 // that start flatten the selected journey's actual forward sequence.
 const preferred=flows.find(f=>f.id===preferredFlowId),preferredEdges=new Set(preferred?.edges??[]);
 if(preferred){
  const reached=new Set([preferred.start]),pending=[preferred.start];
  for(let i=0;i<pending.length;i++)for(const e of outgoing.get(pending[i]))if(preferredEdges.has(e.id)&&!reached.has(e.to)){reached.add(e.to);pending.push(e.to)}
  for(let i=starts.length-1;i>=0;i--)if(starts[i]!==preferred.start&&reached.has(starts[i]))starts.splice(i,1);
 }
 for(const n of nodes)if(!incoming.get(n.id).length&&!starts.includes(n.id))starts.push(n.id);
 if(!starts.length)starts.push(nodes[0].id);
 const startSet=new Set(starts),distance=new Map(starts.map(id=>[id,0])),queue=[...starts];
 for(let i=0;i<queue.length;i++)for(const e of outgoing.get(queue[i]))if(!distance.has(e.to)){distance.set(e.to,distance.get(e.from)+1);queue.push(e.to)}
 // Favor actual forward paths from all starts. Ignore return/retry edges
 // only for placement; every original connection is retained and routed.
 const forward=new Map(nodes.map(n=>[n.id,[]])),parents=new Map(nodes.map(n=>[n.id,[]]));
 const reaches=(from,to)=>{const seen=new Set([from]),pending=[from];for(let i=0;i<pending.length;i++){if(pending[i]===to)return true;for(const e of forward.get(pending[i]))if(!seen.has(e.to)){seen.add(e.to);pending.push(e.to)}}return false};
 const priority=e=>distance.has(e.from)&&distance.has(e.to)?Number(distance.get(e.to)>distance.get(e.from))*2+Number(startSet.has(e.from)):0;
 for(const e of [...edges].sort((a,b)=>Number(preferredEdges.has(b.id))-Number(preferredEdges.has(a.id))||priority(b)-priority(a))){if(startSet.has(e.to)||reaches(e.to,e.from))continue;forward.get(e.from).push(e);parents.get(e.to).push(e)}
 const rank=new Map(nodes.map(n=>[n.id,0])),remaining=new Map(nodes.map(n=>[n.id,parents.get(n.id).length]));
 const ready=nodes.filter(n=>!remaining.get(n.id)).map(n=>n.id);
 for(let i=0;i<ready.length;i++){const id=ready[i];for(const e of forward.get(id)){rank.set(e.to,Math.max(rank.get(e.to),rank.get(id)+1));remaining.set(e.to,remaining.get(e.to)-1);if(!remaining.get(e.to))ready.push(e.to)}}
 const levels=new Map(),result=new Map(),placed=[],mainGap=240,crossGap=120;
 for(const n of nodes){const r=rank.get(n.id);if(!levels.has(r))levels.set(r,[]);levels.get(r).push(n)}
 let x=0;
 for(const level of [...levels.keys()].sort((a,b)=>a-b)){
  const rows=levels.get(level).map(n=>{const arrivals=parents.get(n.id).filter(e=>result.has(e.from)).map(e=>{const p=result.get(e.from),a=portOffsets?.(e);return p.y+(a?.from??0)-(a?.to??0)}).sort((a,b)=>a-b);const y=arrivals.length?arrivals.length%2?arrivals[Math.floor(arrivals.length/2)]:(arrivals[arrivals.length/2-1]+arrivals[arrivals.length/2])/2:null;return{n,y}}).sort((a,b)=>(a.y??Infinity)-(b.y??Infinity)||(starts.includes(a.n.id)?starts.indexOf(a.n.id):Infinity)-(starts.includes(b.n.id)?starts.indexOf(b.n.id):Infinity)||order.get(a.n.id)-order.get(b.n.id));
  let bottom=-Infinity,colW=0;for(const {n,y} of rows){const b=measure(n),top=Math.max(y??0,bottom+crossGap);result.set(n.id,{x,y:top});placed.push({id:n.id,x,y:top,w:b.w,h:b.h});bottom=top+b.h;colW=Math.max(colW,b.w)}x+=colW+mainGap;
 }
 const bounds=extent(placed);for(const [id,p] of result)result.set(id,{x:p.x-bounds.x,y:p.y-bounds.y});return{positions:result,w:bounds.w,h:bounds.h};
}
function screenGroups(manifest,nodes){
 return manifest.screens.map(screen=>({id:screen.id,nodes:nodes.filter(n=>n.screen===screen.id).sort((a,b)=>{
  const rank=n=>{const i=screen.variants.findIndex(v=>v.id===n.variant);return n.variant==='default'?-1:i};
  return rank(a)-rank(b)||a.id.localeCompare(b.id);
 })})).filter(g=>g.nodes.length);
}
function packStates(items,measure){
 const gap=48;let best=null,score=Infinity;
 // Shortest-column packing keeps different device and document heights compact.
 for(let cols=1;cols<=Math.min(items.length,4);cols++){const columns=Array.from({length:cols},()=>({w:0,h:0,list:[]}));for(const n of items){const col=columns.reduce((a,b)=>a.h<=b.h?a:b),b=measure(n),y=col.h;col.list.push({id:n.id,x:0,y,w:b.w,h:b.h});col.h=y+b.h+gap;col.w=Math.max(col.w,b.w)}let x=0,list=[];for(const col of columns){list.push(...col.list.map(b=>({...b,x})));x+=col.w+gap}const b=extent(list),cost=Math.max(b.w/1.5,b.h);if(cost<score){score=cost;best={...b,list}}}
 return best;
}
function inventoryLayout(manifest,nodes,measure){
 const positions=new Map(),groupGap=80,layouts=screenGroups(manifest,nodes).map(g=>packStates(g.nodes,measure));
 // Pack screen groups as intact rectangles, filling available side columns
 // rather than forcing a small last group below a tall web-page collection.
 const placed=[];for(const g of layouts){const xs=[0,...placed.map(b=>b.x+b.w+groupGap)],ys=[0,...placed.map(b=>b.y+b.h+groupGap)];let best=null,cost=Infinity;for(const x of xs)for(const y of ys){const b={x,y,w:g.w,h:g.h};if(placed.some(o=>overlap(b,o,groupGap)))continue;const extentNext=extent([...placed,b]),score=Math.max(extentNext.w/1.6,extentNext.h)+Math.sqrt(extentNext.w*extentNext.h)*.1+(x+y)*.015;if(score<cost){cost=score;best=b}}const b=best??{x:0,y:Math.max(0,...placed.map(p=>p.y+p.h+groupGap)),w:g.w,h:g.h};placed.push(b);for(const n of g.list)positions.set(n.id,{x:b.x+n.x,y:b.y+n.y})}
 const bounds=extent(placed);return {positions,w:bounds.w,h:bounds.h};
}
/** Disconnected workflow components share logical screens, not visual coordinates. */
export function connectedNodeGroups(manifest,nodes){
 const parent=new Map(nodes.map(n=>[n.id,n.id]));
 const find=id=>{let v=id;while(parent.get(v)!==v){parent.set(v,parent.get(parent.get(v)));v=parent.get(v)}return v};
 const union=(a,b)=>{if(!parent.has(a)||!parent.has(b))return;const x=find(a),y=find(b);if(x!==y)parent.set(y,x)};
 for(const e of manifest.edges)union(e.from,e.to);
 const groups=new Map();for(const n of nodes){const root=find(n.id);if(!groups.has(root))groups.set(root,[]);groups.get(root).push(n)}return [...groups.values()];
}
function deviceLayout(manifest,nodes,measure,flowId,portOffsets,kind){
 if(kind==='artboard')return inventoryLayout(manifest,nodes,measure);
 // Rank logical screens, not individual state placements. The quotient graph
 // exists only for layout; persisted actions, journeys and IDs stay untouched.
 const groups=screenGroups(manifest,nodes),groupByNode=new Map(),packed=new Map(),localByNode=new Map();
 for(const group of groups){const layout=packStates(group.nodes,measure);packed.set(group.id,layout);for(const n of layout.list){groupByNode.set(n.id,group.id);localByNode.set(n.id,n)}}
 const originals=new Map(manifest.edges.map(e=>[e.id,e])),preferred=new Set(manifest.flows.find(f=>f.id===flowId)?.edges??[]),seen=new Set(),edges=[];
 for(const e of [...manifest.edges].sort((a,b)=>Number(preferred.has(b.id))-Number(preferred.has(a.id)))){
  const from=groupByNode.get(e.from),to=groupByNode.get(e.to);
  if(!from||!to||from===to)continue;
  const key=JSON.stringify([from,to]);if(seen.has(key))continue;seen.add(key);edges.push({...e,from,to});
 }
 const graph={nodes:groups,edges,flows:manifest.flows.map(f=>({...f,start:groupByNode.get(f.start)})).filter(f=>f.start)};
 const offsets=e=>{const original=originals.get(e.id),p=portOffsets?.(original);return {from:localByNode.get(original.from).y+(p?.from??0),to:localByNode.get(original.to).y+(p?.to??0)}};
 const parts=connectedNodeGroups(graph,groups).map(group=>{
  const layout=laneLayout(graph,group,n=>packed.get(n.id),flowId,offsets),positions=new Map();
  for(const n of group){const p=layout.positions.get(n.id);for(const state of packed.get(n.id).list)positions.set(state.id,{x:p.x+state.x,y:p.y+state.y})}
  return {...layout,positions};
 });
 if(parts.length===1)return parts[0];const gap=kind==='artboard'?280:320;
 let best=null,score=Infinity;for(let cols=1;cols<=parts.length;cols++){let x=0,y=0,rowH=0,items=[];for(const [i,part] of parts.entries()){if(i&&i%cols===0){x=0;y+=rowH+gap;rowH=0}items.push({x,y,w:part.w,h:part.h,part});x+=part.w+gap;rowH=Math.max(rowH,part.h)}const b=extent(items),cost=Math.max(b.w/1.6,b.h);if(cost<score){score=cost;best={...b,items}}}
 const positions=new Map();for(const item of best.items)for(const [id,p] of item.part.positions)positions.set(id,{x:p.x+item.x,y:p.y+item.y});return {positions,w:best.w,h:best.h};
}
function freeOrigin(base,layout,obstacles,gap=120){const valid=p=>!obstacles.some(o=>overlap({...p,w:layout.w,h:layout.h},o,gap));if(valid(base))return base;
 const xs=[base.x],ys=[base.y];for(const o of obstacles){xs.push(o.x+o.w+gap,o.x-layout.w-gap);ys.push(o.y+o.h+gap,o.y-layout.h-gap);}
 let best=null,score=Infinity;for(const x of xs)for(const y of ys){const p={x,y},dist=Math.hypot(x-base.x,y-base.y);if(dist<score&&valid(p)){score=dist;best=p;}}return best??{x:Math.max(base.x,...obstacles.map(o=>o.x+o.w+gap)),y:base.y};
}
export function organizeGraph(manifest,deviceIds,measure,preferredFlowId,portOffsets,layoutKind='workflow'){
 const allowed=new Set(deviceIds),scoped=manifest.nodes.filter(n=>allowed.has(n.device));if(!scoped.length)return manifest;
 const untouched=manifest.nodes.filter(n=>!allowed.has(n.device)),obstacles=[];for(const d of manifest.devices){const nodes=untouched.filter(n=>n.device===d.id);if(nodes.length)obstacles.push(extent(nodes.map(measure)));}
 const base=extent(scoped.map(measure)),positions=new Map();
 const layouts=manifest.devices.filter(d=>allowed.has(d.id)).map(d=>{const nodes=scoped.filter(n=>n.device===d.id);return {nodes,layout:nodes.length?deviceLayout(manifest,nodes,measure,preferredFlowId,portOffsets,layoutKind):null}}).filter(d=>d.layout);
 // Pick a compact device-lane shelf arrangement for overview rather than one
 // long vertical strip. Device lanes remain independently organized.
 let packed=[],best=Infinity;for(let cols=1;cols<=layouts.length;cols++){let x=base.x,y=base.y,rowH=0,i=0,items=[];for(const {layout} of layouts){if(i&&i%cols===0){x=base.x;y+=rowH+120;rowH=0;}items.push({x,y,w:layout.w,h:layout.h});x+=layout.w+120;rowH=Math.max(rowH,layout.h);i++;}const b=extent(items),cost=Math.max(b.w/1.6,b.h);if(cost<best){best=cost;packed=items;}}
 for(const [i,{nodes,layout}] of layouts.entries()){const old=extent(nodes.map(measure)),origin=freeOrigin(deviceIds.length>1?packed[i]:{x:old.x,y:old.y},layout,obstacles);
  for(const n of nodes){const p=layout.positions.get(n.id),b=measure(n);positions.set(n.id,{x:origin.x+p.x+n.x-b.x,y:origin.y+p.y+n.y-b.y});}obstacles.push({...origin,w:layout.w,h:layout.h});
 }
 const old=new Map(manifest.nodes.map(n=>[n.id,n])),nodes=manifest.nodes.map(n=>positions.has(n.id)?{...n,...positions.get(n.id)}:n);
 function delta(id){const a=old.get(id),b=positions.get(id);return a&&b?{x:b.x-a.x,y:b.y-a.y}:{x:0,y:0};}
 const edges=manifest.edges.map(e=>{if(!e.waypoint||(!positions.has(e.from)&&!positions.has(e.to)))return e;const a=old.get(e.from),b=old.get(e.to),da=delta(e.from),db=delta(e.to),aa=measure(a),bb=measure(b),ax=aa.x+aa.w/2,ay=aa.y+aa.h/2,bx=bb.x+bb.w/2,by=bb.y+bb.h/2,vx=bx-ax,vy=by-ay,t=clamp(((e.waypoint.x-ax)*vx+(e.waypoint.y-ay)*vy)/(vx*vx+vy*vy||1),0,1);return{...e,waypoint:{x:e.waypoint.x+da.x*(1-t)+db.x*t,y:e.waypoint.y+da.y*(1-t)+db.y*t}};});
 return {...manifest,nodes,edges};
}
