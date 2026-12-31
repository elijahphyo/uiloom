import {surfaceFor as surfaceOf, STATE_TYPES} from '../screen-types.mjs';
import {organizeGraph,connectedNodeGroups} from './organizeGraph.mjs';
import {organizeOrthogonalRoutes} from './routeGraph.mjs';

import {index} from './flowGraph.mjs';

const kinds=Object.fromEntries(STATE_TYPES.map(type=>[type.id,[type.name,type.color]]));
const measuredByManifest=new WeakMap();
const getScreen=(m,n)=>index(m).screens.get(n?.screen),getVariant=(m,n)=>getScreen(m,n)?.variants.find(v=>v.id===n?.variant),getDevice=(m,n)=>index(m).devices.get(n?.device),size=(m,n)=>{const d=getDevice(m,n),h=d?.height??844;return {w:d?.width??390,h:surfaceOf(m,getScreen(m,n))==='web'?Math.max(h,measuredByManifest.get(m)?.[n.id]??n.height??h):h}};
const portLabel=k=>kinds[k]?.[0]??'Custom';
const artboardBox=(m,n)=>{const s=size(m,n);return {x:n.x,y:n.y-28,w:s.w,h:s.h+28}};
const displayBox=artboardBox;
// Extra breathing room for layout only. Switching views never moves content.
const shell=(m,n)=>{const b=artboardBox(m,n);return {x:b.x-52,y:b.y-44,w:b.w+104,h:b.h+88}};
const canonical=(m,n)=>{const s=getScreen(m,n);return (s?.variants.find(v=>v.id==="default")??s?.variants.find(v=>v.kind==="default"))?.id===n?.variant};const title=(m,n)=>{const s=getScreen(m,n),v=getVariant(m,n);return s?.name+(!canonical(m,n)?' · '+v?.name:'')};
const color=(m,n)=>kinds[getVariant(m,n)?.kind]?.[1]??kinds.custom[1];
function edgeGeometry(m,e){
 const {nodes}=index(m),a=nodes.get(e.from),b=nodes.get(e.to);
 if(!a||!b)return null;
 const sourceBox=artboardBox(m,a),targetBox=artboardBox(m,b);
 const x=sourceBox.x+sourceBox.w+10,X=targetBox.x-10;
 const mid=box=>box.y+28+Math.min(360,(box.h-28)/2);
 return {...e,x,y:mid(sourceBox),X,Y:mid(targetBox),kind:getVariant(m,b)?.kind??'custom',
   primary:canonical(m,a)||a.screen===b.screen,sourceBox,targetBox,color:color(m,b),
   label:getScreen(m,a)?.actions.find(t=>t.id===e.action)?.name??e.action};
}
function organizeWithWires(m,scope,flowId,layoutKind='workflow'){
 const next=organizeGraph(m,scope,n=>shell(m,n),flowId,e=>{const g=edgeGeometry(m,e);return g?{from:g.y-g.sourceBox.y+44,to:g.Y-g.targetBox.y+44}:null},layoutKind),ids=new Set(next.nodes.filter(n=>scope.includes(n.device)).map(n=>n.id)),affected=new Set(next.edges.filter(e=>ids.has(e.from)||ids.has(e.to)).map(e=>e.id)),routes=new Map();
 if(next===m)return m;measuredByManifest.set(next,measuredByManifest.get(m)??{});
 // Flows projects automatic arrows from facing edges. Reorganizing explicitly
 // resets affected layout routes rather than generating old right-to-left wires.
 if(layoutKind==='workflow')return {...next,edges:next.edges.map(e=>{
  if(!affected.has(e.id))return e;
  const {routing,routePoints,waypoint,cornerRadius,...rest}=e;return rest;
 })};

 const route=(items,boxes,contain=false)=>{const changed=items.filter(e=>affected.has(e.id)).map(e=>e.id);if(!changed.length)return;const result=organizeOrthogonalRoutes(items,boxes,changed,layoutKind,contain);for(const [id,points] of result.routes)routes.set(id,points)};
 for(const device of next.devices){const lane=next.nodes.filter(n=>n.device===device.id),laneIds=new Set(lane.map(n=>n.id)),items=next.edges.filter(e=>laneIds.has(e.from)).map(e=>edgeGeometry(next,e)).filter(Boolean),parts=connectedNodeGroups(next,lane),component=new Map();for(const [i,group] of parts.entries())for(const n of group)component.set(n.id,i);
  if(layoutKind==='artboard'){route(items,lane.map(n=>({...shell(next,n),id:n.id})));continue;}
  for(const [i,group] of parts.entries()){const internal=items.filter(e=>component.get(e.from)===i&&component.get(e.to)===i);route(internal,group.map(n=>({...shell(next,n),id:n.id})),parts.length>1);}
  const cross=items.filter(e=>component.get(e.from)!==component.get(e.to));if(cross.length){const lanes=new Set([device.id,...cross.map(e=>next.nodes.find(n=>n.id===e.to)?.device)]);route(cross,next.nodes.filter(n=>lanes.has(n.device)).map(n=>({...shell(next,n),id:n.id})));}
 }
 return {...next,edges:next.edges.map(e=>{if(!routes.has(e.id))return e;const points=routes.get(e.id),{waypoint,cornerRadius,...rest}=e;return {...rest,routing:'orthogonal',routePoints:points,cornerRadius:18}})};
}
export {kinds,measuredByManifest,getScreen,getVariant,getDevice,size,shell,artboardBox,displayBox,
 canonical,title,color,portLabel,edgeGeometry,organizeWithWires};
