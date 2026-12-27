/** Organize graph by logical screen groups, then device lanes.
 * The supplied measure() returns outer shell geometry in world coordinates.
 * Positions in the returned manifest remain the content origin.
 */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const overlap=(a,b,gap=0)=>a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y;
function extent(boxes){if(!boxes.length)return{x:0,y:0,w:0,h:0};const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));return{x,y,w:Math.max(...boxes.map(b=>b.x+b.w))-x,h:Math.max(...boxes.map(b=>b.y+b.h))-y};}
function laneLayout(manifest,nodes,measure,preferredFlowId,portOffsets){
 const nodeMap=new Map(nodes.map(n=>[n.id,n])),groups=new Map(),screenOrder=new Map(manifest.screens.map((s,i)=>[s.id,i])),laneEdges=manifest.edges.filter(e=>nodeMap.has(e.from)&&nodeMap.has(e.to)),edgeOrder=new Map(laneEdges.map((e,i)=>[e.id,i]));
 for(const node of nodes){if(!groups.has(node.screen))groups.set(node.screen,[]);groups.get(node.screen).push(node);}
 const laneFlows=manifest.flows.filter(f=>nodeMap.has(f.start)),flow=laneFlows.find(f=>f.id===preferredFlowId)??laneFlows[0],flowEdges=new Set(flow?.edges??[]),entry=nodeMap.get(flow?.start)?.screen??[...groups.keys()][0];
 const byScreen=new Map(manifest.screens.map(s=>[s.id,s])),canonical=new Map(),result=new Map(),placed=[];
 const offsets=e=>{const a=portOffsets?.(e);return {from:Number.isFinite(a?.from)?a.from:0,to:Number.isFinite(a?.to)?a.to:0};};
 for(const [id,items] of groups){const v=byScreen.get(id)?.variants??[];canonical.set(id,items.find(n=>n.variant==='default')??items.find(n=>v.find(s=>s.id===n.variant)?.kind==='default')??items[0]);}
 const isCanonical=id=>canonical.get(nodeMap.get(id)?.screen)?.id===id;
 const primary=(edges,rankOf)=>[...edges].sort((a,b)=>Number(flowEdges.has(b.id))-Number(flowEdges.has(a.id))||Number(isCanonical(b.from))-Number(isCanonical(a.from))||rankOf(b.from)-rankOf(a.from)||edgeOrder.get(a.id)-edgeOrder.get(b.id))[0];
 const adj=new Map([...groups.keys()].map(id=>[id,new Set()]));for(const e of laneEdges){const a=nodeMap.get(e.from),b=nodeMap.get(e.to);if(a.screen!==b.screen)adj.get(a.screen).add(b.screen);}
 const rank=new Map(),visitOrder=new Map();if(entry){rank.set(entry,0);visitOrder.set(entry,0);}const queue=entry?[entry]:[];let seen=1;
 while(queue.length){const id=queue.shift();for(const next of [...(adj.get(id)??[])].sort((a,b)=>(screenOrder.get(a)??1e6)-(screenOrder.get(b)??1e6)||a.localeCompare(b))){if(rank.has(next))continue;rank.set(next,rank.get(id)+1);visitOrder.set(next,seen++);queue.push(next);}}
 const disconnectedRank=Math.max(0,...rank.values())+1;for(const id of groups.keys())if(!rank.has(id)){rank.set(id,disconnectedRank);visitOrder.set(id,seen++);}
 const levels=new Map();for(const id of groups.keys()){const level=rank.get(id);if(!levels.has(level))levels.set(level,[]);levels.get(level).push(canonical.get(id));}
 const rankOf=id=>rank.get(nodeMap.get(id)?.screen)??-1,mainGap=200,crossGap=120;
 const add=(n,x,y)=>{result.set(n.id,{x,y});placed.push({id:n.id,...measure(n),x,y});};
 let x=0;
 for(const level of [...levels.keys()].sort((a,b)=>a-b)){
  const rows=levels.get(level).map(n=>{const edge=primary(laneEdges.filter(e=>e.to===n.id&&rankOf(e.from)<level&&result.has(e.from)),rankOf);const a=edge?offsets(edge):null;return {n,y:n.screen===entry?0:edge?result.get(edge.from).y+a.from-a.to:null};}).sort((a,b)=>(a.y??Infinity)-(b.y??Infinity)||visitOrder.get(a.n.screen)-visitOrder.get(b.n.screen));
  let bottom=-Infinity,colW=0;for(const {n,y} of rows){const top=Math.max(y??0,bottom+crossGap);add(n,x,top);bottom=top+measure(n).h;colW=Math.max(colW,measure(n).w);}x+=colW+mainGap;
 }
 // Attach state branches to the already-placed screen skeleton. Keep forward
 // columns, but prefer free rows beside or below the main route, not a tall
 // isolated state column that separates canonical navigation screens.
 for(const [id,items] of groups){const root=canonical.get(id),variants=items.filter(n=>n!==root);if(!variants.length)continue;const ids=new Set(items.map(n=>n.id)),ranks=new Map([[root.id,0]]),q=[root.id];
  while(q.length){const n=q.shift();for(const e of laneEdges){if(e.from!==n||!ids.has(e.to)||ranks.has(e.to))continue;ranks.set(e.to,ranks.get(n)+1);q.push(e.to);}}
  const disconnected=Math.max(0,...ranks.values())+1;for(const n of variants)if(!ranks.has(n.id))ranks.set(n.id,disconnected);
  const order=new Map((byScreen.get(id)?.variants??[]).map((v,i)=>[v.id,i])),sorted=[...variants].sort((a,b)=>ranks.get(a.id)-ranks.get(b.id)||(order.get(a.variant)??1e6)-(order.get(b.variant)??1e6)||a.id.localeCompare(b.id));
  for(const n of sorted){const r=ranks.get(n.id),edge=primary(laneEdges.filter(e=>e.to===n.id&&ids.has(e.from)&&ranks.get(e.from)<r&&result.has(e.from)),id=>ranks.get(id)??-1),source=nodeMap.get(edge?.from)??root,sp=result.get(source.id),off=edge?offsets(edge):{from:0,to:0},box=measure(n),minX=sp.x+measure(source).w+176,desiredY=sp.y+off.from-off.to;
   const ys=new Set([desiredY,0,...placed.map(b=>b.y+b.h+104)]),xs=[minX,...placed.map(b=>b.x+b.w+176).filter(v=>v>=minX)];
   let best=null,score=Infinity;const extentBefore=extent(placed);
   for(const xx of xs)for(const yy of ys){const b={x:xx,y:yy,w:box.w,h:box.h};if(placed.some(o=>overlap(b,o,96)))continue;const next=extent([...placed,b]),cost=Math.abs(xx-minX)*.8+Math.abs(yy-desiredY)*1.3+Math.max(0,next.h-extentBefore.h)*1.15+Math.max(0,next.w-extentBefore.w)*.8;if(cost<score){score=cost;best=b;}}
   add(n,best?.x??minX,best?.y??Math.max(...placed.map(b=>b.y+b.h))+64);
  }
 }
 const bounds=extent(placed);for(const n of nodes){const p=result.get(n.id);result.set(n.id,{x:p.x-bounds.x,y:p.y-bounds.y});}
 return {positions:result,w:bounds.w,h:bounds.h};
}
function inventoryLayout(manifest,nodes,measure){
 const groups=manifest.screens.map(s=>({screen:s,nodes:nodes.filter(n=>n.screen===s.id).sort((a,b)=>s.variants.findIndex(v=>v.id===a.variant)-s.variants.findIndex(v=>v.id===b.variant)||a.id.localeCompare(b.id))})).filter(g=>g.nodes.length);
 const positions=new Map(),gap=48,groupGap=80,layouts=[];
 // Shortest-column packing keeps varying web document heights compact while
 // retaining each logical screen's complete state collection.
 for(const {nodes:items} of groups){let best=null,score=Infinity;for(let cols=1;cols<=Math.min(items.length,4);cols++){const columns=Array.from({length:cols},()=>({w:0,h:0,list:[]}));for(const n of items){const col=columns.reduce((a,b)=>a.h<=b.h?a:b),b=measure(n),y=col.h;col.list.push({id:n.id,x:0,y,w:b.w,h:b.h});col.h=y+b.h+gap;col.w=Math.max(col.w,b.w)}let x=0,list=[];for(const col of columns){list.push(...col.list.map(b=>({...b,x})));x+=col.w+gap}const b=extent(list),cost=Math.max(b.w/1.5,b.h);if(cost<score){score=cost;best={...b,list}}}layouts.push(best)}
 // Pack screen groups as intact rectangles, filling available side columns
 // rather than forcing a small last group below a tall web-page collection.
 const placed=[];for(const g of layouts){const xs=[0,...placed.map(b=>b.x+b.w+groupGap)],ys=[0,...placed.map(b=>b.y+b.h+groupGap)];let best=null,cost=Infinity;for(const x of xs)for(const y of ys){const b={x,y,w:g.w,h:g.h};if(placed.some(o=>overlap(b,o,groupGap)))continue;const extentNext=extent([...placed,b]),score=Math.max(extentNext.w/1.6,extentNext.h)+Math.sqrt(extentNext.w*extentNext.h)*.1+(x+y)*.015;if(score<cost){cost=score;best=b}}const b=best??{x:0,y:Math.max(0,...placed.map(p=>p.y+p.h+groupGap)),w:g.w,h:g.h};placed.push(b);for(const n of g.list)positions.set(n.id,{x:b.x+n.x,y:b.y+n.y})}
 const bounds=extent(placed);return {positions,w:bounds.w,h:bounds.h};
}
/** Disconnected workflow components share logical screens, not visual coordinates. */
export function connectedNodeGroups(manifest,nodes){
 const parent=new Map(nodes.map(n=>[n.id,n.id])),firstByScreen=new Map();
 const find=id=>{let v=id;while(parent.get(v)!==v){parent.set(v,parent.get(parent.get(v)));v=parent.get(v)}return v};
 const union=(a,b)=>{if(!parent.has(a)||!parent.has(b))return;const x=find(a),y=find(b);if(x!==y)parent.set(y,x)};
 for(const n of nodes){if(firstByScreen.has(n.screen))union(firstByScreen.get(n.screen),n.id);else firstByScreen.set(n.screen,n.id)}
 for(const e of manifest.edges)union(e.from,e.to);
 const groups=new Map();for(const n of nodes){const root=find(n.id);if(!groups.has(root))groups.set(root,[]);groups.get(root).push(n)}return [...groups.values()];
}
function deviceLayout(manifest,nodes,measure,flowId,portOffsets,kind){
 const parts=connectedNodeGroups(manifest,nodes).map(group=>kind==='artboard'?inventoryLayout(manifest,group,measure):laneLayout(manifest,group,measure,flowId,portOffsets));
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
