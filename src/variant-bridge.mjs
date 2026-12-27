// The same state-transition protocol is used by both HTML and React preview adapters.
// The parent can select only a server-authorized same-screen, same-source variant.
export function installVariantBridge(apply) {
  const initial=window.__UILOOM__;
  if(!Array.isArray(initial?.allowedVariants))return;
  const allowed=new Map(initial.allowedVariants.map(v=>[v.id,structuredClone(v.fixture)]));
  let context=initial,latest=null;
  window.addEventListener('message',event=>{
    if(window.parent===window||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='uiloom:variant-request')return;
    const m=event.data;
    if(m.screen!==initial.screen||m.device!==initial.device||!allowed.has(m.variant)||typeof m.requestId!=='string'||!m.requestId.length||m.requestId.length>128)return;
    const previous=context,{entry:_,...base}=context;
    const next={...base,variant:m.variant,fixture:structuredClone(allowed.get(m.variant))};
    const detail={screen:next.screen,variant:next.variant,device:next.device,requestId:m.requestId};
    latest=m.requestId;let acknowledged=false;
    const ack=()=>{
      if(acknowledged||latest!==m.requestId)return;
      acknowledged=true;
      window.dispatchEvent(new CustomEvent('uiloom:variant',{detail}));
      window.parent.postMessage({type:'uiloom:variant-ready',...detail},location.origin);
    };
    context=window.__UILOOM__=next;
    try{
      if(apply(next,ack)===false)context=window.__UILOOM__=previous;
    }catch(error){context=window.__UILOOM__=previous;console.error(error);}
  });
}
