import { useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';

const container=document.getElementById('root');
function showError(error){console.error(error);container.textContent=error.message;}
const root=createRoot(container,{onUncaughtError:showError});
const entry=document.querySelector('meta[name="board-entry"]').content;
const initialContext=window.__UILOOM__;
// Only live React graph responses include server-authorized same-source variants.
const allowed=Array.isArray(initialContext?.allowedVariants)?new Map(initialContext.allowedVariants.map(v=>[v.id,structuredClone(v.fixture)])):null;
const initialIdentity=initialContext?{screen:initialContext.screen,device:initialContext.device}:null;
let context=initialContext,request=null,Screen=null;
const navigate=action=>window.parent.postMessage.bind(window.parent)({type:'uiloom:navigate',action},'*');

function LiveScreen({component:Component,screenContext,variantRequest}){
  const {allowedVariants:_,...props}=screenContext;
  useLayoutEffect(()=>{
    if(!variantRequest)return;
    const detail={screen:screenContext.screen,variant:screenContext.variant,device:screenContext.device,requestId:variantRequest.requestId};
    window.dispatchEvent(new CustomEvent('uiloom:variant',{detail}));
    window.parent.postMessage.bind(window.parent)({type:'uiloom:variant-ready',...detail},location.origin);
  },[variantRequest]);
  // No key change: keep the same component tree and its unrelated local state mounted.
  return <Component {...props} navigate={navigate}/>;
}
function render(){
  if(!Screen)return;
  if(allowed)root.render(<LiveScreen component={Screen} screenContext={context} variantRequest={request}/>);
  else root.render(context?<Screen {...context} navigate={navigate}/>:<Screen/>);
}
if(allowed&&initialIdentity){
  window.addEventListener('message',event=>{
    if(window.parent===window||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='uiloom:variant-request')return;
    const message=event.data;
    if(message.screen!==initialIdentity.screen||message.device!==initialIdentity.device||typeof message.variant!=='string'||!allowed.has(message.variant)||typeof message.requestId!=='string'||!message.requestId.length||message.requestId.length>128)return;
    // Resolve only cached manifest data; ignore any fixture/source fields supplied in a message.
    const {entry:_,...base}=context;
    context={...base,variant:message.variant,fixture:structuredClone(allowed.get(message.variant))};
    window.__UILOOM__=context;
    request={requestId:message.requestId};
    render();
  });
}
import(entry).then(({default:Component})=>{
  if(!Component)throw new Error('Export a default React component.');
  Screen=Component;render();
}).catch(showError);
