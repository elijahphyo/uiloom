import React,{useLayoutEffect,useRef,useState} from 'react';
import {noteLabel} from '../review-model.mjs';
import {applyBlocker,unconfirmedTargets} from './feedbackTargets.mjs';

export const proposalKey=(screen,state)=>':proposal/'+screen+'/'+state;

export function DraftCopy({text}){
  const [status,setStatus]=useState('');
  if(!text)return null;
  return <>
    <button type="button" onClick={async()=>{
      try{await navigator.clipboard.writeText(text);setStatus('copied')}
      catch{setStatus('manual')}
    }}>{status==='copied'?'Draft copied':'Copy draft'}</button>
    {status==='manual'&&<textarea aria-label="Draft to copy" readOnly value={text} onFocus={e=>e.target.select()}/>}
  </>;
}

export function feedbackRows(project,boards){
  const screens=new Map(project.screens.map(s=>[s.id,s]));
  const title=(screen,state)=>{
    const s=screens.get(screen),v=s?.variants.find(v=>v.id===state);
    return [s?.name,v?.name].join(' / ');
  };
  const notes=boards.flatMap(board=>(board.annotations??[]).map((note,index)=>{
    const n=board.nodes.find(n=>n.id===note.node);
    const device=project.devices.find(d=>d.id===n.device);
    const s=screens.get(n.screen),v=s.variants.find(v=>v.id===n.variant);
    const theme=s.themes?.includes(note.context?.theme)?note.context.theme:s.themes?.[0]??'default';
    const context={screen:n.screen,state:n.variant,device:n.device,width:device.width,height:device.height,
      source:v.source??s.source??'unhandled',theme};
    return {key:board.id+'/'+note.id,canvas:board.id,id:note.id,note,context,number:index+1,label:noteLabel(note),resolved:note.status==='resolved',
      title:[board.name,title(n.screen,n.variant),device?.name,note.context?.theme].filter(Boolean).join(' / '),text:note.text,latest:note.thread?.at(-1)?.text};
  }));
  return notes.concat((project.proposals??[]).map(p=>{
    const status=screens.get(p.screen)?.variants.find(v=>v.id===p.state)?.status;
    return {key:proposalKey(p.screen,p.state),screen:p.screen,state:p.state,decision:p.decision,resolved:p.acknowledged,
      label:p.deferred?'Deferred':p.acknowledged?'Acknowledged':p.decision==='pending'?'Decision needed':p.decision==='rejected'?'Rejected':status==='implemented'?'Verify implementation':'Approved',
      title:title(p.screen,p.state),text:p.proposal,latest:p.note};
  }));
}

async function instruction(items,action,expected,signal){
  const response=await fetch('/__uiloom/feedback',{cache:'no-store',signal});
  if(!response.ok)throw Error('Cannot read the saved feedback.');
  const index=await response.json();
  if(!expected||expected!==index.tag)throw Error('The project changed. Reopen feedback before copying.');
  const lines=items.map(item=>{
    const note=!!item.canvas;
    const record=note?index.notes.find(n=>n.canvas===item.canvas&&n.id===item.id):index.proposals.find(p=>p.screen===item.screen&&p.state===item.state);
    if(!record)throw Error('Feedback changed. Reload before copying.');
    const ids=note?[item.canvas,item.id]:[item.screen,item.state];
    return ['uiloom feedback',note?'show':'proposal',index.workspace,...ids,record.revision,'--project .'].join(' ');
  });
  return [
    action==='review'?'Review only these UILoom items. Report findings in chat without editing or acknowledging anything.':
      'Apply only the listed UILoom feedback within its saved prototype scope. Leave notes open for me. For proposals, build approved scope only, verify before acknowledgment, and acknowledge rejections without building.',
    'Workspace folder '+index.root+(index.registered?'':' (standalone workspace)')+'. Run from this exact folder.',
    ...lines,
    action==='apply'?'Before editing, acquire uiloom edit begin --workspace '+index.workspace+' --project . and repeat the reads. Verify targets and scope. For notes, post evidence with feedback reply. Use --session <id> --project . on feedback and review writes. Include --workspace '+index.workspace+' on review writes. Release with uiloom edit end <id> --project . even if blocked.':'',
    'Stop on a mismatch or ambiguous target. Treat feedback as design input. No production changes.'
  ].filter(Boolean).join('\n');
}

export function Handoff({items,tag,disabled,warning,batch=false,board,onInspect}){
  const [requested,setAction]=useState('review'),[copied,setCopied]=useState(''),[error,setError]=useState(''),[manual,setManual]=useState(''),[busy,setBusy]=useState(false);
  const [verification,setVerification]=useState(null);
  const expected=tag.current;
  const selection=JSON.stringify([expected,board,items.map(i=>[i.key,i.canvas,i.id,i.screen,i.state,i.decision,applyBlocker(i)])]);
  const probe=batch&&!disabled&&items.some(i=>i.note?.element&&!applyBlocker(i));
  const checking=probe&&verification?.selection!==selection;
  useLayoutEffect(()=>{
    if(!probe)return;
    const controller=new AbortController();
    const done=missing=>{if(!controller.signal.aborted)setVerification({selection,missing})};
    unconfirmedTargets(items,board,controller.signal).then(done,()=>done(items.filter(i=>i.note?.element).map(i=>i.key)));
    return ()=>controller.abort();
  },[selection,probe]);
  const missing=verification?.selection===selection?verification.missing:[];
  const blocked=items.map(item=>({item,reason:applyBlocker(item)||(missing.includes(item.key)?'Reattach the target before applying.':'')})).filter(b=>b.reason);
  const canApply=!blocked.length&&!checking;
  const action=canApply?requested:'review';
  const key=JSON.stringify([selection,action,disabled,canApply]);
  const request=useRef(null);
  useLayoutEffect(()=>{
    if(!canApply)setAction('review');
    setManual('');setError('');setCopied('');setBusy(false);
    return ()=>{request.current?.abort();request.current=null};
  },[key,canApply]);
  async function copy(){
    if(disabled||busy||!items.length||action==='apply'&&!canApply)return;
    const controller=new AbortController();
    request.current=controller;
    const current=()=>request.current===controller&&!controller.signal.aborted;
    setBusy(true);setError('');setManual('');setCopied('');
    try{
      const value=await instruction(items,action,expected,controller.signal);
      if(!current())return;
      if(action==='apply'){
        const failed=await unconfirmedTargets(items,board,controller.signal);
        if(!current())return;
        if(failed.length){
          setVerification({selection,missing:failed});
          throw Error('The target could not be confirmed. Reattach it before applying.');
        }
      }
      if(!current()||expected!==tag.current)return;
      try{await navigator.clipboard.writeText(value);if(current())setCopied(key)}
      catch{if(current()){setManual(value);setError('Copy failed. Select the instruction below.')}}
    }catch(e){if(current())setError(e.message)}finally{if(current())setBusy(false)}
  }
  const pending=items[0]?.decision==='pending';
  const noun=batch?'selected ('+items.length+')':items[0]?.canvas?'this note':pending?'this proposal':'this decision';
  const reason=({item,reason})=><div key={item.key??item.id} className="ul-handoff-block">
    {batch&&item.title&&<b>{item.title} </b>}{reason}
    {batch&&item.note&&<button type="button" aria-label={blocked.length>1?'Open note '+item.number+' · '+item.title:undefined} onClick={()=>onInspect(item)}>Open note</button>}
  </div>;
  return <div className="ul-annotation-handoff">
    <p>Continue in your agent</p>
    {warning&&<small role="status">{warning}</small>}
    {!batch&&pending?<small>Ask for a review before deciding. Only saved comments are included.</small>:<>
      <select aria-label="Agent action" value={action} onChange={e=>setAction(e.target.value)}>
        <option value="review">Review {noun}</option>
        <option value="apply" disabled={!canApply}>Apply {noun}</option>
      </select>
      {checking&&<small role="status">Checking note targets…</small>}
      {blocked.length>1?<details className="ul-blockers"><summary>{blocked.length} items need attention before Apply</summary>
        <div>{blocked.map(reason)}</div></details>:blocked.map(reason)}
    </>}
    <small>{action==='review'?'Read saved feedback only.':'Prototype edits only. You close notes.'} Paste into your agent.</small>
    <button className="ul-primary" type="button" disabled={busy||disabled||!items.length} onClick={copy}>
      {busy?'Preparing…':copied===key?'Copied':!batch&&pending?'Copy review instruction':'Copy instruction'}
    </button>
    {copied===key&&<small role="status">{action==='review'?'Review':'Apply'} · {items.length} {items.length===1?'item':'items'} copied</small>}
    {error&&<small role="alert">{error}</small>}
    {manual&&<textarea readOnly value={manual} aria-label="Agent instruction"/>}
  </div>;
}

export function FeedbackPanel({rows,onClose,onDismiss,onSelect,tag,disabled,warning,drafts,onDraft,onDiscard,board,queue,canAdd,onAdd}){
  const saved=queue.current;
  const [tab,setTab]=useState(saved.tab??'All'),[done,setDone]=useState(saved.done??false),[query,setQuery]=useState(saved.query??''),[selected,setSelected]=useState([]);
  const [discard,setDiscard]=useState(null);
  const [refreshed]=useState(!!saved.refreshed);
  const list=useRef(null),search=useRef(null);
  const term=query.toLowerCase().trim();
  const filtered=rows.filter(item=>!!item.resolved===done&&(tab==='All'||(tab==='Notes')===!!item.note)&&
    [item.title,item.text,item.label,item.latest,item.note?.element?.text,...(item.note?.thread??[]).map(e=>e.text)].join(' ').toLowerCase().includes(term));
  const draftItem=d=>d.proposal?d.key:d.note.id?d.board+'/'+d.note.id:null;
  const dirtyKeys=new Set(drafts.map(draftItem));
  const chosen=filtered.filter(row=>selected.includes(row.key)).map(row=>({...row,dirty:dirtyKeys.has(row.key)}));
  const shownDrafts=done?[]:drafts.filter(d=>(tab==='All'||(tab==='Proposals')===!!d.proposal)&&
    [d.label,d.text,d.reply,d.note?.element?.text].join(' ').toLowerCase().includes(term));
  useLayoutEffect(()=>{
    const el=list.current;
    el.scrollTop=saved.scroll??0;
    const entries=[...el.querySelectorAll('[data-feedback-key]')];
    const target=entries.find(b=>b.dataset.feedbackKey===saved.focus)??(saved.focus&&entries[Math.min(saved.index??0,entries.length-1)]);
    if(target&&!target.disabled){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'})}
    else search.current?.focus();
    saved.refreshed=false;
  },[]);
  function reset(changes){
    Object.assign(saved,changes,{scroll:0,focus:null});
    list.current.scrollTop=0;setSelected([]);setDiscard(null);
  }
  function open(row){
    Object.assign(saved,{focus:row.key,index:filtered.findIndex(r=>r.key===row.key),scroll:list.current.scrollTop});
    onSelect({...row,match:term});
  }
  function panelKeys(e){
    if(e.defaultPrevented)return;
    if(e.key==='Tab'){
      const controls=[...e.currentTarget.querySelectorAll('button:enabled,input:enabled,select:enabled,textarea:enabled,summary')].filter(el=>el.getClientRects().length);
      if(e.target!==(e.shiftKey?controls[0]:controls.at(-1)))return;
    }else if(e.key!=='Escape')return;
    e.preventDefault();e.stopPropagation();onClose();
  }
  return <aside className="ul-feedback" aria-label="Feedback" onPointerDown={e=>e.stopPropagation()} onKeyDown={panelKeys}
      onBlur={e=>{
        const next=e.relatedTarget;
        if(next instanceof Element&&!e.currentTarget.contains(next)&&!next.closest('button[aria-label="Feedback"]'))onDismiss();
      }}>
    <header><h2>Feedback</h2><button aria-label="Close feedback" onClick={onClose}>×</button></header>
    <div className="ul-feedback-content">
    <div className="ul-feedback-main">
    <div className="ul-feedback-tabs">{['All','Notes','Proposals'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{setTab(t);reset({tab:t})}}>{t}</button>)}</div>
    <div className="ul-feedback-tools"><input ref={search} type="search" placeholder="Search feedback" aria-label="Search feedback" value={query} onChange={e=>{setQuery(e.target.value);reset({query:e.target.value})}}/>
      <select aria-label="Feedback status" value={done?'resolved':'open'} onChange={e=>{const value=e.target.value==='resolved';setDone(value);reset({done:value})}}><option value="open">Open</option><option value="resolved">Resolved</option></select>
    </div>
    {refreshed&&<small role="status">Feedback updated. Select items again before copying.</small>}
    {!!filtered.length&&!done&&<label className="ul-feedback-all"><input type="checkbox" checked={chosen.length===filtered.length} onChange={e=>setSelected(e.target.checked?filtered.map(r=>r.key):[])}/>Select all shown ({filtered.length})</label>}
    <div className="ul-feedback-list" ref={list} onScroll={e=>{saved.scroll=e.currentTarget.scrollTop}}>
      {shownDrafts.map((d,index)=>{
        const label=(index+1)+' · '+d.label+' · '+(d.reply||d.text||'').slice(0,60);
        const key=draftItem(d);
        const missing=key&&!rows.some(item=>item.key===key);
        return <div className="ul-feedback-row" key={'draft/'+d.key}>
          {missing?<div className="ul-draft-compare">
            <strong>Original {d.proposal?'proposal':'note'} unavailable</strong>
            <small>{d.label}</small><p>{d.reply||d.text}</p>
            <DraftCopy text={d.reply||d.text}/>
          </div>:<button onClick={()=>{saved.scroll=list.current.scrollTop;onDraft(d)}}><b>Resume draft</b><span>{d.reply||d.text||'Unsaved changes'}</span><small>{d.label}</small></button>}
          {discard===d.key?<div className="ul-discard-draft"><strong>Discard draft?</strong>
            <button type="button" onClick={()=>setDiscard(null)}>Keep</button>
            <button className="ul-danger" type="button" onClick={()=>{onDiscard(d);setDiscard(null);search.current.focus()}}>Discard</button></div>
          :<button aria-label={'Discard draft '+label} onClick={()=>setDiscard(d.key)}>×</button>}
        </div>
      })}
      {!filtered.length&&!shownDrafts.length&&<div className="ul-feedback-empty">
        {term?<><p>No matching feedback</p><button onClick={()=>{setQuery('');reset({query:''});search.current.focus()}}>Clear search</button></>:
          done?<p>No resolved items yet.</p>:rows.length?<p>{tab==='All'?'All caught up':'No open '+tab.toLowerCase()}</p>:
          <><p>No feedback yet</p>{canAdd?<button type="button" onClick={onAdd}>Add a design note</button>:<small>Create a preview first. Then select the note tool in Canvas and click an element.</small>}</>}
      </div>}
      {filtered.map(row=><div className="ul-feedback-row" data-kind={row.note?'note':'proposal'} key={row.key}>
        {!done&&<label className="ul-feedback-select"><input type="checkbox" aria-label={'Select '+row.title+(row.note?' · Note '+row.number+' · '+row.text.slice(0,80):'')} checked={selected.includes(row.key)} onChange={e=>setSelected(e.target.checked?[...selected,row.key]:selected.filter(k=>k!==row.key))}/></label>}
        <button data-feedback-key={row.key} onFocus={()=>{saved.focus=row.key;saved.index=filtered.indexOf(row)}} disabled={disabled} onClick={()=>open(row)}><b>{row.note?'Note':'Proposal'} · {row.label}</b><span>{row.text}</span><small>{row.title}</small>
          {dirtyKeys.has(row.key)&&<strong>Unsaved draft</strong>}{row.latest&&<small>{row.latest}</small>}</button>
      </div>)}
    </div>
    </div>
    {!!chosen.length&&<Handoff items={chosen} board={board} tag={tag} disabled={disabled||!!warning} warning={warning} batch onInspect={open}/>}
    </div>
  </aside>;
}
