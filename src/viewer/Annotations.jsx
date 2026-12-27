import React, {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {normalizeAnnotationTarget} from '../annotation-model.mjs';
import annotationCss from './annotations.css';

if (typeof document !== 'undefined' && !document.getElementById('uiloom-annotations')) {
  const style=document.createElement('style');
  style.id='uiloom-annotations';
  style.textContent=annotationCss;
  document.head.appendChild(style);
}

// Verify the exact preview window, opaque sandbox origin, and request token.
// Never read the iframe DOM from the parent or relax its sandbox.
function inspectPreview(frame,point,signal){
  if(!frame?.contentWindow)return Promise.resolve(null);
  return new Promise(resolve=>{
    const target=frame.contentWindow,id=crypto.randomUUID();
    let timer;
    const finish=value=>{clearTimeout(timer);window.removeEventListener('message',receive);signal.removeEventListener('abort',cancel);resolve(value)};
    const cancel=()=>finish(null);
    const receive=e=>{if(e.source!==target||e.origin!=='null'||e.data?.type!=='uiloom:element-inspected'||e.data.requestId!==id)return;finish(normalizeAnnotationTarget(e.data.target))};
    if(signal.aborted){resolve(null);return}
    window.addEventListener('message',receive);
    signal.addEventListener('abort',cancel,{once:true});
    timer=setTimeout(()=>finish(null),750);
    // Opaque iframe origins require "*"; the bridge verifies its parent origin.
    target.postMessage({type:'uiloom:inspect-element',requestId:id,...point},'*');
  });
}
export function AnnotationLayer({notes,position,scale,active,panning,busy,highlight,label,onAdd,onEdit}) {
  const pending=useRef(null),[inspecting,setInspecting]=useState(false);
  useEffect(()=>()=>pending.current?.abort(),[]);
  useEffect(()=>{if(!active){pending.current?.abort();setInspecting(false)}},[active]);
  if (!notes.length && !active && !highlight) return null;
  const stop=e=>{if(e.button===0&&!panning)e.stopPropagation()};
  async function add(event) {
    if(panning)return;
    event.stopPropagation();
    const r=event.currentTarget.getBoundingClientRect();
    if(!r.width||!r.height)return;
    const coord=(v,start,size)=>Math.round(Math.max(0,Math.min(1,(v-start)/size))*10000)/10000;
    // Keyboard activation has no pointer coordinates; place at the center.
    const point=event.detail===0?{x:.5,y:.5}:{x:coord(event.clientX,r.left,r.width),y:coord(event.clientY,r.top,r.height)};
    const frame=event.currentTarget.closest('[data-node-id]')?.querySelector('.ul-node-viewport iframe:not(.ul-measure-frame)');
    pending.current?.abort();
    const controller=new AbortController();pending.current=controller;
    setInspecting(true);
    const element=await inspectPreview(frame,point,controller.signal);
    if(controller.signal.aborted)return;
    setInspecting(false);onAdd({...point,...(element&&{element})});
  }
  const targetRect=highlight?.element?.rect;
  return <div className="ul-annotation-layer" style={{...position,'--annotation-scale':1/Math.max(.025,scale)}}>
    {highlight&&(targetRect?<div className="ul-annotation-highlight" aria-hidden="true" style={{left:targetRect.x*100+'%',top:targetRect.y*100+'%',width:targetRect.width*100+'%',height:targetRect.height*100+'%'}}/>:<div className="ul-annotation-point" aria-hidden="true" style={{left:highlight.x*100+'%',top:highlight.y*100+'%'}}/>)}
    {active&&!panning&&<button className="ul-note-target" type="button" aria-label={'Inspect UI element in '+label} aria-busy={inspecting} onPointerDown={stop} onContextMenu={e=>e.stopPropagation()} onClick={add}/>}
    {!panning&&notes.map((note,i)=><button type="button" key={note.id} className="ul-annotation-pin" disabled={busy} style={{left:note.x*100+'%',top:note.y*100+'%'}} title={note.text} aria-label={'Design note '+(i+1)+': '+note.text.slice(0,120)} onPointerDown={stop} onContextMenu={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();onEdit(note)}}>{i+1}</button>)}
  </div>;
}

function AnnotationForm({note,label,onSave,onDelete}) {
  const [text,setText]=useState(note.text??''),[confirm,setConfirm]=useState(false);
  return <form className="ul-annotation-form" onSubmit={e=>{e.preventDefault();if(!confirm&&text.trim())onSave(text.trim())}}>
    <div className="ul-annotation-target-summary"><div>{note.element&&<code>{'<'+note.element.tag+'>'}</code>}<strong>{note.element?.text||note.element?.component||note.element?.tag||'Artboard point'}</strong></div><small>{label}</small></div>
    <label>Design note<textarea aria-label="Design note" autoFocus rows={3} maxLength={2000} value={text} onChange={e=>setText(e.target.value)} placeholder="What should change here?"/></label>
    {confirm?<><p role="alert">Remove this design note? You can undo the removal.</p><div className="ul-annotation-actions"><button type="button" onClick={()=>setConfirm(false)}>Cancel</button><button className="ul-danger" type="button" onClick={onDelete}>Remove note</button></div></>:<div className="ul-annotation-actions">{note.id&&<button className="ul-note-delete" type="button" onClick={()=>setConfirm(true)}>Delete</button>}<button className="ul-primary" type="submit" disabled={!text.trim()}>Save note</button></div>}
  </form>
}


/** A nonmodal inspector follows the rendered artboard through camera changes. */
export function AnnotationPopover({annotation,camera,viewport,layoutKey,stageRef,onSave,onDelete,onClose}) {
  const element=useRef(null),[placement,setPlacement]=useState(null);
  const note=annotation.note;
  useLayoutEffect(()=>{
    const root=stageRef.current,el=element.current;
    const art=root?.querySelector('[data-node-id="'+CSS.escape(note.node)+'"] .ul-node-viewport');
    if(!root||!el||!art)return;
    let raf=0;
    const place=()=>{
      const r=root.getBoundingClientRect(),a=art.getBoundingClientRect(),header=root.querySelector('.ul-top')?.getBoundingClientRect();
      const leftSheet=root.querySelector('.ul-sheet.ul-left')?.getBoundingClientRect(),rightSheet=root.querySelector('.ul-sheet.ul-right')?.getBoundingClientRect();
      const pad=12,gap=10;
      let left=Math.max(r.left+pad,(leftSheet?.right??r.left)+gap),right=Math.min(r.right-pad,(rightSheet?.left??r.right)-gap);
      // On small split-pane layouts use the full viewport instead of letting the
      // note become unreadably narrow or clipping it offscreen.
      if(right-left<290){left=r.left+pad;right=r.right-pad}
      const top=Math.max(r.top+pad,(header?.bottom??r.top)+gap),bottom=r.bottom-(root.querySelector('.ul-docks')?64:pad);
      const width=Math.min(300,right-left),maxHeight=Math.max(96,bottom-top),height=Math.min(el.scrollHeight+2,maxHeight);
      const p=note.element?.rect??{x:note.x,y:note.y,width:0,height:0};
      const x=a.left+p.x*a.width,y=a.top+p.y*a.height,edge=x+p.width*a.width,base=y+p.height*a.height;
      const clamp=(v,min,max)=>Math.max(min,Math.min(v,Math.max(min,max)));
      let px,py;
      if(edge+gap+width<=right){px=edge+gap;py=y}
      else if(x-gap-width>=left){px=x-gap-width;py=y}
      else if(base+gap+height<=bottom){px=x;py=base+gap}
      else if(y-gap-height>=top){px=x;py=y-gap-height}
      else {px=right-edge>=x-left?edge+gap:x-gap-width;py=y}
      const next={left:clamp(px,left,right-width),top:clamp(py,top,bottom-height),width,maxHeight};
      setPlacement(old=>old&&Object.keys(next).every(key=>Math.abs(old[key]-next[key])<.5)?old:next);
    };
    place();
    const observer=new ResizeObserver(()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(place)});
    [el,art,root,root.querySelector('.ul-top'),root.querySelector('.ul-sheet.ul-left'),root.querySelector('.ul-sheet.ul-right')].filter(Boolean).forEach(e=>observer.observe(e));
    return()=>{observer.disconnect();cancelAnimationFrame(raf)};
  },[annotation,camera,viewport,layoutKey,stageRef]);
  useEffect(()=>{
    const escape=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose()}};
    window.addEventListener('keydown',escape,true);return()=>window.removeEventListener('keydown',escape,true);
  },[onClose]);
  return <aside ref={element} role="dialog" aria-modal="false" aria-label={note.id?'Edit design note':'Add design note'} className="ul-annotation-popover" style={placement??{visibility:'hidden',left:0,top:0,width:300,maxHeight:420}} onPointerDown={e=>e.stopPropagation()} onContextMenu={e=>e.stopPropagation()}>
    <div className="ul-annotation-popover-head"><h2>{note.id?'Edit design note':'Add design note'}</h2><button type="button" aria-label="Close design note" onClick={onClose}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
    <AnnotationForm key={note.id??annotation.key} note={note} label={annotation.label} onSave={onSave} onDelete={onDelete}/>
  </aside>;
}
