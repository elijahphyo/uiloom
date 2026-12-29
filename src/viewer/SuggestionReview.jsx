import React,{useState} from 'react';
import {COMMENT_WORD_LIMIT,countCommentWords} from '../review-model.mjs';
import {DraftCopy,Handoff,proposalKey} from './Feedback.jsx';
import {ProjectConflict} from './ProjectSync.jsx';

export function SuggestionReview({tag,saving,screen,variantId,proposal,onDecision,warning,conflict,drafts,update,preview,onPreview}){
 const variant=screen?.variants.find(v=>v.id===variantId),suggestion=proposal??{},decision=suggestion.decision??'pending';
 const key=proposalKey(screen?.id,variantId);
 const base=JSON.stringify([suggestion.revision,suggestion.proposal,suggestion.note,decision]);
 const draft=drafts.find(d=>d.proposal&&d.key===key);
 const superseded=draft&&draft.base!==base;
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[changing,setChanging]=useState(false);
 const [comment,setComment]=useState(()=>draft&&!superseded?draft.text:suggestion.note??'');
 const implemented=variant?.status==='implemented',readOnly=Boolean(warning)||!!superseded;
 const dirty=comment.trim()!==(suggestion.note??''),words=countCommentWords(comment),overLimit=words>COMMENT_WORD_LIMIT,blocked=readOnly||busy||overLimit;
 const pending=decision==='pending';
 function edit(value){
   setComment(value);
   update({key,base,proposal:{screen:screen.id,state:variantId},label:screen.name+' / '+variant.name,text:value},value.trim()===(suggestion.note??''));
 }
 async function change(next){
   if(blocked||saving)return;
   setBusy(true);setError('');
   try{
     await onDecision(next,comment.trim());
     update({key},true);setChanging(false);
   }catch(e){setError(e.message)}
   finally{setBusy(false)}
 }
 if(!variant)return <p>This state is no longer available.</p>;
 if(!suggestion.proposal)return <p>This draft needs a proposal description before you can review it.</p>;
 const status=decision==='rejected'?'Rejected':suggestion.deferred?'Approved · Deferred':suggestion.acknowledged?'Approved':
   implemented?'Approved · Verify implementation':'Approved · Awaiting implementation';
 return <div className="ul-suggestion-review">
  <div className="ul-suggestion-heading"><strong>{screen.name} / {variant.name}</strong><small>Implementation · {implemented?'Built':decision==='rejected'?'Not requested':'Not built'}</small></div>
  {conflict?<ProjectConflict inline draft={conflict}/>:warning&&<p role="alert">{warning}</p>}
  <div><h3>Proposal</h3><p>{suggestion.proposal}</p></div>
  {!!suggestion.history?.length&&<details><summary>Previous reviews ({suggestion.history.length})</summary>{suggestion.history.map((h,i)=><div key={i}><b>{h.decision}</b><p>{h.proposal}</p>{h.note&&<p>{h.note}</p>}</div>)}</details>}
  {implemented&&<div className="ul-proposal-preview">
    <button type="button" disabled={saving||!!conflict||busy||(!preview&&!!warning)} onClick={onPreview}>{preview?'View preview':'Show placement options'}</button>
    <small>{preview?preview:'No preview placed yet.'}</small>
    {decision==='approved'&&!suggestion.acknowledged&&<small>Your agent still needs to verify this revision. Opening the preview keeps it in the queue.</small>}
  </div>}
  {superseded&&<div className="ul-draft-compare">
    <strong>Draft for an earlier proposal revision</strong>
    <p>{draft.text||'You cleared the previous comment.'}</p>
    <DraftCopy text={draft.text}/>
    <button type="button" disabled={!!warning} onClick={()=>edit(draft.text)}>Use draft on this revision</button>
    <button type="button" disabled={!!warning} onClick={()=>edit(suggestion.note??'')}>Keep saved comment</button>
  </div>}
  <label className="ul-suggestion-comment">Your comment <small className={overLimit?'ul-comment-over-limit':''}>{words} / {COMMENT_WORD_LIMIT} words</small><textarea aria-invalid={overLimit} rows={3} maxLength={2000} value={comment} readOnly={readOnly} disabled={busy} onChange={e=>edit(e.target.value)} placeholder="Add context or requested changes…"/></label>
  {overLimit&&<p className="ul-comment-over-limit" role="alert">Keep your comment to {COMMENT_WORD_LIMIT} words.</p>}
  {dirty&&<button type="button" disabled={blocked} onClick={()=>change(decision)}>Save comment</button>}
  {!pending&&<div className="ul-suggestion-decision">Decision · <span role="status">{status}</span></div>}
  {pending||changing?<><p className="ul-muted">{implemented?'Decide on this proposal revision. The existing preview stays available until the agent makes changes.':'Approval asks your agent to build this state. You can verify the preview once it’s ready.'}</p>
    <div className="ul-suggestion-actions">
      {decision!=='rejected'&&<button type="button" disabled={blocked} onClick={()=>change('rejected')}>Reject</button>}
      {decision!=='approved'&&<button type="button" disabled={blocked} className="ul-primary" onClick={()=>change('approved')}>Approve</button>}
      {changing&&<button type="button" disabled={blocked} onClick={()=>change('pending')}>Return to pending</button>}
    </div>
    {changing&&<button type="button" disabled={busy} onClick={()=>setChanging(false)}>Cancel change</button>}
  </>:<button type="button" disabled={blocked} onClick={()=>setChanging(true)}>Change decision</button>}
  {!changing&&(suggestion.acknowledged?<><p role="status">Agent acknowledged this decision.</p>
    <button type="button" disabled={blocked} onClick={()=>change(decision)}>Queue again</button></>:
    <Handoff items={[{...suggestion,key}]} tag={tag} disabled={dirty||saving||readOnly||busy}/>)}
  {error&&!conflict&&<p role="alert">{error}</p>}
 </div>;
}
