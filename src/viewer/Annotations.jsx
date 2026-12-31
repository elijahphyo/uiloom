import React, {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {moveMenuFocus} from './WorkspaceControls.jsx';
import {normalizeAnnotationTarget} from '../annotation-model.mjs';
import {inspectPreview,contextMatches,sameNote} from './feedbackTargets.mjs';
import {DraftCopy,Handoff} from './Feedback.jsx';
import {ProjectConflict} from './ProjectSync.jsx';
import {noteLabel,threadEvent} from '../review-model.mjs';
import annotationCss from './annotations.css';

if (typeof document !== 'undefined' && !document.getElementById('uiloom-annotations')) {
  const style=document.createElement('style');
  style.id='uiloom-annotations';
  style.textContent=annotationCss;
  document.head.appendChild(style);
}



const frameOf=root=>root?.closest('[data-node-id]')?.querySelector('.ul-node-viewport iframe:not(.ul-measure-frame)');
function followAnchor(note,rect){
  const old=note.element?.rect;
  const fraction=(coord,size)=>old?Math.max(0,Math.min(1,(note[coord]-old[coord])/old[size])):.5;
  return {x:rect.x+rect.width*fraction('x','width'),y:rect.y+rect.height*fraction('y','height')};
}
function NearbyNotes({group,trigger,onPick,onClose}){
  const list=useRef(null);
  useLayoutEffect(()=>{
    const el=list.current;
    function place(){
      const r=trigger.getBoundingClientRect();
      const top=(document.querySelector('.ul-top')?.getBoundingClientRect().bottom??0)+12;
      const bottom=(document.querySelector('.ul-docks')?.getBoundingClientRect().top??innerHeight)-12;
      const below=bottom-r.bottom,above=r.top-top;
      const up=above>below;
      el.style.maxHeight=Math.max(96,Math.max(above,below)-8)+'px';
      el.style.top=Math.max(top,up?r.top-el.offsetHeight-8:r.bottom+8)+'px';
      el.style.left=Math.max(12,Math.min(innerWidth-el.offsetWidth-12,r.left+r.width/2-el.offsetWidth/2))+'px';
    }
    place();
    el.querySelector('button')?.focus({preventScroll:true});
    const outside=e=>{if(!el.contains(e.target)&&e.target!==trigger)onClose()};
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('focusin',outside,true);
    window.addEventListener('resize',place);
    return ()=>{
      document.removeEventListener('pointerdown',outside,true);
      document.removeEventListener('focusin',outside,true);
      window.removeEventListener('resize',place);
    };
  },[trigger]);
  return createPortal(<div ref={list} role="menu" aria-label="Nearby notes" className="ul-nearby-notes"
    onPointerDown={e=>e.stopPropagation()} onWheel={e=>e.stopPropagation()} onKeyDown={e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose();trigger.focus()}
      else moveMenuFocus(e);
    }}>
    {group.map(({n,i,uncertain})=><button type="button" key={n.id} role="menuitem" onClick={()=>onPick(n)}>
      <strong>{i+1} · {uncertain?'Check target':noteLabel(n)}</strong><span>{n.text}</span>
    </button>)}
  </div>,document.querySelector('.ul-workspace'));
}
export function AnnotationLayer({notes,position,scale,active,panning,busy,highlight,label,onAdd,onEdit,onLocate,context}){
  const root=useRef(null),pending=useRef(null),hover=useRef(null),[inspecting,setInspecting]=useState(false);
  const [inspectionFailed,setInspectionFailed]=useState(false);
  const [over,setOver]=useState(null),[located,setLocated]=useState({}),[expanded,setExpanded]=useState(null);
  const targets=JSON.stringify(notes.filter(n=>n.element).map(n=>[n.id,n.element]));
  useEffect(()=>{
    const entries=JSON.parse(targets);
    if(!entries.length)return;
    const controller=new AbortController(),frame=frameOf(root.current);
    let timer,running=false,attempt=0;
    const poll=async()=>{
      if(running||controller.signal.aborted)return;
      clearTimeout(timer);running=true;
      const next={};
      for(let i=0;i<entries.length;i+=64){
        const batch=entries.slice(i,i+64);
        const data=await inspectPreview(frameOf(root.current),{type:'uiloom:locate-elements',targets:batch.map(e=>e[1])},'uiloom:elements-located',controller.signal);
        if(controller.signal.aborted)return;
        batch.forEach(([id,target],j)=>{
          const hit=normalizeAnnotationTarget(data?.targets?.[j]);
          next[id]=hit?.selector===target.selector&&hit.rect?hit.rect:null;
        });
      }
      setLocated(prev=>JSON.stringify(prev)===JSON.stringify(next)?prev:next);
      running=false;timer=setTimeout(poll,attempt++<3&&Object.values(next).some(v=>!v)?120:1200);
    };
    setLocated({});poll();frame?.addEventListener('load',poll);
    return()=>{controller.abort();clearTimeout(timer);frame?.removeEventListener('load',poll)};
  },[targets,context.theme]);
  useEffect(()=>{
    setInspecting(false);setInspectionFailed(false);setOver(null);
    return ()=>{pending.current?.abort();hover.current?.abort()};
  },[active,context.screen,context.state,context.device,context.theme,context.source]);
  useEffect(()=>{
    if(!inspectionFailed)return;
    const timer=setTimeout(()=>setInspectionFailed(false),4000);
    return ()=>clearTimeout(timer);
  },[inspectionFailed]);
  const match=n=>{
    const changed=!contextMatches(n.context,context);
    const rect=located[n.id],uncertain=!!changed||!!n.element&&!rect;
    return {rect:uncertain?null:rect,uncertain,...(rect&&!uncertain?followAnchor(n,rect):{x:n.x,y:n.y})};
  };
  const selected=highlight?.id?match(highlight):null;
  const selection=JSON.stringify(selected);
  useEffect(()=>{if(selected)onLocate(highlight.id,selected)},[selection,highlight?.id,highlight?.element?.selector,highlight?.text]);
  useEffect(()=>{setExpanded(null)},[scale,active,context.theme,targets]);
  if(!notes.length&&!active&&!highlight)return null;
  const stop=e=>{if(e.button===0&&!panning)e.stopPropagation()};
  async function inspect(event,preview=false){
    if(panning)return;
    event.stopPropagation();
    const r=event.currentTarget.getBoundingClientRect();
    if(!r.width||!r.height)return;
    const coord=(v,start,size)=>Math.round(Math.max(0,Math.min(1,(v-start)/size))*10000)/10000;
    const point=!preview&&event.detail===0?{x:.5,y:.5}:{x:coord(event.clientX,r.left,r.width),y:coord(event.clientY,r.top,r.height)};
    const ref=preview?hover:pending;
    ref.current?.abort();
    const controller=new AbortController();ref.current=controller;
    if(!preview){setInspecting(true);setInspectionFailed(false);hover.current?.abort();setOver(null)}
    const frame=frameOf(root.current);
    const request=target=>inspectPreview(target,{type:'uiloom:inspect-element',...point},'uiloom:element-inspected',controller.signal);
    let result=await request(frame);
    // A live reload can discard a pending message. Retry a click once against
    // the current frame. Only a confirmed empty hit should create a free point.
    if(!preview&&frame&&!result&&!controller.signal.aborted)result=await request(frameOf(root.current));
    if(controller.signal.aborted)return;
    const choices=Array.isArray(result?.choices)?result.choices.slice(0,3).map(normalizeAnnotationTarget).filter(e=>e?.rect):[];
    if(preview){setOver(choices[0]?.rect);return}
    setInspecting(false);
    if(frame&&(!Array.isArray(result?.choices)||result.choices.length&&!choices.length)){
      setInspectionFailed(true);return;
    }
    onAdd({...point,element:choices[0]},choices);
  }
  const targetRect=over??(selected?selected.rect:highlight?.element?.rect);
  const groups=[];
  for(const [i,n] of notes.entries()){
    const pin={n,i,...match(n)};
    const group=groups.find(([p])=>Math.hypot((p.x-pin.x)*position.width,(p.y-pin.y)*position.height)*scale<25);
    if(group)group.push(pin);else groups.push([pin]);
  }
  return <div ref={root} className="ul-annotation-layer" style={{...position,'--annotation-scale':1/Math.max(.025,scale)}}>
    {inspectionFailed&&createPortal(<div className="ul-toast" role="status">Couldn’t inspect the preview. Select the target again.</div>,document.querySelector('.ul-workspace'))}
    {targetRect?<div className="ul-annotation-highlight" aria-hidden="true" style={{left:targetRect.x*100+'%',top:targetRect.y*100+'%',width:targetRect.width*100+'%',height:targetRect.height*100+'%'}}/>:highlight&&<div className="ul-annotation-point" aria-hidden="true" style={{left:highlight.x*100+'%',top:highlight.y*100+'%'}}/>}
    {active&&!panning&&<button className="ul-note-target" type="button" aria-label={'Inspect UI element in '+label} aria-busy={inspecting} onPointerDown={stop} onPointerMove={e=>inspect(e,true)} onPointerLeave={()=>{hover.current?.abort();setOver(null)}} onContextMenu={e=>e.stopPropagation()} onClick={e=>inspect(e)}/>}
    {!panning&&groups.flatMap(group=>{
      const first=group[0],cluster=group.length>1;
      if(cluster){
        const open=expanded?.id===first.n.id;
        return <React.Fragment key={first.n.id}>
          <button type="button" className="ul-annotation-pin" disabled={busy} style={{left:first.x*100+'%',top:first.y*100+'%'}}
            aria-haspopup="menu" aria-expanded={open} aria-label={group.length+' nearby notes'} onPointerDown={stop}
            onClick={e=>{e.stopPropagation();setExpanded(open?null:{id:first.n.id,trigger:e.currentTarget})}}>+{group.length}</button>
          {open&&<NearbyNotes group={group} trigger={expanded.trigger} onClose={()=>setExpanded(null)}
            onPick={n=>{setExpanded(null);onEdit(n,match(n))}}/>}
        </React.Fragment>;
      }
      return group.map(({n,i,x,y,uncertain,rect})=>{
        // Keep the stored anchor fixed. Move only the marker off short labels.
        const lift=group.length===1&&rect&&scale>.25&&rect.height*position.height*scale<=64&&rect.y*position.height*scale>=32
          ? Math.max(0,(y-rect.y)*position.height*scale)+18 : 0;
        const name=(uncertain?'Check target · ':'')+'Design note '+(i+1)+': '+n.text.slice(0,120);
        return <button type="button" key={n.id} className={'ul-annotation-pin'+(n.status==='resolved'?' ul-annotation-resolved':'')} disabled={busy} style={{left:x*100+'%',top:y*100+'%',marginTop:-lift/scale,'--leader':Math.max(0,lift-12)+'px'}} title={name} aria-label={name} onPointerDown={stop} onContextMenu={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();setExpanded(null);onEdit(n,match(n))}}>{lift>0&&<span aria-hidden="true" className="ul-pin-leader"/>}{uncertain?'!':i+1}</button>;
      });
    })}
  </div>;
}

function nameOf(element){
  if(!element)return 'Artboard point';
  const label=element.text||element.component||element.selector?.match(/data-ui="([^"]+)"/)?.[1]?.replaceAll('-',' ');
  const type=({h1:'Heading',h2:'Heading',h3:'Heading',strong:'Emphasis',a:'Link',img:'Image',div:'Group',p:'Paragraph'})[element.tag]??element.tag;
  return label?label+' · '+type:type;
}
export function useNoteDrafts(project){
  const key='uiloom:feedback:drafts:'+project;
  const [drafts,setDrafts]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(key))??[]}catch{return []}});
  function update(item,remove=false){
    setDrafts(prev=>{
      const next=prev.filter(d=>d.key!==item.key);
      if(!remove)next.unshift(item);
      try{sessionStorage.setItem(key,JSON.stringify(next))}catch{}
      return next;
    });
  }
  return {drafts,update};
}
function AnnotationForm({annotation,onSave,onDelete,onStatus,warning,tag,proposals,proposalTitle,board,onReattach,onTarget,onProposal,drafts,update,conflict,handoffItem}){
  const {note,label,choices=[],location}=annotation;
  const key=annotation.draftKey;
  const saved=drafts.find(d=>d.key===key);
  // A reply never edits the note it answers. Keep the two draft paths independent.
  const original=saved?.base??saved?.note;
  const conflicting=!!original?.id&&!sameNote(original,annotation.base);
  const changes=conflicting?[
    original.text!==note.text&&'wording',original.scope!==note.scope&&'scope',
    (original.node!==note.node||!sameNote(original.context,note.context)||!sameNote(original.element,note.element)||original.x!==note.x||original.y!==note.y)&&'target',
    original.status!==note.status&&'status',!sameNote(original.thread,note.thread)&&'thread',
    !sameNote(original.links,note.links)&&'linked proposals'
  ].filter(Boolean):[];
  const editDraft=saved&&!saved.reply&&!conflicting?saved:null;
  const [text,setText]=useState(editDraft?.text??note.text??''),[reply,setReply]=useState(saved?.reply??''),[confirm,setConfirm]=useState(false);
  const [scope,setScope]=useState(editDraft?.scope??note.scope??'preview'),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [discarding,setDiscarding]=useState(false);
  const [editing,setEditing]=useState(!note.id||annotation.moving||!!editDraft);
  const thread=useRef(null);
  const query=annotation.match?.trim().toLowerCase();
  const match=query&&note.thread?.findLast(event=>event.text.toLowerCase().includes(query));
  function revealEvent(id){
    const target=Array.from(thread.current?.querySelectorAll('[data-event]')??[]).find(el=>el.dataset.event===id);
    target?.scrollIntoView({block:'center'});
  }
  const readOnly=!!warning||busy,dirty=text.trim()!==note.text||scope!==(note.scope??'preview')||annotation.moving;
  const open=note.status!=='resolved',uncertain=!!note.id&&!annotation.moving&&(!location||location.uncertain);
  function draft(changes){
    const value={key,board,note,base:annotation.base,label,text,reply,scope,choices,moving:annotation.moving,...changes};
    update(value,!value.reply&&!value.moving&&value.text===(note.text??'')&&value.scope===(note.scope??'preview'));
  }
  function cancelEdit(){
    setDiscarding(false);setEditing(false);setText(note.text);setScope(note.scope??'preview');update({key},true);
  }
  async function act(fn){setBusy(true);setError('');try{await fn()}catch(e){setError(e.message)}finally{setBusy(false)}}
  async function save(event,links){
    const next={...note,text:text.trim(),scope,status:'open',...(links&&{links})};
    const thread=[...(note.thread??[])];
    if(note.id&&next.text!==note.text)thread.push(threadEvent('edit',note.text));
    if(annotation.moving)thread.push(threadEvent('reattach','Target updated'));
    if(event)thread.push(event);
    if(thread.length)next.thread=thread;
    await onSave(next);
    update({key},true);setReply('');setEditing(false);
  }
  const changeTarget=element=>{
    const next={...note,element};
    const newScope=scope==='component'&&!element?.component?'preview':scope;
    setScope(newScope);onTarget(next);draft({note:next,scope:newScope});
  };
  const available=proposals.filter(p=>!note.links?.some(l=>l.screen===p.screen&&l.state===p.state));
  useLayoutEffect(()=>{
    if(!match||!annotation.placed||conflict)return;
    const frame=requestAnimationFrame(()=>revealEvent(match.id));
    return ()=>cancelAnimationFrame(frame);
  },[match?.id,annotation.placed,conflict]);
  return <form ref={thread} className="ul-annotation-form" onSubmit={e=>{e.preventDefault();if(!readOnly&&!confirm&&!discarding&&text.trim()&&!reply.trim()&&dirty)act(()=>save())}}>
    <div className="ul-annotation-target-summary">
      <strong>{nameOf(note.element)}</strong><small title={label}>{label}</small>
      {note.context&&<small>{note.context.theme} · {note.context.width} × {note.context.height}</small>}
      {note.element&&<details><summary>Target details</summary><code>{note.element.selector}</code>
        {note.context?.source&&<small>{note.context.source}</small>}</details>}
    </div>
    {(!note.id||annotation.moving)&&!!choices.length&&<label>Target<select aria-label="Note target" value={note.element?.selector??''} onChange={e=>changeTarget(choices.find(t=>t.selector===e.target.value))}>
      {choices.map(t=><option key={t.selector} value={t.selector}>{nameOf(t)}</option>)}<option value="">Free point</option>
    </select></label>}
    {uncertain&&<small role="alert">Check target. The original element or preview could not be confirmed. Reattach before applying.</small>}
    {note.id&&<div className="ul-note-state"><small role="status">{open?'Open':'Resolved'}</small>{open&&<small>{noteLabel(note)}</small>}{open&&!annotation.moving&&<button type="button" disabled={readOnly||dirty||!!reply||conflicting} onClick={()=>onReattach(note)}>Reattach</button>}</div>}
    {conflict?<ProjectConflict inline draft={conflict}/>:warning&&<p role="alert">{warning}</p>}
    {conflicting&&<div className="ul-draft-compare" role="alert">
      This note changed while you were writing. {saved.reply?'Check the latest thread before posting your reply.':'Compare your draft before saving.'}
      {!!changes.length&&<small>Changed · {changes.join(', ')}</small>}
      {original.text!==note.text&&<p>Previous note · {original.text}</p>}
      {original.scope!==note.scope&&<small>Previous scope · {original.scope}</small>}
      <DraftCopy key={saved.reply||saved.text} text={saved.reply||saved.text}/>
      {saved.reply&&<button type="button" disabled={readOnly} onClick={()=>draft({reply})}>Keep reply on current note</button>}
      {!saved.reply&&<><p>Your draft · {saved.text}</p>
        <small>Draft scope · {saved.scope}</small>
        <button type="button" disabled={!open||readOnly} onClick={()=>{
          const nextScope=saved.scope==='component'&&!note.element?.component?'preview':saved.scope;
          setText(saved.text);setScope(nextScope);setEditing(true);
          draft({text:saved.text,scope:nextScope});
        }}>Use draft on current note</button></>}
    </div>}
    {!open&&reply&&<label>Unsent reply<textarea readOnly value={reply}/></label>}
    {!editing&&note.id?<div className="ul-note-event ul-note-original"><b>You</b><small>{scope==='component'?note.element?.component:scope==='devices'?'All devices':'This preview'}</small><p>{note.text}</p></div>:<>
    <label>Design note<textarea readOnly={readOnly||!open} aria-label="Design note" autoFocus={!!note.id} rows={3} maxLength={2000} value={text} onChange={e=>{setText(e.target.value);draft({text:e.target.value})}} placeholder="What should change here?"/></label>
    <label>Scope<select aria-label="Note scope" disabled={readOnly||!open} value={scope} onChange={e=>{setScope(e.target.value);draft({scope:e.target.value})}}>
      <option value="preview">This preview only</option><option value="devices">This state on all devices</option>
      {note.element?.component&&<option value="component">Shared component · {note.element.component}</option>}
    </select></label>
    {scope!=='preview'&&<small>Shared source changes may affect several previews.</small>}</>}
    {discarding?<div className="ul-discard-draft">
      <strong>Discard changes to this note?</strong>
      <button type="button" onClick={()=>setDiscarding(false)}>Keep editing</button>
      <button type="button" disabled={readOnly} className="ul-danger" onClick={cancelEdit}>Discard changes</button>
    </div>:confirm?<><p role="alert">Remove this design note and its thread?</p><div className="ul-annotation-actions"><button type="button" onClick={()=>setConfirm(false)}>Cancel</button><button className="ul-danger" type="button" disabled={readOnly} onClick={()=>act(async()=>{await onDelete();update({key},true)})}>Remove note</button></div></>:<div className="ul-annotation-actions">
      {note.id&&open&&!editing&&<button type="button" disabled={readOnly||!!reply||conflicting} onClick={()=>setEditing(true)}>Edit note</button>}
      {note.id&&(editing||!open)&&<button className="ul-note-delete" type="button" disabled={readOnly} onClick={()=>setConfirm(true)}>Delete</button>}
      {editing&&note.id&&!annotation.moving&&<button type="button" disabled={readOnly} onClick={()=>dirty?setDiscarding(true):cancelEdit()}>Cancel</button>}
      {open&&(!note.id||dirty)&&<button className="ul-primary" type="submit" disabled={readOnly||!text.trim()||!!reply.trim()}>Save note</button>}
      {note.id&&!editing&&<button type="button" disabled={readOnly||dirty||!!reply.trim()&&open||conflicting&&open} onClick={()=>act(()=>onStatus(open?'resolved':'open'))}>{open?'Mark resolved':'Reopen note'}</button>}
    </div>}
    {note.id&&!confirm&&!editing&&<>
      {note.previousTargets?.length>0&&<details><summary>Previous targets</summary>{note.previousTargets.map((t,i)=><p key={i}>{nameOf(t.element)} · {t.context?.theme} ({t.x}, {t.y})</p>)}</details>}
      {note.thread?.length>4&&<button type="button" onClick={()=>revealEvent(note.thread.at(-1).id)}>Jump to latest</button>}
      {note.thread?.map(e=><div key={e.id} data-event={e.id} className={'ul-note-event ul-note-'+e.author+(match?.id===e.id?' ul-note-match':'')}><b>{e.author==='user'?'You':'Agent'} · {e.kind==='edit'?'Previous wording':e.kind}</b><small>{new Date(e.at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</small><p>{e.text}</p></div>)}
      {note.links?.map(l=><button type="button" key={l.screen+'/'+l.state} onClick={()=>onProposal(l)}>Proposal · {proposalTitle(l)}</button>)}
      {open&&<>
        {!!available.length&&<select aria-label="Link proposal" value="" disabled={readOnly||dirty||!!reply||conflicting} onChange={e=>{
          const {screen,state}=available[Number(e.target.value)];
          act(()=>save(threadEvent('link','Linked proposal '+screen+' / '+state),[...(note.links??[]),{screen,state}]));
        }}><option value="" disabled>Link proposal…</option>{available.map((p,i)=><option key={i} value={i}>{proposalTitle(p)}</option>)}</select>}
        <textarea rows={2} aria-label="Reply" maxLength={2000} readOnly={readOnly||dirty&&!reply||conflicting&&!saved.reply} placeholder="Reply to your agent…" value={reply} onChange={e=>{setReply(e.target.value);draft({reply:e.target.value})}}/>
        {!!reply&&<button type="button" disabled={readOnly||!reply.trim()||!text.trim()} onClick={()=>act(()=>save(threadEvent('reply',reply.trim())))}>Post reply</button>}
        <Handoff tag={tag} board={board} items={[{...handoffItem,canvas:board,id:note.id,uncertain:uncertain||!handoffItem}]} disabled={readOnly||dirty||!!reply||conflicting}/>
      </>}
    </>}
    {error&&<p role="alert">{error}</p>}
  </form>;
}

/** A nonmodal inspector follows the rendered artboard through camera changes. */
export function AnnotationPopover({warning,annotation,camera,viewport,layoutKey,stageRef,onSave,onDelete,onStatus,onClose,...props}) {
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
      const pad=12,gap=12;
      let left=Math.max(r.left+pad,(leftSheet?.right??r.left)+gap),right=Math.min(r.right-pad,(rightSheet?.left??r.right)-gap);
      // On small split-pane layouts use the full viewport instead of letting the
      // note become unreadably narrow or clipping it offscreen.
      if(right-left<290){left=r.left+pad;right=r.right-pad}
      const dock=root.querySelector('.ul-docks')?.getBoundingClientRect();
      const top=Math.max(r.top+pad,(header?.bottom??r.top)+gap),bottom=(dock?.top??r.bottom)-pad;
      let width=Math.min(21*parseFloat(getComputedStyle(document.documentElement).fontSize),right-left);
      const maxHeight=Math.max(96,bottom-top),height=Math.min(el.scrollHeight+2,maxHeight);
      const p=(annotation.location?annotation.location.rect:note.element?.rect)??{x:note.x,y:note.y,width:0,height:0};
      const x=a.left+p.x*a.width,y=a.top+p.y*a.height,edge=x+p.width*a.width,base=y+p.height*a.height;
      const clamp=(v,min,max)=>Math.max(min,Math.min(v,Math.max(min,max)));
      const sideSpace=Math.max(right-edge-gap,x-gap-left);
      if(sideSpace>=260)width=Math.min(width,sideSpace);
      let px,py;
      if(edge+gap+width<=right){px=edge+gap;py=y}
      else if(x-gap-width>=left){px=x-gap-width;py=y}
      else if(base+gap+height<=bottom){px=x;py=base+gap}
      else if(y-gap-height>=top){px=x;py=y-gap-height}
      else {
        // Let the thread float over a side pane before obscuring the marked element.
        left=r.left+pad;right=r.right-pad;
        const available=Math.max(right-edge-gap,x-gap-left);
        if(available>=260)width=Math.min(width,available);
        px=right-edge>=x-left?edge+gap:x-gap-width;
        py=y;
      }
      const next={left:clamp(px,left,right-width),top:clamp(py,top,bottom-height),width,maxHeight};
      setPlacement(old=>old&&Object.keys(next).every(key=>Math.abs(old[key]-next[key])<.5)?old:next);
    };
    place();
    const observer=new ResizeObserver(()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(place)});
    [el,art,root,root.querySelector('.ul-docks'),root.querySelector('.ul-top'),root.querySelector('.ul-sheet.ul-left'),root.querySelector('.ul-sheet.ul-right')].filter(Boolean).forEach(e=>observer.observe(e));
    return()=>{observer.disconnect();cancelAnimationFrame(raf)};
  },[annotation,camera,viewport,layoutKey,stageRef]);
  // A hidden popover cannot receive native autofocus on its first render.
  const placed=placement!==null;
  useLayoutEffect(()=>{
    if(!placed)return;
    const root=element.current;
    (root.querySelector('textarea[aria-label="Design note"]')??root.querySelector('button'))?.focus({preventScroll:true});
  },[placed,note.id]);
  useEffect(()=>{
    const escape=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose()}};
    window.addEventListener('keydown',escape,true);return()=>window.removeEventListener('keydown',escape,true);
  },[onClose]);
  return <aside ref={element} role="dialog" aria-modal="false" aria-label={note.id?'Edit design note':'Add design note'} className="ul-annotation-popover" style={placement??{visibility:'hidden',left:0,top:0,width:300,maxHeight:420}} onPointerDown={e=>e.stopPropagation()} onContextMenu={e=>e.stopPropagation()}>
    <div className="ul-annotation-popover-head"><h2>{note.id?'Design note':'Add design note'}</h2><button type="button" aria-label="Close design note" onClick={onClose}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
    <AnnotationForm warning={warning} key={note.id??annotation.key} annotation={{...annotation,placed}} {...props} onSave={onSave} onDelete={onDelete} onStatus={onStatus}/>
  </aside>;
}
