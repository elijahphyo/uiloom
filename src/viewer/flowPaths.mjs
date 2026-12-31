import {edgeGeometry} from './graphGeometry.mjs';
import {routePath} from './routeGraph.mjs';

// Work along the direction of travel, transposing vertical routes. Only
// automatic arrows get a detour. Saved paths stay in authored coordinates.
function avoidArtboards(edge,boxes,from,to){
 const vertical=edge.vertical;
 const {x,y,X,Y}=vertical??edge;
 const start=vertical?y:x,end=vertical?Y:X,a=vertical?x:y,b=vertical?X:Y;
 const low=Math.min(start,end),high=Math.max(start,end);
 let lower=Infinity,upper=-Infinity,first=high,last=low;
 for(const box of boxes){
  if(box.id===from||box.id===to)continue;
  const lo=vertical?box.y:box.x,hi=lo+(vertical?box.h:box.w);
  if(lo<low||hi>high)continue;
  const near=vertical?box.x:box.y,far=near+(vertical?box.w:box.h);
  if(far<Math.min(a,b)-30||near>Math.max(a,b)+30)continue;
  first=Math.min(first,lo);last=Math.max(last,hi);
  lower=Math.min(lower,near-64);upper=Math.max(upper,far+64);
 }
 if(!Number.isFinite(lower))return;
 const lane=Math.abs(lower-(a+b)/2)<Math.abs(upper-(a+b)/2)?lower:upper;
 const s=(start+(start<end?first:last))/2,t=(end+(start<end?last:first))/2;
 const point=(u,v)=>vertical?{x:v,y:u}:{x:u,y:v};
 // Keep a detour clear of the direct arrow at a shared artboard edge.
 const offset=(value,box)=>{
  const min=vertical?box.x:box.y+28,max=vertical?box.x+box.w:box.y+box.h;
  return Math.min(max-20,Math.max(min+20,value+Math.sign(lane-value)*Math.min(112,(max-min)/4)));
 };
 const u=offset(a,edge.flip?edge.targetBox:edge.sourceBox);
 const v=offset(b,edge.flip?edge.sourceBox:edge.targetBox);
 const points=[point(start,u),point(s,u),point(s,lane),point(t,lane),point(t,v),point(end,v)];
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 return {path:routePath(points,24),handle:point((s+t)/2,lane),bounds:{
  left:Math.min(...xs)-12,right:Math.max(...xs)+12,top:Math.min(...ys)-12,bottom:Math.max(...ys)+12}};
}

// Automatic paths use facing artboard edges. Explicit routes retain their
// world-space bends, including paths going back to an earlier screen.
export function pathGeometry(graph,pair,chosen,representatives,boxes){
 const action=pair.actions.find(e=>e.id===chosen)??pair.actions[0];
 const from=representatives.get(action.from)??action.from,to=representatives.get(action.to)??action.to;
 // A folded path is a projection. Its old bends point at hidden placements.
 const projected=from!==action.from||to!==action.to;
 const e=edgeGeometry(graph,projected?{id:action.id,action:action.action,from,to}:action);
 const a=e.sourceBox,b=e.targetBox;
 const explicit=e.waypoint||e.routePoints?.length||e.routing==='orthogonal';
 if(!explicit&&pair.from!==pair.to){
  if(a.x>=b.x+b.w){
   e.x=a.x-10;e.X=b.x+b.w+10;
   const x=e.x;e.x=e.X;e.X=x;
   const y=e.y;e.y=e.Y;e.Y=y;
   e.flip=true;
  }else if(a.x+a.w>b.x&&(a.y+a.h<=b.y||b.y+b.h<=a.y)){
   const down=a.y<b.y;
   const x=a.x+a.w/2,X=b.x+b.w/2;
   const y=down?a.y+a.h+10:a.y-10,Y=down?b.y-10:b.y+b.h+10;
   const mid=(y+Y)/2;
   e.vertical={x,y,X,Y};
   e.automatic={path:'M'+x+' '+y+' C'+x+' '+mid+' '+X+' '+mid+' '+X+' '+Y,
    handle:{x:(x+X)/2,y:mid},bounds:{left:Math.min(x,X)-10,right:Math.max(x,X)+10,top:Math.min(y,Y)-10,bottom:Math.max(y,Y)+10}};
  }
 }
 if(!explicit&&from!==to){
  const detour=avoidArtboards(e,boxes,from,to);
  if(detour)e.automatic=detour;
 }
 return {...e,pair,projected};
}
