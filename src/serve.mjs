import http from 'node:http';
import { createProject } from './project.mjs';
import { installAnnotationBridge } from './annotation-bridge.mjs';
import { installVariantBridge } from './variant-bridge.mjs';
import {DEVICE_PRESETS} from './device-presets.mjs';
import {deviceAppearance,previewDevicePayload} from './device-preview.mjs';
import {adaptSafeAreaCSS,adaptSafeAreaHTML} from './preview-safe-area.mjs';
import { readInventory, readInventoryPreview } from './inventory.mjs';
import { revealAsset } from './reveal-asset.mjs';
import { installedVersion,checkInstalledUpdate } from './updates.mjs';
import { unsupportedUpdate } from './update-relaunch.mjs';
import { createAssetFolder, uploadAsset, maxAssetBytes, readMoodBoard, writeMoodBoard, moodBoardTag, deleteAsset } from './assets.mjs';
import { defaultWorkspace, workspaceFile } from './workspace.mjs';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import {feedbackIndex} from './feedback.mjs';
import { projectSnapshot, savedTag, renderManifestReader, manifestFilename, writeManifest, resolveRender, resolveRouteEntry, validTweakValue } from './uiloom-model.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const runtimeHash = createHash('sha256');
for (const file of ['serve.mjs', 'agent-edit.mjs', 'feedback.mjs', 'review-model.mjs', 'device-presets.mjs', 'device-preview.mjs', 'preview-safe-area.mjs', 'workspace.mjs', 'inventory.mjs', 'reveal-asset.mjs', 'updates.mjs', 'version-order.mjs', 'update-relaunch.mjs', 'relaunch-helper.mjs', 'assets.mjs', 'uiloom-model.mjs', 'screen-types.mjs', 'annotation-model.mjs', 'annotation-bridge.mjs', 'variant-bridge.mjs', 'react/client.jsx', 'project.mjs', 'react/compile.mjs', 'react/tailwind.mjs', 'viewer/index.html', 'viewer/uiloom.css', 'viewer/app.bundle.js', '../assets/uiloom-icon.svg']) {
  runtimeHash.update(await readFile(path.join(here, file)));
}
runtimeHash.update(await readFile(path.join(here,'..','package.json')).catch(()=>Buffer.alloc(0)));
const runtime = runtimeHash.digest('hex');
import { identity,projects,register,portFor } from './project-registry.mjs';
const workspaceId = (root) => createHash('sha256').update(root).digest('hex');
import {editStatus,requireEditable} from './agent-edit.mjs';
const serverPath = '/__uiloom/server';
const types = {
  '.css': 'text/css; charset=utf-8', '.gif': 'image/gif', '.html': 'text/html; charset=utf-8',
  '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.mjs':'text/javascript; charset=utf-8', '.avif':'image/avif', '.ico':'image/x-icon', '.ttf':'font/ttf', '.otf':'font/otf',
  '.mp3':'audio/mpeg', '.wav':'audio/wav', '.ogg':'audio/ogg', '.m4a':'audio/mp4', '.mp4':'video/mp4', '.webm':'video/webm', '.mov':'video/quicktime',
};

// Runs inside a graph preview, not the workspace. No manifest writes or source reloads.
function installTweakBridge(validValue,allowEvents=true) {
  const all=window.__UILOOM__?.tweaks??[],definitions=all.filter(t=>t.type!=='event');
  if (!all.length) return;
  let values = Object.freeze(Object.fromEntries(definitions.map(t => [t.key,t.default])));
  window.__UILOOM_TWEAKS__ = values;
  window.addEventListener('message',event => {
    if (window.parent === window || event.source !== window.parent || event.origin !== location.origin ) return;
    if(event.data?.type==='uiloom:event'){if(!allowEvents)return;const definition=all.find(t=>t.type==='event'&&t.key===event.data.key&&(!t.screen||t.screen===window.__UILOOM__?.screen)&&(!t.screens||t.screens.includes(window.__UILOOM__?.screen))&&(!t.variants||t.variants.includes(window.__UILOOM__?.variant)));if(definition)window.dispatchEvent(new CustomEvent('uiloom:event',{detail:Object.freeze({key:definition.key})}));return;}
    if(event.data?.type!=='uiloom:session')return;
    const state = event.data.state;
    if (!state || typeof state !== 'object' || Array.isArray(state)) return;
    const next = Object.fromEntries(definitions.map(t => [t.key, !Object.hasOwn(state,t.key) ? t.default : validValue(t,state[t.key]) ? state[t.key] : values[t.key]]));
    if (definitions.every(t => Object.is(next[t.key],values[t.key]))) return;
    values = Object.freeze(next);
    window.__UILOOM_TWEAKS__ = values;
    window.dispatchEvent(new CustomEvent('uiloom:tweaks',{detail:values}));
  });
}
// Simulates CSS insets inside each renderer; native browser env() is unchanged.
function installDeviceBridge(presets=[],initial=null) {
  const viewport = window.__UILOOM__?.viewport;
  if (!viewport) return;
  const {width,height}=viewport;
  const profile=window.__UILOOM__?.deviceProfile;let originalFont=null,baseFont=16;
  const surface=window.__UILOOM__?.surface??'app';
  const sides=['top','bottom','left','right'];
  function snapshot(safeArea,statusBar,cutout,browserBar,overlayClearanceTop,overlayClearanceBottom,overlayObstructionTop,overlayObstructionBottom,touchSimulation,textScale=100,reduceMotion=false,geometry=viewport,simProfile=profile) {
    return Object.freeze({width:geometry.width,height:geometry.height,safeArea:Object.freeze(safeArea),statusBar,cutout,browserBar,overlayClearanceTop,overlayClearanceBottom,overlayObstructionTop,overlayObstructionBottom,touchSimulation,textScale,reduceMotion,profile:simProfile?.id??null,devicePixelRatio:simProfile?.dpr??window.devicePixelRatio,simulatedPointer:(simProfile?.touch??touchSimulation)?'coarse':'fine',posture:simProfile?.posture??null,hinge:simProfile?.hinge??null});
  }
  let current=initial&&initial.width===width&&initial.height===height?snapshot(initial.safeArea,initial.statusBar,initial.cutout,initial.browserBar,initial.overlayClearanceTop,initial.overlayClearanceBottom,initial.overlayObstructionTop,initial.overlayObstructionBottom,false,100,false):snapshot({top:0,bottom:0,left:0,right:0},false,'none','none',0,0,0,0,false);
  let leadingSpacer=null,terminalSpacer=null;
  function makeSpacer(position){
    const spacer=document.createElement('div');
    spacer.setAttribute(`data-uiloom-${position}-clearance`,'');spacer.setAttribute('aria-hidden','true');
    spacer.style.cssText='all:initial!important;display:block!important;position:static!important;box-sizing:border-box!important;width:1px!important;flex:0 0 auto!important;margin:0!important;padding:0!important;border:0!important;min-height:0!important;visibility:hidden!important;pointer-events:none!important;overflow:hidden!important';
    return spacer;
  }
  function updateOverlayClearance(){
    if(surface!=='web'||!document.body)return;
    const body=document.body,root=document.documentElement;
    const managed=document.querySelector('[data-uiloom-document-root],[data-uiloom-overlay-managed]');
    const bodyStyle=getComputedStyle(body),rootStyle=getComputedStyle(root);
    // Ordinary document scroll only. Explicit/nested scroll layouts consume the variables themselves.
    const normalFlow=!['fixed','absolute'].includes(bodyStyle.position)&&
      (!bodyStyle.display.includes('flex')||bodyStyle.flexDirection==='column')&&!bodyStyle.display.includes('grid')&&
      !['hidden','clip'].includes(bodyStyle.overflowY)&&!['hidden','clip'].includes(rootStyle.overflowY);
    const top=managed||!normalFlow?0:current.overlayClearanceTop,bottom=managed||!normalFlow?0:current.overlayClearanceBottom;
    if(!top){leadingSpacer?.remove();leadingSpacer=null;}
    else{
      leadingSpacer??=makeSpacer('leading');leadingSpacer.style.setProperty('height',`${top}px`,'important');
      if(body.firstElementChild!==leadingSpacer)body.prepend(leadingSpacer);
    }
    if(!bottom){terminalSpacer?.remove();terminalSpacer=null;}
    else{
      terminalSpacer??=makeSpacer('terminal');terminalSpacer.style.setProperty('height',`${bottom}px`,'important');
      if(body.lastElementChild!==terminalSpacer)body.appendChild(terminalSpacer);
    }
  }
  function startOverlayClearance(){
    if(surface!=='web')return;
    updateOverlayClearance();
    // React may declare a nested content root after the bridge's head script has run.
    if(typeof MutationObserver==='function'&&document.body)new MutationObserver(updateOverlayClearance).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-uiloom-document-root','data-uiloom-overlay-managed']});
  }
  function scrollEndAnchor(){
    if(surface!=='web'||!document.body)return null;
    let scroller=document.querySelector('[data-uiloom-document-root]');
    while(scroller&&scroller!==document.body&&scroller!==document.documentElement){
      const overflow=getComputedStyle(scroller).overflowY;
      if(scroller.scrollHeight>scroller.clientHeight+1&&['auto','scroll','overlay'].includes(overflow))break;
      scroller=scroller.parentElement;
    }
    if(!scroller||scroller===document.body||scroller===document.documentElement)scroller=document.scrollingElement??document.documentElement;
    const end=scroller.scrollHeight-scroller.clientHeight;
    return Number.isFinite(end)&&end>1&&Math.abs(end-scroller.scrollTop)<=2?scroller:null;
  }  function apply(next,notify=false) {
    const geometryChanged=notify&&surface==='web'&&(current.overlayClearanceTop!==next.overlayClearanceTop||current.overlayClearanceBottom!==next.overlayClearanceBottom||sides.some(side=>current.safeArea[side]!==next.safeArea[side]));
    const anchored=geometryChanged?scrollEndAnchor():null;
    current=next;
    window.__UILOOM_DEVICE__=current;
    const root=document.documentElement;root.dataset.uiloomPointer=current.simulatedPointer;root.dataset.uiloomReducedMotion=String(current.reduceMotion);root.style.setProperty('--uiloom-device-pixel-ratio',String(current.devicePixelRatio));
    for(const k of ['x','y','width','height']){if(current.hinge)root.style.setProperty('--uiloom-hinge-'+k,current.hinge[k]+'px');else root.style.removeProperty('--uiloom-hinge-'+k);}
    if(notify){if(originalFont===null){originalFont={value:root.style.getPropertyValue('font-size'),priority:root.style.getPropertyPriority('font-size')};baseFont=parseFloat(getComputedStyle(root).fontSize)||16;}if(current.textScale!==100)root.style.setProperty('font-size',baseFont*current.textScale/100+'px','important');else if(originalFont.value)root.style.setProperty('font-size',originalFont.value,originalFont.priority);else root.style.removeProperty('font-size');}
    for (const side of sides) document.documentElement.style.setProperty(`--uiloom-safe-area-${side}`,`${current.safeArea[side]}px`);
    document.documentElement.style.setProperty('--uiloom-overlay-clearance-top',`${current.overlayClearanceTop}px`);
    document.documentElement.style.setProperty('--uiloom-overlay-clearance-bottom',`${current.overlayClearanceBottom}px`);
    document.documentElement.style.setProperty('--uiloom-overlay-obstruction-top',`${current.overlayObstructionTop}px`);
    document.documentElement.style.setProperty('--uiloom-overlay-obstruction-bottom',`${current.overlayObstructionBottom}px`);
    updateOverlayClearance();
    // At an already-reached footer, hold the end when live chrome changes clearance.
    // Force current layout, then notify the scroll observer to reset its baseline AFTER the clamp.
    if(anchored?.isConnected){const end=Math.max(0,anchored.scrollHeight-anchored.clientHeight);if(Math.abs(anchored.scrollTop-end)>1)anchored.scrollTop=end;}
    if (notify) window.dispatchEvent(new CustomEvent('uiloom:device',{detail:current}));
  }
  apply(current);
  if(surface==='web'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startOverlayClearance,{once:true});else startOverlayClearance();}
  window.addEventListener('message',event=>{
    if(window.parent===window||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='uiloom:device')return;
    const d=event.data.device;
    if(!d)return;const simProfile=d.profile?presets.find(p=>p.id===d.profile):profile;if(d.profile&&!simProfile)return;const geometry=d.profile?simProfile:viewport,{width,height}=geometry;
    if(d.width!==width||d.height!==height||typeof d.statusBar!=='boolean'||!['none','notch','island','hole'].includes(d.cutout)||!d.safeArea||typeof d.safeArea!=='object'||Array.isArray(d.safeArea))return;
    const browserBar=d.browserBar??'none';
    if(d.touchSimulation!=null&&typeof d.touchSimulation!=='boolean')return;
    const textScale=[100,125,150,200].includes(d.textScale)?d.textScale:100,reduceMotion=d.reduceMotion===true;
    const touchSimulation=d.touchSimulation===true&&Math.max(width,height)<=1300;
    const overlayClearanceTop=d.overlayClearanceTop??0,overlayClearanceBottom=d.overlayClearanceBottom??0;
    const overlayObstructionTop=d.overlayObstructionTop??0,overlayObstructionBottom=d.overlayObstructionBottom??0;
    if(![overlayClearanceTop,overlayClearanceBottom,overlayObstructionTop,overlayObstructionBottom].every(v=>Number.isFinite(v)&&v>=0&&v<=Math.min(256,height)))return;
    if(!['none','top','bottom'].includes(browserBar)||(surface!=='web'&&browserBar!=='none'))return;
    const safeArea=Object.fromEntries(sides.map(side=>[side,d.safeArea[side]]));
    if(!sides.every(side=>Number.isFinite(safeArea[side])&&safeArea[side]>=0&&safeArea[side]<=Math.min(256,(side==='top'||side==='bottom')?height:width)))return;
    if(safeArea.top+safeArea.bottom>=height||safeArea.left+safeArea.right>=width)return;
    if(current.width===width&&current.height===height&&current.profile===(simProfile?.id??null)&&current.statusBar===d.statusBar&&current.cutout===d.cutout&&current.browserBar===browserBar&&current.overlayClearanceTop===overlayClearanceTop&&current.overlayClearanceBottom===overlayClearanceBottom&&current.overlayObstructionTop===overlayObstructionTop&&current.overlayObstructionBottom===overlayObstructionBottom&&current.touchSimulation===touchSimulation&&current.textScale===textScale&&current.reduceMotion===reduceMotion&&sides.every(side=>current.safeArea[side]===safeArea[side]))return;
    apply(snapshot(safeArea,d.statusBar,d.cutout,browserBar,overlayClearanceTop,overlayClearanceBottom,overlayObstructionTop,overlayObstructionBottom,touchSimulation,textScale,reduceMotion,geometry,simProfile),true);
  });
}
// Optional pointer-to-scroll emulation in live mobile/tablet Prototype only.
function installTouchSimulation(){
  if(window.parent===window)return;
  const attribute='data-uiloom-mouse-drag';
  const excluded='input,textarea,select,[contenteditable]:not([contenteditable="false"]),[draggable="true"],[role="slider"],[role="scrollbar"],video[controls],audio[controls],[data-uiloom-touch-scroll="off"]';
  let gesture=null,suppressUntil=0;
  const active=()=>window.__UILOOM_DEVICE__?.touchSimulation===true;
  const root=()=>document.scrollingElement??document.documentElement;
  function eligible(element,axis,delta){
    if(!element)return false;
    const maximum=axis==='y'?element.scrollHeight-element.clientHeight:element.scrollWidth-element.clientWidth;
    const position=axis==='y'?element.scrollTop:element.scrollLeft;
    if(!Number.isFinite(maximum)||!Number.isFinite(position)||maximum<=1)return false;
    if(element!==root()){
      const style=getComputedStyle(element),overflow=axis==='y'?style.overflowY:style.overflowX;
      if(!['auto','scroll','overlay'].includes(overflow))return false;
    }
    return delta>0?position<maximum-0.5:position>0.5;
  }
  function scrollTarget(start,axis,delta){
    for(let element=start;element&&element!==document.body&&element!==document.documentElement;element=element.parentElement)if(eligible(element,axis,delta))return element;
    const documentRoot=root();return eligible(documentRoot,axis,delta)?documentRoot:null;
  }
  function clear(){
    const previous=gesture;gesture=null;document.documentElement.removeAttribute(attribute);
    if(previous?.captured&&previous.target?.hasPointerCapture?.(previous.id)){
      try{previous.target.releasePointerCapture(previous.id);}catch{}
    }
    return previous;
  }
  function down(event){
    suppressUntil=0;
    if(!active()||event.isTrusted===false||event.pointerType!=='mouse'||event.isPrimary===false||event.button!==0||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
    const target=event.target?.nodeType===1?event.target:event.target?.parentElement;
    if(!target||target.isContentEditable||target.closest(excluded))return;
    clear();gesture={id:event.pointerId,target,startX:event.clientX,startY:event.clientY,lastX:event.clientX,lastY:event.clientY,axis:null,dragged:false,captured:false};
    // Applied before the default mouse action: no text-selection flash while determining tap vs drag.
    document.documentElement.setAttribute(attribute,'');
  }
  function move(event){
    const g=gesture;if(!g||event.pointerId!==g.id||event.isTrusted===false)return;
    if(!active()||!(event.buttons&1)){clear();return;}
    const dx=event.clientX-g.startX,dy=event.clientY-g.startY;
    if(!g.dragged){
      if(Math.hypot(dx,dy)<6)return;
      g.dragged=true;g.axis=Math.abs(dy)>=Math.abs(dx)?'y':'x';
      document.getSelection()?.removeAllRanges();
      try{g.target.setPointerCapture(event.pointerId);g.captured=true;}catch{}
    }
    event.preventDefault();event.stopPropagation();
    const delta=g.axis==='y'?g.lastY-event.clientY:g.lastX-event.clientX;
    g.lastX=event.clientX;g.lastY=event.clientY;
    if(delta!==0){
      const target=scrollTarget(g.target,g.axis,delta);
      if(target){
        const by={left:g.axis==='x'?delta:0,top:g.axis==='y'?delta:0,behavior:'instant'};
        if(typeof target.scrollBy==='function')target.scrollBy(by);else if(g.axis==='y')target.scrollTop+=delta;else target.scrollLeft+=delta;
      }
    }
  }
  function finish(event){
    if(!gesture||event.pointerId!==gesture.id)return;
    const dragged=gesture.dragged;clear();
    if(dragged){event.preventDefault();event.stopPropagation();if(event.type==='pointerup')suppressUntil=performance.now()+600;}
  }
  function click(event){
    if(!suppressUntil||performance.now()>suppressUntil||event.detail===0||event.isTrusted===false||(event.pointerType&&event.pointerType!=='mouse'))return;
    suppressUntil=0;event.preventDefault();event.stopImmediatePropagation();
  }
  function suppressDuringGesture(event){if(gesture&&event.isTrusted!==false)event.preventDefault();}
  const style=document.createElement('style');
  style.textContent=`html[${attribute}],html[${attribute}] * { user-select:none!important;-webkit-user-select:none!important; }`;
  document.head.appendChild(style);
  document.addEventListener('pointerdown',down,true);
  document.addEventListener('pointermove',move,{capture:true,passive:false});
  document.addEventListener('pointerup',finish,true);
  document.addEventListener('pointercancel',finish,true);
  document.addEventListener('lostpointercapture',event=>{if(gesture?.id===event.pointerId)clear();},true);
  document.addEventListener('click',click,true);
  document.addEventListener('selectstart',suppressDuringGesture,true);
  document.addEventListener('dragstart',suppressDuringGesture,true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
  window.addEventListener('blur',clear);
  window.addEventListener('uiloom:device',()=>{if(!active())clear();});
}
// Live web-only scroll observation. No interception, simulated touch or scroll mutations.
function installScrollBridge(){
  if(window.__UILOOM__?.surface!=='web'||window.parent===window)return;
  const root=()=>document.scrollingElement??document.documentElement;
  const rootTarget=target=>target===document||target===window||target===document.documentElement||(target===document.body&&root()===document.body);
  const normalTarget=target=>rootTarget(target)?root():target?.nodeType===1?target:null;
  const metrics=target=>{
    if(!target)return null;
    const height=target.scrollHeight,client=target===root()?(target.clientHeight||window.innerHeight):target.clientHeight;
    if(!Number.isFinite(height)||!Number.isFinite(client)||height<client||height>1e7||client<=0||!Number.isFinite(target.scrollTop))return null;
    return {top:Math.max(0,Math.min(height-client,target.scrollTop)),height,client};
  };
  let selected=null,last=null,pending=null,request=null;
  function report(top,delta){(window.__UILOOM_POST__??((data,origin)=>window.parent.postMessage(data,origin)))({type:'uiloom:scroll',top,delta},location.origin);}
  function baseline(target){selected=target;last=metrics(target);}
  function flush(){
    request=null;const target=pending;pending=null;const now=metrics(target);if(!now)return;
    if(target!==selected||!last||last.height!==now.height||last.client!==now.client){baseline(target);if(now.top<=1)report(now.top,0);return;}
    const delta=now.top-last.top;last=now;
    if(delta!==0)report(now.top,delta);
  }
  function scroll(event){
    if(event.isTrusted===false)return;
    const target=normalTarget(event.target);if(!target||!metrics(target))return;
    pending=target;if(request===null)request=requestAnimationFrame(flush);
  }
  function nearestScroller(element){
    while(element&&element!==document.body&&element!==document.documentElement){
      const m=metrics(element),overflow=getComputedStyle(element).overflowY;
      if(m&&m.height>m.client+1&&['auto','scroll','overlay'].includes(overflow))return element;
      element=element.parentElement;
    }
    return root();
  }
  function preferred(){return nearestScroller(document.querySelector('[data-uiloom-document-root]'));}
  function refreshPreferred(){
    if(!selected||!selected.isConnected||(selected===root()&&preferred()!==selected))baseline(preferred());
  }
  // Capture the intended scroll container before wheel/touch moves it; never prevent default.
  function prime(event){
    if(event.isTrusted===false)return;
    const element=event.target?.nodeType===1?event.target:event.target?.parentElement;
    const target=nearestScroller(element),m=metrics(target);
    if(target!==selected||!last||m?.height!==last.height||m?.client!==last.client)baseline(target);
  }
  function start(){
    baseline(preferred());
    document.addEventListener('scroll',scroll,{capture:true,passive:true});
    for(const type of ['pointerover','wheel','touchstart','pointerdown'])document.addEventListener(type,prime,{capture:true,passive:true});
    if(typeof MutationObserver==='function')new MutationObserver(refreshPreferred).observe(document.documentElement,{subtree:true,childList:true});
    window.addEventListener('resize',()=>{refreshPreferred();if(selected)baseline(selected);});
    window.addEventListener('uiloom:device',()=>{refreshPreferred();if(selected)baseline(selected);});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
}
// Read-only representative CSS background contrast hint for workspace-drawn status icons.
function installStatusToneBridge(){
  const context=window.__UILOOM__;
  if(!context||window.parent===window)return;
  let pending=false,lastTone=null,lastVariant=null,lastTheme=null;
  function color(value){
    if(value==='transparent')return [0,0,0,0];
    const match=/^rgba?\((.*)\)$/i.exec(value??'');if(!match)return null;
    const parts=match[1].split(/[\s,\/]+/).filter(Boolean);if(parts.length<3||parts.length>4)return null;
    const limit=(v,max)=>Math.max(0,Math.min(max,v));
    const channel=v=>limit(v.endsWith('%')?parseFloat(v)*2.55:Number(v),255);
    const rgb=parts.slice(0,3).map(channel),alpha=parts.length===4?limit(parts[3].endsWith('%')?parseFloat(parts[3])/100:Number(parts[3]),1):1;
    return [...rgb,alpha].every(Number.isFinite)?[...rgb,alpha]:null;
  }
  function background(x,y){
    const stack=[...new Set([...(document.elementsFromPoint?.(x,y)??[]),document.body,document.documentElement].filter(Boolean))];
    let remaining=1,rgb=[0,0,0];
    for(const element of stack){
      const style=getComputedStyle(element),c=color(style.backgroundColor);if(!c)continue;
      const opacity=parseFloat(style.opacity),a=c[3]*(Number.isFinite(opacity)?Math.max(0,Math.min(1,opacity)):1);
      for(let i=0;i<3;i++)rgb[i]+=c[i]*a*remaining;
      remaining*=1-a;if(remaining<0.001)break;
    }
    const scheme=getComputedStyle(document.documentElement).colorScheme??'';
    const dark=scheme==='dark'||(scheme.includes('dark')&&!scheme.includes('light'))||(scheme.includes('dark')&&window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    const fallback=dark?18:255;
    return rgb.map(v=>v+remaining*fallback);
  }
  function sample(){
    pending=false;if(window.innerWidth<=0||window.innerHeight<=0)return;
    const device=window.__UILOOM_DEVICE__,top=device?.safeArea?.top??0;
    // Fixed browser chrome reserves content space; sample just inside that visible page instead of its empty margin.
    // A translucent overlay samples the actual page behind the status icons.
    const sampleY=context.surface==='app'?Math.max(8,top/2||24):device?.overlayObstructionTop>0?Math.max(8,Math.min(28,top/2||24)):top>0?top+12:24;
    const y=Math.max(0,Math.min(window.innerHeight-1,sampleY));
    const linear=v=>{const c=v/255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;};
    const luminance=rgb=>0.2126*linear(rgb[0])+0.7152*linear(rgb[1])+0.0722*linear(rgb[2]);
    const samples=[.12,.25,.75,.88].map(f=>luminance(background(Math.max(0,Math.min(window.innerWidth-1,window.innerWidth*f)),y)));
    const tone=samples.reduce((a,b)=>a+b,0)/samples.length>0.179?'dark':'light';
    const activeVariant=window.__UILOOM__?.variant??context.variant,activeTheme=window.__UILOOM__?.theme;
    if(tone!==lastTone||activeVariant!==lastVariant||activeTheme!==lastTheme){lastTone=tone;lastVariant=activeVariant;lastTheme=activeTheme;(window.__UILOOM_POST__??((data,origin)=>window.parent.postMessage(data,origin)))({type:'uiloom:status-tone',tone,screen:context.screen,variant:activeVariant,device:context.device,...(activeTheme&&{theme:activeTheme})},location.origin);}
  }
  function schedule(){if(!pending){pending=true;requestAnimationFrame(sample);}}
  function start(){
    document.addEventListener('scroll',schedule,{capture:true,passive:true});
    document.addEventListener('load',schedule,true);
    for(const type of ['load','resize','uiloom:device','uiloom:tweaks','uiloom:variant'])window.addEventListener(type,schedule);
    if(typeof MutationObserver==='function')new MutationObserver(schedule).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','data-theme','hidden']});
    schedule();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
}
// A dedicated passive frame measures at the logical viewport, never at an expanding artboard height.
function installDocumentMeasureBridge() {
  const context=window.__UILOOM__, viewport=context?.viewport;
  if(context?.surface!=='web'||!viewport||viewport.height>100000||window.parent===window)return;
  const {width,height}=viewport;
  let timer=null,lastHeight=null,resizeObserver;
  const observed=new Set();
  const rootMarker=()=>document.querySelector('[data-uiloom-document-root]');
  function measure() {
    timer=null;
    // Never report if a parent accidentally mounted this probe at the expanded content height.
    if(Math.abs(window.innerWidth-width)>1||Math.abs(window.innerHeight-height)>1)return;
    const doc=document.documentElement,body=document.body,marker=rootMarker(),root=document.getElementById('root');
    let contentHeight=Math.max(height,document.scrollingElement?.scrollHeight??0,doc?.scrollHeight??0,body?.scrollHeight??0,root?.scrollHeight??0);
    if(marker){
      const rect=marker.getBoundingClientRect();
      contentHeight=Math.max(contentHeight,Math.max(0,rect.top+window.scrollY)+Math.max(marker.scrollHeight,rect.height));
    }
    if(!Number.isFinite(contentHeight))return;
    const measured=Math.min(100000,Math.max(height,Math.ceil(contentHeight)));
    if(measured===lastHeight)return;
    lastHeight=measured;
    (window.__UILOOM_POST__??((data,origin)=>window.parent.postMessage(data,origin)))({type:'uiloom:document-size',screen:context.screen,variant:context.variant,device:context.device,...(context.theme&&{theme:context.theme}),width,height:measured},location.origin);
  }
  function schedule(){if(timer===null)timer=setTimeout(measure,90);}
  function syncTargets(){
    if(!resizeObserver)return;
    const targets=new Set([document.documentElement,document.body,document.getElementById('root'),rootMarker(),...(document.body?.children??[])].filter(Boolean));
    for(const old of observed){if(!targets.has(old)){resizeObserver.unobserve(old);observed.delete(old);}}
    for(const target of targets){if(!observed.has(target)){resizeObserver.observe(target);observed.add(target);}}
  }
  function start(){
    if(typeof ResizeObserver==='function'){resizeObserver=new ResizeObserver(schedule);syncTargets();}
    if(typeof MutationObserver==='function')new MutationObserver(()=>{syncTargets();schedule();}).observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','style','hidden','open','src','width','height']});
    document.addEventListener('load',schedule,true);
    window.addEventListener('load',schedule);
    window.addEventListener('resize',schedule);
    document.fonts?.ready.then(schedule).catch(()=>{});
    document.fonts?.addEventListener('loadingdone',schedule);
    schedule();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
}
function json(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

async function body(request, maximum = 256000) {
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json') throw new Error('Expected JSON.');
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > maximum) throw new Error('Request is too large.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks,length).toString('utf8'));
}

export function createServer(directory,{relaunch=null}={}) {
  const root = path.resolve(directory);
  const project = createProject(root);
  const readPreview = renderManifestReader(root);
  let queue = Promise.resolve();
  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      const pathname=decodeURIComponent(url.pathname);
      const allowedHosts = ['127.0.0.1:'+server.address()?.port, 'localhost:'+server.address()?.port];
      if (!allowedHosts.includes(request.headers.host)) return json(response,403,{error:'Loopback host required.'});
      response.setHeader('X-Content-Type-Options','nosniff');
      if(pathname==='/__uiloom/changelog'){
        response.setHeader('Cache-Control','no-store');
        if(request.method!=='GET')return response.writeHead(405).end();
        if(request.headers.origin&&request.headers.origin!=='http://'+request.headers.host)return json(response,403,{error:'Cross-origin changelog access denied.'});
        const file=path.join(here,'..','CHANGELOG.md');
        if((await stat(file)).size>256000)return json(response,413,{error:'Changelog exceeds size limit.'});
        const bytes=await readFile(file);
        if(bytes.length>256000)return json(response,413,{error:'Changelog exceeds size limit.'});
        return json(response,200,{version:(await installedVersion()).installed,markdown:bytes.toString('utf8')});
      }
      if(pathname==='/__uiloom/update-status'||pathname==='/__uiloom/update-relaunch'){
        response.setHeader('Cache-Control','no-store');
        if(request.headers.origin&&request.headers.origin!=='http://'+request.headers.host||request.headers['sec-fetch-site']&&request.headers['sec-fetch-site']!=='same-origin')return json(response,403,{error:'Same-origin update access required.'});
        if(pathname==='/__uiloom/update-status'){
          if(request.method!=='GET')return response.writeHead(405).end();
          return json(response,200,relaunch?await relaunch.status():{available:false,phase:'idle',reason:unsupportedUpdate});
        }
        if(request.method!=='POST')return response.writeHead(405).end();
        if(request.headers.origin!=='http://'+request.headers.host||request.headers['content-type']?.split(';')[0]!=='application/json')return json(response,403,{error:'Same-origin JSON confirmation required.'});
        await requireEditable(root);
        if(!relaunch)return json(response,409,{error:unsupportedUpdate});
        const input=await body(request,1024),listenPort=server.address().port;
        const status=await relaunch.begin(input,{directory:root,port:listenPort,close:async()=>{
          // Stop accepting requests; existing edits and responses finish before handing over.
          await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
          await queue.catch(()=>{});
        },reopen:()=>openServer(root,{relaunch,fresh:true,requestedPort:listenPort})});
        return json(response,202,status);
      }
      if(pathname==='/__uiloom/version'||pathname==='/__uiloom/check-update'){
        response.setHeader('Cache-Control','no-store');
        if(request.headers.origin&&request.headers.origin!=='http://'+request.headers.host)return json(response,403,{error:'Cross-origin version checks are denied.'});
        if(pathname==='/__uiloom/version'){
          if(request.method!=='GET')return response.writeHead(405).end();
          const info=await installedVersion();
          const status=relaunch?await relaunch.status():null;
          return json(response,200,status?.phase==='complete'&&status.previousVersion?{...info,previousVersion:status.previousVersion}:info);
        }
        if(request.method!=='POST')return response.writeHead(405).end();
        if(request.headers['sec-fetch-site']&&request.headers['sec-fetch-site']!=='same-origin')return json(response,403,{error:'Cross-origin update checks are denied.'});
        if(request.headers['content-type']?.split(';')[0]!=='application/json')return json(response,415,{error:'JSON update request required.'});
        const input=await body(request,1024);
        if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length)return json(response,400,{error:'Unexpected update parameters.'});
        const result=await checkInstalledUpdate();
        return json(response,200,relaunch?await relaunch.authorize(result):result);
      }
      if(pathname==='/__uiloom/edit-status'&&request.method==='GET'){
        response.setHeader('Cache-Control','no-store');
        await queue.catch(()=>{});
        return json(response,200,await editStatus(root));
      }
      if (pathname === '/__uiloom/updates' && request.method === 'GET') {
        response.setHeader('Cache-Control', 'no-store');
        return json(response,200,{...await project.updates(Number(url.searchParams.get('since')) || 0),agentEditing:await editStatus(root)});
      }
      if (pathname === '/__uiloom/reload' && request.method === 'POST') {
        if (request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) return json(response,403,{error:'Cross-origin reload is not allowed.'});
        response.setHeader('Cache-Control','no-store');
        return json(response,200,await project.refreshSources());
      }
      if (pathname === '/__uiloom/component-preview') {
        if (request.method !== 'GET') return response.writeHead(405).end();
        if (request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) return response.writeHead(403).end();
        const file=url.searchParams.get('path');
        const component=(await readInventory(root)).components.find(item=>item.path===file);
        if (!component || !await workspaceFile(root,file).catch(()=>null)) return response.writeHead(404).end();
        const fixture=component.fixture;
        if(fixture&&!await workspaceFile(root,fixture).catch(()=>null))return response.writeHead(404).end();
        const headers={'Content-Type':types['.html'],'Cache-Control':'no-store','Content-Security-Policy':"sandbox allow-scripts; frame-ancestors 'self'"};
        try {
          const {compileComponentPreview}=await import('./react/compile.mjs');
          const html=await compileComponentPreview(root,file,fixture);
          return response.writeHead(200,headers).end(html);
        } catch {
          return response.writeHead(200,headers).end('<!doctype html><html lang="en"><title>Preview unavailable</title><body style="margin:0;padding:16px;background:#191f28;color:#eef2f8;font:.875rem/1.5 system-ui"><p role="alert" style="margin:0">Preview could not build. Check imports or provide a component preview file.</p></body></html>');
        }
      }
      if (pathname === '/__uiloom/inventory-preview') {
        if (request.method !== 'GET') return response.writeHead(405).end();
        if (request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) return response.writeHead(403).end();
        const preview=await readInventoryPreview(root,url.searchParams.get('path'));
        return preview ? response.writeHead(200,{'Content-Type':preview.type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store',...(preview.type==='image/svg+xml'&&{'Content-Security-Policy':"sandbox; default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'"})}).end(preview.data) : response.writeHead(404).end();
      }
      if (pathname === '/__uiloom/inventory') {
        response.setHeader('Cache-Control', 'no-store');
        if (request.method !== 'GET') return response.writeHead(405).end();
        if (request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) return json(response,403,{error:'Cross-origin inventory unavailable.'});
        return json(response,200,await readInventory(root));
      }
      if (pathname === '/__uiloom/moodboard') {
        response.setHeader('Cache-Control','no-store');
        if(request.headers.origin && request.headers.origin !== 'http://'+request.headers.host)return json(response,403,{error:'Cross-origin Moodboard access denied.'});
        if(request.method==='GET'){
          await queue.catch(()=>{});const board=await readMoodBoard(root);response.setHeader('ETag',moodBoardTag(board));return json(response,200,board);
        }
        if(request.method!=='PUT')return response.writeHead(405).end();
        const expected=request.headers['if-match'];
        if(expected===undefined&&request.headers.origin)return json(response,428,{error:'Reload Moodboard to get its current revision.'});
        if(request.headers['sec-fetch-site']&&request.headers['sec-fetch-site']!=='same-origin')return json(response,403,{error:'Cross-origin Moodboard edit denied.'});
        if(request.headers['content-type']?.split(';')[0]!=='application/json')return json(response,415,{error:'JSON Moodboard request required.'});
        const input=await body(request,512000);
        const operation=queue.catch(()=>{}).then(async()=>{
          await requireEditable(root);
          const available=new Set((await readInventory(root)).assets.filter(item=>item.preview).map(item=>item.path));
          const current=await readMoodBoard(root);
          if(expected!==undefined&&expected!==moodBoardTag(current)){const error=new Error('Moodboard changed elsewhere. Reload the current references and try again.');error.code='STALE_MOODBOARD';throw error;}
          const existing=new Set(current.cards.map(card=>card.path));
          if(!Array.isArray(input?.cards)||input.cards.some(card=>!available.has(card?.path)&&!existing.has(card?.path)))throw new Error('Moodboard images must reference indexed assets.');
          return writeMoodBoard(root,input,expected);
        });
        queue=operation;
        const board=await operation;response.setHeader('ETag',moodBoardTag(board));return json(response,200,board);
      }
      if(pathname==='/__uiloom/reveal-asset'){
        response.setHeader('Cache-Control','no-store');
        if(request.method!=='POST')return response.writeHead(405).end();
        // This is a local OS side effect, not a generic file-opening service.
        if(request.headers.origin!=='http://'+request.headers.host||
          request.headers['sec-fetch-site']&&request.headers['sec-fetch-site']!=='same-origin')return json(response,403,{error:'Same-origin asset reveal required.'});
        if(request.headers['content-type']?.split(';')[0]!=='application/json')return json(response,415,{error:'JSON asset request required.'});
        const input=await body(request,2048);
        if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==1||typeof input.path!=='string')return json(response,400,{error:'An asset path is required.'});
        return json(response,200,await revealAsset(root,input.path));
      }
      if(pathname==='/__uiloom/delete-asset'){
        response.setHeader('Cache-Control','no-store');
        if(request.method!=='POST')return response.writeHead(405).end();
        if(request.headers.origin!=='http://'+request.headers.host||
          request.headers['sec-fetch-site']&&request.headers['sec-fetch-site']!=='same-origin')return json(response,403,{error:'Same-origin asset deletion required.'});
        if(request.headers['content-type']?.split(';')[0]!=='application/json')return json(response,415,{error:'JSON asset request required.'});
        const input=await body(request,2048);
        if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==2||
          typeof input.path!=='string'||input.confirm!==true)return json(response,400,{error:'Confirm permanent deletion of one asset.'});
        const operation=queue.catch(()=>{}).then(async()=>{await requireEditable(root);return deleteAsset(root,input.path)});
        queue=operation;return json(response,200,await operation);
      }
      if (pathname === '/__uiloom/assets') {
        if(request.method!=='POST')return response.writeHead(405).end();
        if(request.headers.origin && request.headers.origin !== 'http://'+request.headers.host)return json(response,403,{error:'Cross-origin asset edits are not allowed.'});
        if(request.headers['sec-fetch-site']&&request.headers['sec-fetch-site']!=='same-origin')return json(response,403,{error:'Cross-origin asset edits are not allowed.'});
        if(request.headers['content-type']?.split(';')[0]!=='application/json')return json(response,415,{error:'JSON asset request required.'});
        const input=await body(request,Math.ceil(maxAssetBytes/3)*4+4096);
        const operation=queue.catch(()=>{}).then(async()=>{
          await requireEditable(root);
          if(input?.action==='folder')return createAssetFolder(root,input.folder);
          if(input?.action==='upload')return uploadAsset(root,input);
          throw new Error('Unknown asset action.');
        });
        queue=operation;
        return json(response,201,await operation);
      }
      if(pathname==='/__uiloom/feedback'&&request.method==='GET'){
        response.setHeader('Cache-Control','no-store');
        return json(response,200,await feedbackIndex(root));
      }
      if(pathname==='/__uiloom/identity'&&request.method==='GET'){
        const info=await identity(root);return json(response,200,info?{...info,location:path.dirname(root)}:null);
      }
      if (pathname === '/__uiloom/project') {
        response.setHeader('X-UILoom-Workspace', workspaceId(root));
        response.setHeader('Cache-Control', 'no-store');
        if (request.method === 'GET') {
          const {manifest,tag} = await projectSnapshot(root);
          if (tag) response.setHeader('ETag',tag);
          return json(response, manifest ? 200 : 404, manifest ?? { error: 'No UILoom project manifest.' });
        }
        if (request.method !== 'PUT') return response.writeHead(405).end();
        if (request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) return json(response, 403, { error: 'Cross-origin edits are not allowed.' });
        const expected = request.headers['if-none-match']==='*' ? null : request.headers['if-match'];
        if (expected === undefined && request.headers.origin) return json(response,428,{error:'Reload UILoom to get the current project revision.'});
        const input = await body(request, 8_000_000);
        const operation = queue.catch(() => {}).then(async () => {
          await requireEditable(root);
          const info=await identity(root);
          if(info&&typeof input.name==='string'&&input.name.trim()!==info.name&&(await projects()).some(p=>p.id!==info.id&&p.name.toLowerCase()===input.name.trim().toLowerCase()))throw new Error('Project name already exists. Choose a unique name.');
          const manifest = await writeManifest(root, input, expected, ()=>requireEditable(root));
          if(info&&manifest.name!==info.name)await register(root,manifest.name,{explicit:true});
          response.setHeader('ETag',savedTag(manifest));
          await project.refreshManifest();
          return manifest;
        });
        queue = operation;
        return json(response, 200, await operation);
      }
      if (pathname === '/__uiloom/render' && request.method === 'GET') {
        const manifest = await readPreview();
        const match = resolveRender(manifest, url.searchParams.get('screen'), url.searchParams.get('variant'), url.searchParams.get('device'), url.searchParams.get('theme'));
        if (!match) return json(response, 404, {error:'This screen variant is not implemented for that device.'});
        const sourceFile = await workspaceFile(root,match.source);
        if (!sourceFile) return response.writeHead(403).end('Forbidden');
        const page = match.renderer === 'react' ? await project.page(match.source) : await readFile(sourceFile, 'utf8');
        if (!page) return json(response,404,{error:'Preview source is missing.'});
        const passive = url.searchParams.has('__board_preview');
        const entry = !passive ? resolveRouteEntry(manifest,match.context,url.searchParams) : null;
        const context={...match.context,...(!passive&&(match.liveVariants||match.context.theme)&&{allowedVariants:match.allowedVariants}),...(!passive&&match.allowedThemes&&{allowedThemes:match.allowedThemes}),...(!passive&&match.allowedRoutes&&{allowedRoutes:match.allowedRoutes}),...(entry&&{entry})};
        const serialized = JSON.stringify(context).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');
        const parts = match.source.split('/').slice(0,-1).map(encodeURIComponent);
        const base = '/' + (parts.length ? parts.join('/')+'/' : '');
        const navigation = match.renderer === 'html' ? "<script>window.uiloomNavigate=action=>window.parent.postMessage({type:'uiloom:navigate',action},location.origin);</script>" : '';
        const variantBridge=!passive&&match.renderer==='html'&&(match.liveVariants||match.context.theme)?`<script data-uiloom-variant-bridge>(${installVariantBridge.toString()})((next,ack,previous)=>{if(typeof window.uiloomApplyVariant==='function'){const {allowedVariants:_,allowedThemes:__,allowedRoutes:___,...context}=next;if(window.uiloomApplyVariant(context)===false)return false;}else if(next.screen!==previous.screen||next.variant!==previous.variant)return false;ack();});</script>`:'';
        const themeSetup=match.context.theme?`document.documentElement.dataset.uiloomTheme=${JSON.stringify(match.context.theme)};document.documentElement.style.colorScheme=${JSON.stringify(match.context.theme)};`:'';
        const setup = `<base href="${base}"><script>window.__UILOOM__=${serialized};</script>${themeSetup?`<script>${themeSetup}</script>`:''}${navigation}${variantBridge}`;
        const tweakBridge = match.context.tweaks?.length ? `<script data-uiloom-tweak-bridge>(${installTweakBridge.toString()})(${validTweakValue.toString()},${!passive});</script>` : '';
        const defaultDevice=manifest.devices.find(d=>d.id===match.context.device);
        const initialDevice=passive&&match.context.surface==='app'&&defaultDevice?previewDevicePayload(defaultDevice,deviceAppearance(defaultDevice,{},match.context.surface),match.context.surface,null,true):null;
        const deviceBridge = (!passive||match.context.surface==='app') ? `<style>html[data-uiloom-reduced-motion=true] *,html[data-uiloom-reduced-motion=true] *::before,html[data-uiloom-reduced-motion=true] *::after{animation-duration:1ms!important;animation-delay:0ms!important;animation-iteration-count:1!important;transition-duration:1ms!important;transition-delay:0ms!important;scroll-behavior:auto!important}</style><script data-uiloom-device-bridge>(${installDeviceBridge.toString()})(${JSON.stringify(DEVICE_PRESETS)},${JSON.stringify(initialDevice)});</script>` : '';
        const touchBridge = !passive ? `<script data-uiloom-touch-bridge>(${installTouchSimulation.toString()})();</script><script data-uiloom-zoom-guard>if(window.parent!==window)window.addEventListener('wheel',e=>{if(e.ctrlKey)e.preventDefault()},{passive:false,capture:true});</script>` : '';
        const scrollBridge = !passive && match.context.surface === 'web' ? `<script data-uiloom-scroll-bridge>(${installScrollBridge.toString()})();</script>` : '';
        const statusToneBridge = (!passive || (match.context.surface==='app' && initialDevice?.statusBar && !url.searchParams.has('__board_measure'))) ? `<script data-uiloom-status-tone-bridge>(${installStatusToneBridge.toString()})();</script>` : '';
        const measureBridge = passive && url.searchParams.has('__board_measure') && match.context.surface === 'web' ? `<script data-uiloom-document-measure>(${installDocumentMeasureBridge.toString()})();</script>` : '';
        const annotationBridge = passive && !url.searchParams.has('__board_measure') ? `<script data-uiloom-annotation-bridge>(${installAnnotationBridge.toString()})();</script>` : '';
        const freeze = passive ? '<style id="uiloom-preview-freeze">*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}</style>' +
          '<script data-uiloom-preview-bridge>document.addEventListener("contextmenu",event=>event.preventDefault(),{capture:true});window.addEventListener("message",event=>{if(window.parent===window||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=="uiloom:preview-active"||typeof event.data.active!=="boolean")return;const style=document.getElementById("uiloom-preview-freeze");if(style)style.media=event.data.active?"not all":"all";});</script>' : '';
        const html = adaptSafeAreaHTML(page.toString('utf8'));
        const content = /<head(?:\s[^>]*)?>/i.test(html) ? html.replace(/<head(?:\s[^>]*)?>/i, tag=>tag+setup+tweakBridge+deviceBridge+touchBridge+scrollBridge+statusToneBridge+freeze+measureBridge+annotationBridge) : setup+tweakBridge+deviceBridge+touchBridge+scrollBridge+statusToneBridge+freeze+measureBridge+annotationBridge+html;
        response.writeHead(200, {'Content-Type':types['.html'],'Cache-Control':'no-store','Content-Security-Policy':"sandbox allow-scripts; frame-ancestors 'self'"}).end(content);
        return;
      }
      if (pathname.startsWith('/__uiloom/modules/')) {
        const asset = project.asset(pathname);
        if (!asset) return response.writeHead(404).end();
        return response.writeHead(200, {
          'Content-Type': types[path.extname(pathname)], 'Access-Control-Allow-Origin': 'null',
          'Cache-Control': 'private, max-age=31536000, immutable',
        }).end(path.extname(pathname)==='.css'?adaptSafeAreaCSS(Buffer.from(asset).toString('utf8')):asset);
      }
      if (pathname === serverPath && request.method === 'GET') {
        response.setHeader('Cache-Control', 'no-store');
        json(response, 200, { workspace: workspaceId(root), runtime });
        return;
      }
      if (pathname === serverPath && request.method === 'POST') {
        // Browser pages cannot request a restart. The launcher runs locally in Node.
        if (request.headers.origin || request.headers['sec-fetch-site'] ||
            request.headers.host !== `127.0.0.1:${server.address()?.port}` ||
            request.headers['x-uiloom-restart'] !== workspaceId(root)) {
          response.writeHead(403).end();
          return;
        }
        if(relaunch?.busy)return json(response,409,{error:'UILoom is updating. Wait for it to finish.'});
        await queue.catch(() => {});
        server.close();
        response.writeHead(204, { Connection: 'close' }).end();
        return;
      }
      if(request.method!=='GET'&&request.method!=='HEAD')return response.writeHead(405).end();
      const relative=pathname==='/'?'index.html':pathname.slice(1);
      const viewerFiles=new Set(['index.html','uiloom.css','app.bundle.js','uiloom-icon.svg']);
      const extension=path.extname(relative).toLowerCase();
      if(!Object.hasOwn(types,extension)||relative==='uiloom.before-boards.json'||relative==='package-lock.json')return response.writeHead(404).end();
      let file;
      if(viewerFiles.has(relative))file=relative==='uiloom-icon.svg'?path.join(here,'..','assets',relative):path.join(here,'viewer',relative);
      else file=await workspaceFile(root,relative);
      if(!file)return response.writeHead(403).end('Forbidden');
      const content=await readFile(file);
      const headers={'Content-Type':types[extension],'Cache-Control':'no-store'};
      if(!viewerFiles.has(relative)&&['.html','.svg'].includes(extension))headers['Content-Security-Policy']="sandbox allow-scripts; frame-ancestors 'self'";
      response.writeHead(200,headers).end(extension==='.css'&&!viewerFiles.has(relative)?adaptSafeAreaCSS(content.toString('utf8')):content);
    } catch (error) {
      if(error.code==='AGENT_EDITING')return json(response,423,{error:error.message});
      if (error.code === 'STALE_PROJECT') return json(response,412,{error:error.message});
      if (error.code === 'STALE_MOODBOARD') return json(response,412,{error:error.message});
      if (['POST','PUT'].includes(request.method) || request.url.startsWith('/__uiloom/')) json(response, error.code === 'ENOENT' ? 404 : 400, { error: error.message });
      else response.writeHead(error.code === 'ENOENT' ? 404 : 400).end('Not found');
    }
  });
  server.once('listening', () => project.start());
  server.once('close', () => project.close());
  return server;
}

export { portFor };

export async function openServer(directory,{relaunch=null,fresh=false,requestedPort=null,autoPort=false}={}) {
  await mkdir(directory, { recursive: true });
  directory = await realpath(directory);
  await manifestFilename(directory);
  const port = requestedPort??portFor(directory);
  const origin = `http://127.0.0.1:${port}`;
  const serverUrl = origin + serverPath;
  const workspace = workspaceId(directory);
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const server = createServer(directory,{relaunch});
    try {
      server.listen(port, '127.0.0.1');
      await once(server, 'listening');
      return `http://127.0.0.1:${server.address().port}/index.html`;
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
      if(fresh)throw new Error('Port '+port+' is busy; choose another with --port.');
    }

    let status;
    try {
      const response = await fetch(serverUrl, { signal: AbortSignal.timeout(1000) });
      if (response.ok) status = await response.json().catch(() => null);
    } catch (error) {
      if (error.cause?.code === 'ECONNREFUSED' || error.cause?.code === 'ECONNRESET') {
        await delay(50);
        continue;
      }
      if(autoPort)return openServer(directory,{relaunch,requestedPort:0,autoPort:false});
      throw new Error('Port '+port+' is busy; choose another with --port.');
    }
    if (status?.workspace !== workspace || typeof status.runtime !== 'string') {
      if(autoPort)return openServer(directory,{relaunch,requestedPort:0,autoPort:false});
      throw new Error(`Port ${port} is occupied by an older or unrelated server. Stop the previous UILoom task if it owns that port, then reopen the workspace.`);
    }
    if (status.runtime === runtime) return `${origin}/index.html`;

    const restarted = await fetch(serverUrl, {
      method: 'POST',
      headers: { 'x-uiloom-restart': workspace },
      signal: AbortSignal.timeout(1000),
    }).catch((error) => {
      if (error.cause?.code !== 'ECONNREFUSED' && error.cause?.code !== 'ECONNRESET') throw error;
    });
    if (restarted && !restarted.ok) throw new Error(`The server on port ${port} could not be restarted.`);
    await delay(50);
  }
  throw new Error(`Timed out waiting for the server on port ${port} to restart.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length && (args.length !== 2 || args[0] !== '--project')) throw new Error('Usage: node serve.mjs [--project <directory>].');
    console.log(await openServer(args[1]?path.resolve(args[1]):await defaultWorkspace()));
  } catch (error) {
    console.error(`UILoom: ${error.message}`);
    process.exitCode = 1;
  }
}
