import {normalizeAnnotationTarget} from '../annotation-model.mjs';

// Verify the exact preview window, opaque sandbox origin, and request token.
// Never read the iframe DOM from the parent or relax its sandbox.
export function inspectPreview(frame,request,response,signal){
  if(!frame?.contentWindow)return Promise.resolve(null);
  return new Promise(resolve=>{
    const target=frame.contentWindow,id=crypto.randomUUID();
    let timer;
    const finish=value=>{clearTimeout(timer);window.removeEventListener('message',receive);signal.removeEventListener('abort',cancel);resolve(value)};
    const cancel=()=>finish(null);
    const receive=e=>{if(e.source===target&&e.origin==='null'&&e.data?.type===response&&e.data.requestId===id)finish(e.data)};
    if(signal.aborted){resolve(null);return}
    window.addEventListener('message',receive);
    signal.addEventListener('abort',cancel,{once:true});
    timer=setTimeout(cancel,750);
    target.postMessage({...request,requestId:id},'*');
  });
}

// A validated round trip can reorder object fields without changing a note.
// Keep array order significant for thread history and previous targets.
export function sameNote(a,b){
  if(a===b)return true;
  const snapshot=note=>JSON.stringify(note,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])):v);
  return snapshot(a)===snapshot(b);
}

export function contextMatches(saved,actual){
  return !saved||['screen','state','device','width','height','source','theme'].every(k=>saved[k]===actual?.[k]);
}

export function applyBlocker(item){
  if(item.decision==='pending')return 'Decide on this proposal first.';
  if(item.resolved)return 'This item is closed.';
  if(item.dirty)return 'Finish or discard your draft first.';
  if(item.uncertain||!contextMatches(item.note?.context,item.context))return 'Reattach the target before applying.';
  return '';
}

// Reuse the exact visible document when possible. Other canvases and themes
// need their own passive, isolated preview. Never read inside a frame.
function mountedFrame(item,board){
  if(board!==item.canvas)return null;
  const frame=document.querySelector('[data-node-id="'+CSS.escape(item.note.node)+'"] .ul-node-viewport iframe:not(.ul-measure-frame)');
  if(!frame)return null;
  const query=new URL(frame.src).searchParams,c=item.context;
  return query.get('screen')===c.screen&&query.get('variant')===c.state&&query.get('device')===c.device&&
    (query.get('theme')??'default')===c.theme?frame:null;
}

async function checkGroup(group,board,signal){
  const first=group[0],c=first.context;
  const existing=mountedFrame(first,board);
  const frame=existing??document.createElement('iframe');
  try{
    if(!existing){
      frame.className='ul-feedback-probe';
      frame.setAttribute('sandbox','allow-scripts');
      frame.inert=true;frame.tabIndex=-1;frame.setAttribute('aria-hidden','true');
      frame.width=c.width;frame.height=c.height;
      frame.src='/__uiloom/render?'+new URLSearchParams({screen:c.screen,variant:c.state,device:c.device,
        ...(c.theme!=='default'&&{theme:c.theme}),__board_preview:''});
      await new Promise(resolve=>{
        const finish=()=>{clearTimeout(timer);signal.removeEventListener('abort',finish);resolve()};
        const timer=setTimeout(finish,3000);
        signal.addEventListener('abort',finish,{once:true});
        frame.onload=finish;document.body.appendChild(frame);
      });
    }
    const missing=[];
    for(let i=0;i<group.length&&!signal.aborted;i+=64){
      const batch=group.slice(i,i+64);
      let unresolved=batch;
      const deadline=performance.now()+1200;
      do{
        const result=await inspectPreview(frame,{type:'uiloom:locate-elements',targets:unresolved.map(row=>row.note.element)},'uiloom:elements-located',signal);
        unresolved=unresolved.filter((item,j)=>{
          const hit=normalizeAnnotationTarget(result?.targets?.[j]);
          return !frame.isConnected||!hit?.rect||hit.selector!==item.note.element.selector;
        });
        if(!unresolved.length||signal.aborted||!frame.isConnected||performance.now()>=deadline)break;
        // React may mount after the iframe load event; retry only unconfirmed targets.
        await new Promise(resolve=>setTimeout(resolve,100));
      }while(!signal.aborted&&performance.now()<deadline);
      missing.push(...unresolved.map(item=>item.key));
    }
    return missing;
  }finally{if(!existing)frame.remove()}
}

export async function unconfirmedTargets(items,board,signal){
  const groups=new Map(),missing=[];
  for(const item of items){
    if(!item.note?.element||applyBlocker(item))continue;
    const key=JSON.stringify([item.canvas,item.note.node,item.context]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(item);
  }
  for(const group of groups.values()){
    if(signal.aborted)break;
    missing.push(...await checkGroup(group,board,signal));
  }
  return missing;
}
