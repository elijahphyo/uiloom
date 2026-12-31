import {orthogonalGeometry} from './routeGraph.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const pt=(x,y)=>({x,y}),text=p=>p.x+' '+p.y;
export function curveGeometry(e,rank=0,count=1){const {x,y,X,Y}=e,dx=X-x,dy=Y-y,offset=(rank-(count-1)/2)*24,c=clamp(Math.abs(dx)*.43+Math.abs(dy)*.16,65,420)+rank*12,a=pt(x+c,y),b=pt(X-c,Y);let waypoint=e.waypoint;
 if(!waypoint&&dx<0&&Math.abs(dy)<100)waypoint=pt((x+X)/2,Math.min(e.sourceBox.y,e.targetBox.y)-100-rank*35);if(!waypoint){const sag=dx>=0?clamp(Math.hypot(dx,dy)*.035,6,42):0;if(sag||offset)waypoint=pt((x+X)/2,(y+Y)/2+sag+offset);}
 if(waypoint){const w=waypoint,d1=clamp(Math.hypot(w.x-x,w.y-y)*.36,35,260),d2=clamp(Math.hypot(X-w.x,Y-w.y)*.36,35,260),vx=X-x,vy=Y-y,length=Math.hypot(vx,vy)||1,tx=vx/length,ty=vy/length;return {segments:[[pt(x,y),pt(x+d1,y),pt(w.x-tx*d1,w.y-ty*d1),w],[w,pt(w.x+tx*d2,w.y+ty*d2),pt(X-d2,Y),pt(X,Y)]],handle:w};}
 return {segments:[[pt(x,y),a,b,pt(X,Y)]],handle:pt((x+3*a.x+3*b.x+X)/8,(y+3*a.y+3*b.y+Y)/8)};
}
// Rank in input order, including orthogonal siblings, without a peer scan per edge.
export function curveGraph(items){
 const groups=new Map();
 const ranks=items.map(e=>{
  if(!groups.has(e.from))groups.set(e.from,new Map());
  const targets=groups.get(e.from);
  if(!targets.has(e.to))targets.set(e.to,{count:0});
  const group=targets.get(e.to);
  return {rank:group.count++,group};
 });
 return items.map((e,i)=>{
  if(e.routing==='orthogonal'){
   const geometry=orthogonalGeometry(e);
   return {...e,...geometry,bounds:wireBounds(geometry.points)};
  }
  const {rank,group}=ranks[i],{segments,handle}=curveGeometry(e,rank,group.count);
  const path='M'+text(segments[0][0])+segments.map(s=>' C'+s.slice(1).map(text).join(' ')).join('');
  return {...e,path,handle,bounds:wireBounds(segments.flat())};
 });
}

// A cubic stays inside the hull of its controls. Endpoints alone would
// incorrectly hide wires that bend back into the visible area.
function wireBounds(points){
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 return {left:Math.min(...xs)-12,right:Math.max(...xs)+12,top:Math.min(...ys)-12,bottom:Math.max(...ys)+12};
}

// Keep authored route handles attached to their endpoints during node movement.
// Drag updates use the original manifest, so displacement never accumulates.
export function translateNodeWithWires(manifest,id,x,y){
 const old=manifest.nodes.find(n=>n.id===id);if(!old)return manifest;
 const dx=x-old.x,dy=y-old.y;if(dx===0&&dy===0)return manifest;
 const nodes=manifest.nodes.map(n=>n.id===id?{...n,x,y}:n);
 const edges=manifest.edges.map(e=>{const source=e.from===id,target=e.to===id;if(!source&&!target)return e;
  const shift=(Number(source)+Number(target))/2;let next=e;
  if(e.waypoint)next={...next,waypoint:{x:e.waypoint.x+dx*shift,y:e.waypoint.y+dy*shift}};
  if(e.routing==='orthogonal'&&e.routePoints?.length){const p=e.routePoints;
   const points=p.length===4?p.map((v,i)=>({x:v.x+dx*(i<2?Number(source):Number(target)),y:v.y+dy*(i===0?Number(source):i===3?Number(target):shift)})):p.map((v,i)=>{const t=p.length===1?.5:i/(p.length-1),w=(source?1-t:0)+(target?t:0);return{x:v.x+dx*w,y:v.y+dy*w}});
   next={...next,routePoints:points};
  }
  return next;
 });
 return {...manifest,nodes,edges};
}
