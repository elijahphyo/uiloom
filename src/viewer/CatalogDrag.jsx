import React,{useEffect,useState} from 'react';
import {PRESET_MIME,worldPoint,resolveCatalogDrop} from './catalogDrag.mjs';
import catalogCss from './catalog-drag.css';
if(typeof document!=='undefined'&&!document.getElementById('uiloom-catalog-drag')){const style=document.createElement('style');style.id='uiloom-catalog-drag';style.textContent=catalogCss;document.head.appendChild(style);}
let activePreset=null;
const dragEvent='uiloom:catalog-drag';
const payload=r=>({screen:r.screen,variant:r.variant});
function announce(value){
 activePreset=value;
 window.dispatchEvent(new CustomEvent(dragEvent,{detail:value}));
}
export function beginRegisteredDrag(event,row,color){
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
export function endRegisteredDrag(){announce(null)}
const blockedSelector='.ul-sheet,.ul-top,.ul-docks,.ul-dock,.ul-modal,.ul-view-tabs,.ul-edge-toggle,.ul-canvas-menu,.ul-menu';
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
