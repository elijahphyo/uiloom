// The same state-transition protocol is used by both HTML and React preview adapters.
// The parent can select only server-authorized same-source routes in this document.
export function installVariantBridge(apply) {
  const initial=window.__UILOOM__;
  if(!Array.isArray(initial?.allowedVariants))return;
  const routes=new Map([[initial.screen,initial.allowedVariants]]);
  for(const route of initial.allowedRoutes??[])routes.set(route.screen,route.variants);
  const allowed=new Map([...routes].map(([screen,variants])=>[screen,new Map(variants.map(v=>[v.id,structuredClone(v.fixture)]))]));
  const themes=Array.isArray(initial.allowedThemes)?new Set(initial.allowedThemes):null;
  const applyTheme=theme=>{if(theme){document.documentElement.dataset.uiloomTheme=theme;document.documentElement.style.colorScheme=theme;}};
  let context=initial,latest=null;
  window.addEventListener('message',event=>{
    if(window.parent===window||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='uiloom:variant-request')return;
    const m=event.data;
    const variants=allowed.get(m.screen);
    if(m.device!==initial.device||!variants?.has(m.variant)||typeof m.requestId!=='string'||!m.requestId.length||m.requestId.length>128)return;
    const theme=m.theme??context.theme;
    if(themes?!themes.has(theme):m.theme!=null)return;
    const previous=context,{entry:_,...base}=context;
    const next={...base,screen:m.screen,variant:m.variant,allowedVariants:routes.get(m.screen),...(theme&&{theme}),fixture:structuredClone(variants.get(m.variant))};
    const detail={screen:next.screen,variant:next.variant,device:next.device,...(theme&&{theme}),requestId:m.requestId};
    latest=m.requestId;let acknowledged=false;
    const ack=()=>{
      if(acknowledged||latest!==m.requestId)return;
      acknowledged=true;
      window.dispatchEvent(new CustomEvent('uiloom:variant',{detail}));
      window.parent.postMessage({type:'uiloom:variant-ready',...detail},location.origin);
    };
    context=window.__UILOOM__=next;applyTheme(theme);
    try{
      if(apply(next,ack,previous)===false){context=window.__UILOOM__=previous;applyTheme(previous.theme);}
    }catch(error){context=window.__UILOOM__=previous;applyTheme(previous.theme);console.error(error);}
  });
}
