import { useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { installVariantBridge } from '../variant-bridge.mjs';

const container=document.getElementById('root');
function showError(error){console.error(error);container.textContent=error.message;}
const root=createRoot(container,{onUncaughtError:showError});
const entry=document.querySelector('meta[name="board-entry"]').content;
const initialContext=window.__UILOOM__;
const live=Array.isArray(initialContext?.allowedVariants);
let context=initialContext,request=null,Screen=null;
const navigate=action=>window.parent.postMessage.bind(window.parent)({type:'uiloom:navigate',action},'*');

function LiveScreen({component:Component,screenContext,variantRequest}){
  const {allowedVariants:_,allowedThemes:__,allowedRoutes:___,...props}=screenContext;
  useLayoutEffect(()=>{
    variantRequest?.ack();
  },[variantRequest]);
  // No key change: keep the same component tree and its unrelated local state mounted.
  return <Component {...props} navigate={navigate}/>;
}
function render(){
  if(!Screen)return;
  if(live)root.render(<LiveScreen component={Screen} screenContext={context} variantRequest={request}/>);
  else root.render(context?<Screen {...context} navigate={navigate}/>:<Screen/>);
}
if(live)installVariantBridge((next,ack)=>{context=next;request={ack};render();});
import(entry).then(({default:Component})=>{
  if(!Component)throw new Error('Export a default React component.');
  Screen=Component;render();
}).catch(showError);
