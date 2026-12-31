import React,{memo,useMemo,useLayoutEffect} from 'react';
import {index,projectPaths} from './flowGraph.mjs';
import {pathGeometry} from './flowPaths.mjs';
import {artboardBox,getScreen} from './graphGeometry.mjs';
import {curveGraph} from './curveGraph.mjs';
import {intersects,wireWindow} from './graphViewport.mjs';

function groupRects(graph,view){
 const placed=new Set(view.nodes.map(n=>n.id)),rects=[];
 for(const group of view.groups){
  if(group.folded||!placed.has(group.primary.id))continue;
  const boxes=group.members.map(n=>artboardBox(graph,n));
  const left=Math.min(...boxes.map(b=>b.x))-16,top=Math.min(...boxes.map(b=>b.y))-40;
  const right=Math.max(...boxes.map(b=>b.x+b.w))+16,bottom=Math.max(...boxes.map(b=>b.y+b.h))+16;
  // Dispersed states can surround unrelated artboards on an authored layout.
  // In this case keep the per-artboard group buttons and skip the envelope.
  if(view.nodes.some(n=>{
   if(n.screen===group.primary.screen&&n.device===group.primary.device)return false;
   const b=artboardBox(graph,n);
   return b.x<right&&b.x+b.w>left&&b.y<bottom&&b.y+b.h>top;
  }))continue;
  rects.push({left,top,right,bottom,group});
 }
 return rects;
}

// Overscanned labels can paint under panels. Only fully visible controls
// participate in keyboard navigation. Let the browser track camera transforms.
function useVisibleControls(stage,bounds,panels,playing) {
 useLayoutEffect(()=>{
  const root=stage.current,world=root?.querySelector('.ul-world');
  if(!world||playing)return;
  const selector='.ul-action-label,.ul-group-toggle,.ul-flow-handle';
  const box=s=>root.querySelector(s)?.getBoundingClientRect();
  const inset=[box('.ul-top')?.bottom,box('.ul-right')?.width,64,box('.ul-left')?.width];
  const observer=new IntersectionObserver(entries=>{
   for(const {target,intersectionRatio} of entries)target.setAttribute('tabindex',intersectionRatio>=.98?'0':'-1');
  },{rootMargin:inset.map(n=>-Math.ceil(n??0)+'px').join(' '),threshold:.98});
  const track=(el,method)=>{
   if(el.nodeType!==1)return;
   if(el.matches(selector))observer[method](el);
   el.querySelectorAll(selector).forEach(child=>observer[method](child));
  };
  track(world,'observe');
  const mutations=new MutationObserver(changes=>{
   for(const change of changes){
    change.removedNodes.forEach(el=>track(el,'unobserve'));
    change.addedNodes.forEach(el=>track(el,'observe'));
   }
  });
  mutations.observe(world,{subtree:true,childList:true});
  return ()=>{mutations.disconnect();observer.disconnect()};
 },[stage,bounds,panels,playing]);
}

export function FlowLayer({camera,bounds,stage,panels,...props}){
 useVisibleControls(stage,bounds,panels,props.playing);
 const detail=camera.scale>=.14;
 return <Layer {...props} {...wireWindow(camera,bounds)} detail={detail}
  factor={detail?2**(Math.ceil(-Math.log2(camera.scale)*4)/4):4}/>;
}

const Layer=memo(function Layer({graph,view,heights,edges,selected,focused,chosen,playing,lastEdge,
 left,top,right,bottom,detail,factor,handlers,pan}){
 const rects=useMemo(()=>groupRects(graph,view),[graph,view,heights]);
 const paths=useMemo(()=>{
  const boxes=view.nodes.map(n=>({id:n.id,...artboardBox(graph,n)}));
  const pairs=projectPaths(edges,view,selected,focused);
  return curveGraph(pairs.map(p=>pathGeometry(graph,p,chosen??lastEdge,view.representatives,boxes))).map(p=>p.automatic?{...p,...p.automatic}:p);
 },[edges,graph,view,heights,selected,focused,chosen,lastEdge]);
 const window={left,top,right,bottom};
 const ids=index(graph).nodes;
 const occupied=new Set(),labels=[],hits=[];
 const dense=paths.length>100;
 const markers=['#a2b6cf','#89bcff','#79e1b1'];
 return <>
 {rects.filter(b=>intersects(b,window)).map(({group,left,top,right,bottom})=>
  <div key={group.key} className="ul-state-envelope" style={{left,top,width:right-left,height:bottom-top}}>
   <b>{getScreen(graph,group.primary).name} · {group.members.length} states</b>
  </div>)}
 <svg className="ul-links ul-flow-paths" width="1" height="1" aria-label="Flow connections">
 <defs>{markers.map((color,i)=><marker key={i} id={'ul-arrow-'+i} viewBox="0 0 12 12" refX="10" refY="6" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
   <path d="M2 1L10 6L2 11" fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" stroke={color}/>
 </marker>)}</defs>
 {paths.map(e=>{
  if(!intersects(e.bounds,window))return null;
  const {actions,reverse}=e.pair;
  const active=chosen===e.id,visited=playing&&actions.some(a=>a.id===lastEdge);
  const related=e.from===selected||e.to===selected;
  const outgoing=actions.some(a=>a.from===selected);
  const muted=!(active||visited)&&(chosen||dense&&!outgoing);
  const tone=visited?2:active||related?1:0,marker='url(#ul-arrow-'+tone+')';
  const stroke=markers[tone],w=(muted?1:tone?2.5:2)*factor;
  const line=<path key={e.id} data-edge-id={e.id} data-edge-kind={e.kind}
   data-routing={e.routing??'freeform'} data-actions={actions.length}
   d={e.path} fill="none" stroke={stroke} strokeWidth={w} opacity={muted?.24:tone?1:.72}
   markerStart={e.flip?marker:reverse?(visited?'url(#ul-arrow-0)':marker):undefined}
   markerEnd={!e.flip?marker:reverse?(visited?'url(#ul-arrow-0)':marker):undefined}/>;
  if(!detail)return line;
  const back=actions.filter(a=>(view.representatives.get(a.from)??a.from)!==e.from);
  const inspect=ev=>{if(!pan||ev.type==='keydown'){ev.stopPropagation();handlers.current.inspect(e.id,actions.length<2?null:{
    ids:actions.map(a=>a.id),exact:false,reverse:new Set(back.map(a=>a.id))
   })}};
  if(!playing)hits.push(<path key={e.id} className="ul-wire-hit" d={e.path} fill="none"
    stroke="transparent" strokeWidth={16*factor} onPointerDown={inspect}/>);
  const {x,y}=e.handle,cell=Math.round(x/(140*factor))+','+Math.round(y/(52*factor));
  if(x<left||x>right||y<top||y>bottom||(!active&&!visited&&(muted||occupied.has(cell))))return line;
  occupied.add(cell);
  const direction=e.flip||e.vertical&&e.sourceBox.y>e.targetBox.y;
  const arrow=e.vertical?(direction?'↑':'↓'):(direction?'←':'→');
  const text=reverse?'↔ ':arrow+' ';
  const secondary=actions.find(a=>a.id!==e.id);
  const other=secondary&&getScreen(graph,ids.get(secondary.from)).actions.find(a=>a.id===secondary.action)?.name;
  const opposite={'→':'←','←':'→','↑':'↓','↓':'↑'}[arrow];
  const label=visited?arrow+' '+e.label:actions.length>2||other===e.label?
    arrow+' '+(actions.length-back.length)+(back.length?'   '+opposite+' '+back.length:' actions'):
    text+e.label+(other?' / '+other:'');
  // Leave the line and both arrowheads visible even in a narrow gap.
  const labelWidth=Math.min(158,Math.max(62,label.length*7+18));
  const offset=e.vertical?0:-19;
  labels.push(<g key={e.id} transform={'translate('+x+' '+y+') scale('+factor+') translate(0 '+offset+')'} className="ul-action-label"
    role={playing?undefined:'button'} tabIndex={playing?undefined:-1} aria-label={'Inspect '+label}
    onPointerDown={playing?undefined:inspect} onKeyDown={playing?undefined:ev=>{if(['Enter',' '].includes(ev.key)){ev.preventDefault();inspect(ev)}}}>
    <title>{label}</title>
    <rect x={-labelWidth/2} y="-13" width={labelWidth} height="26" rx="7" fill="#233244" stroke={stroke}/>
    <text textAnchor="middle" y="4" fontSize="12" fill="#eef5ff">{label.length>19?label.slice(0,18)+'…':label}</text>
    {!playing&&active&&!e.projected&&<g className="ul-bend" transform={e.vertical?"translate(0 -23)":"translate(0 19)"} onPointerDown={ev=>handlers.current.bend(ev,e)}>
      <title>Drag to reroute</title><circle cx="0" cy="0" r="10" stroke="#142335" strokeWidth="2" fill={stroke}/>
    </g>}
   </g>);
  return line;
 })}
 {hits}
 {labels}
 </svg></>
});
