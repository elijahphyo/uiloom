import React,{useEffect,useState} from 'react';
import {PRESET_MIME,catalogDefinitions,worldPoint,resolveCatalogDrop} from './catalogDrag.mjs';
import catalogCss from './catalog-drag.css';
if(typeof document!=='undefined'&&!document.getElementById('uiloom-catalog-drag')){const style=document.createElement('style');style.id='uiloom-catalog-drag';style.textContent=catalogCss;document.head.appendChild(style);}
let activePreset=null;
const dragEvent='uiloom:catalog-drag';
const rowId=r=>r.screen+'::'+r.variant;
const payload=r=>({screen:r.screen,variant:r.variant});
function announce(value){
 activePreset=value;
 window.dispatchEvent(new CustomEvent(dragEvent,{detail:value}));
}
function beginDrag(event,row,color){
 const transfer=event.dataTransfer;
 if(!transfer)return;
 transfer.effectAllowed='copy';
 const value=payload(row);
 transfer.setData(PRESET_MIME,JSON.stringify(value));
 announce(value);
 const ghost=document.createElement('div');
 ghost.className='ul-catalog-drag-ghost';
 const dot=document.createElement('i');dot.style.background=color;
 const name=document.createElement('span');name.textContent=row.label;
 ghost.append(dot,name);document.body.appendChild(ghost);
 try{transfer.setDragImage(ghost,17,22)}catch{}
 setTimeout(()=>ghost.remove(),0);
}
export function NodeCatalog({manifest,kinds,Icon,device}){
 const [query,setQuery]=useState(''),[active,setActive]=useState(null),[dragging,setDragging]=useState(null);
 useEffect(()=>{function changed(e){setDragging(e.detail?rowId(e.detail):null)}window.addEventListener(dragEvent,changed);return()=>window.removeEventListener(dragEvent,changed)},[]);
 const rows=catalogDefinitions(manifest),groups=[['Screens',rows.filter(r=>r.isScreen)],['States',rows.filter(r=>!r.isScreen)]];
 return <div className="ul-library ul-catalog">
  <input aria-label="Search registered screens and states" placeholder="Search screens and states" value={query} onChange={e=>setQuery(e.target.value)}/>
  {groups.map(([heading,presets])=>{
   const visible=presets.filter(v=>[v.label,v.screenName,v.kind,v.status].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
   return visible.length>0&&<section className="ul-catalog-group" key={heading}>
    <h3>{heading}</h3><div className="ul-presets">{visible.map(row=>{
     const id=rowId(row),screen=manifest.screens.find(s=>s.id===row.screen),surface=screen.surface??(manifest.platform==='website'?'web':'app'),supported=row.devices.includes(device);
     const description=(row.isScreen?(surface==='web'?'Web page':'App screen'):row.screenName)+(row.implemented?'':' · Unhandled');
     return <button key={id} draggable aria-pressed={active===id} className={dragging===id?'ul-catalog-source-dragging':''}
      aria-label={row.label+", "+description+", "+(row.implemented?'Implemented':'Requires agent implementation')+(supported?".":". Not supported on the current viewport.")+" Drag to canvas."}
      onClick={()=>setActive(id)} onDragStart={e=>{setActive(id);beginDrag(e,row,kinds[row.kind]?.[1]??kinds.default[1])}} onDragEnd={()=>announce(null)}>
      {row.isScreen?<Icon name={surface==='web'?'webPage':'screen'}/>:<i style={{background:kinds[row.kind]?.[1]??kinds.default[1]}}/>}
      <span><b>{row.label}</b><small>{description}</small></span>
     </button>})}</div>
   </section>
  })}
  {rows.length===0?<p className="ul-muted">No registered screens yet. Ask your coding agent to add source-backed definitions.</p>:<p className="ul-muted">Drag registered screens or states onto this board.</p>}
 </div>;
}
const blockedSelector='.ul-sheet,.ul-top,.ul-dock,.ul-modal,.ul-view-tabs,.ul-edge-toggle,.ul-canvas-menu,.ul-menu';
export function useCatalogDrop({mode,playing,manifest,cameraRef,onPlace,device}){
 const [dropHint,setDropHint]=useState(null);
 useEffect(()=>{function changed(e){if(!e.detail)setDropHint(null)}function end(){if(activePreset)announce(null)}window.addEventListener(dragEvent,changed);window.addEventListener('dragend',end);return()=>{window.removeEventListener(dragEvent,changed);window.removeEventListener('dragend',end)}},[]);
 function resolve(event,preset){
  const element=event.target instanceof Element?event.target:null;
  const point=worldPoint(event.clientX,event.clientY,event.currentTarget.getBoundingClientRect(),cameraRef.current);
  return resolveCatalogDrop({manifest,preset,mode,playing,blocked:!!element?.closest(blockedSelector),targetId:element?.closest('[data-node-id]')?.dataset.nodeId,device,point});
 }
 const isCatalog=event=>activePreset&&Array.from(event.dataTransfer?.types??[]).includes(PRESET_MIME);
 function onDragOver(event){
  if(!isCatalog(event))return;
  const result=resolve(event,activePreset);
  if(result.valid){event.preventDefault();event.dataTransfer.dropEffect='copy'}else event.dataTransfer.dropEffect='none';
  setDropHint(previous=>previous?.message===result.message&&previous?.targetId===result.targetId&&previous?.valid===result.valid?previous:result);
 }
 function onDragLeave(event){if(!event.relatedTarget||!event.currentTarget.contains(event.relatedTarget))setDropHint(null)}
 function onDrop(event){
  if(!isCatalog(event))return;
  event.preventDefault();
  let value;try{value=JSON.parse(event.dataTransfer.getData(PRESET_MIME))}catch{}
  const result=value?.screen===activePreset.screen&&value?.variant===activePreset.variant?resolve(event,activePreset):null;
  announce(null);setDropHint(null);
  if(result?.valid)onPlace(result.placement);
 }
 return {onDragOver,onDragLeave,onDrop,dropHint,dropTargetId:dropHint?.valid?dropHint.targetId:null};
}
export function CatalogDragHint({hint}){
 return hint?<div className={'ul-catalog-drop-hint '+(hint.valid?'is-valid':'is-invalid')} role="status"><i/>{hint.message}</div>:null;
}
