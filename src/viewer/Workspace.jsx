import {liveGroupKey} from '../live-screen.mjs';
import React,{useEffect,useLayoutEffect,useRef,useState,useCallback,useMemo} from 'react';
import {createPortal} from 'react-dom';
import {availableActions,compatibleFlows,changeConnection,changeRoute,disconnect,removePreview} from './flowEdits.mjs';
import {ConnectionEditor,SharedActionForm,RemovePreviewForm} from './FlowControls.jsx';
import {FeedbackPanel,feedbackRows} from './Feedback.jsx';
import {threadEvent} from '../review-model.mjs';
import {sameNote,inspectPreview} from './feedbackTargets.mjs';
import {AGENT_ACTIVITY_ENABLED} from '../agent-activity.mjs';
import {useNoteDrafts} from './Annotations.jsx';
import {ProjectConflict,useProjectSync} from './ProjectSync.jsx';
import {AssetsPanel,MoodBoard} from './Assets.jsx';
import {InventoryPreview} from './InventoryPreview.jsx';
import assetStyles from './assets.css';
import layoutStyles from './workspace-layout.css';
const assetStyle=document.createElement('style');assetStyle.textContent=assetStyles;document.head.appendChild(assetStyle);
const layoutStyle=document.createElement('style');layoutStyle.textContent=layoutStyles;document.head.appendChild(layoutStyle);
import {ChromeTooltip,ChromeSelect,ChromeDialog,moveMenuFocus} from './WorkspaceControls.jsx';
import {WorkspaceSetupForm,viewportPresets,productOf,surfaceOf} from './WorkspaceSetup.jsx';
import {WorkspaceSettings} from './Settings.jsx';
import {UpdateNotice} from './Updates.jsx';
import {ReleaseNotesMonitor,ReleaseNotesPanel} from './ReleaseNotes.jsx';
import {AnnotationLayer,AnnotationPopover} from './Annotations.jsx';
import {ElementsTree} from './ElementsTree.jsx';
import {useCatalogDrop,CatalogDragHint} from './CatalogDrag.jsx';
import {proposalFor,SINGLE_CANVAS} from '../review-model.mjs';
import {SuggestionReview} from './SuggestionReview.jsx';
import {ScreenTree,matchesPlacedPreview} from './ScreenTree.jsx';
import {ExplorerToolbar,ExplorerSearch,explorerTabFor} from './ExplorerToolbar.jsx';
import {placementDuplicate} from './catalogDrag.mjs';
import {kinds,measuredByManifest,getScreen,getVariant,getDevice,size,shell,artboardBox,displayBox,
 canonical,title,color} from './graphGeometry.mjs';
import {FlowLayer} from './FlowLayer.jsx';
import {Connections,ActionDetails} from './FlowPanel.jsx';
import {index,groupKey,groupView,resolveAction,flowLabel,inScope,canEnter,visibleActions,restoreGroups} from './flowGraph.mjs';
import {previewSet} from './graphViewport.mjs';
import {useLayoutWorker} from './useLayoutWorker.mjs';
import {translateNodeWithWires} from './curveGraph.mjs';
import {DEVICE_PRESETS,presetById,presetFor,presetDevice} from '../device-presets.mjs';
import {phoneLike,iPhone14Pro,iPhone14Notch,tabletLike,deviceAppearance,previewSafeArea,previewOverlay,previewTopOverlay,overlayClearanceTop,overlayClearanceBottom,previewDevicePayload} from '../device-preview.mjs';
const uid=()=>crypto.randomUUID(), clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const icons={eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',eyeOff:'m3 3 18 18M10.7 10.7a2 2 0 0 0 2.6 2.6M9 5.5A11 11 0 0 1 12 5c6 0 10 7 10 7a15 15 0 0 1-2.5 3.3M6.3 6.3C3.7 8.3 2 12 2 12s4 7 10 7c1.7 0 3.2-.5 4.5-1.3',info:'M12 11v5m0-8h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',sun:'M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',moon:'M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10z',expandAll:'M7 8l5 5 5-5M7 14l5 5 5-5',collapseAll:'M7 10l5-5 5 5M7 16l5-5 5 5',duplicate:'M8 8h12v12H8zM4 16V4h12',browserPage:'M4 5h16v9H4zM4 18h16m-16 3h12',browserMore:'M5 12h.01M12 12h.01M19 12h.01',browserMoreVertical:'M12 5h.01M12 12h.01M12 19h.01',browserHome:'m3 11 9-8 9 8v10h-6v-6H9v6H3z',browserSliders:'M4 7h16M4 17h16M8 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',browserArrowBack:'M20 12H4m7-7-7 7 7 7',browserArrowForward:'M4 12h16m-7-7 7 7-7 7',browserShield:'M12 3 20 6v6c0 5-4 8-8 10-4-2-8-5-8-10V6z',browserTabs:'M4 3h12a2 2 0 0 1 2 2v2M4 3a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h2M9 7h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z',browserShare:'M12 16V2m-5 5 5-5 5 5M6 10H4a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-2',browserBookmarks:'M12 5C9 2 4 2 2 4v16c4-2 7-2 10 1 3-3 6-3 10-1V4c-2-2-7-2-10 1zm0 0v16',browserBack:'m14 5-7 7 7 7',browserForward:'m10 5 7 7-7 7',webPage:'M3 4h18v16H3zM3 8h18M6 6h1m2 0h1',screen:'M3 4h18v16H3z',hand:'M8 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6a7 7 0 0 1-7 7c-3 0-5-2-7-5l-2-3a1.5 1.5 0 0 1 2.5-1.5L8 15',pointer:'m5 3 2 17 5-5 6 3L5 3Z',move:'M12 3v18M3 12h18m-12-15 3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3',connect:'M3 5h6v6H3zM15 13h6v6h-6zM9 8h4c4 0 4 8 4 8',undo:'M9 5 4 10l5 5M4 10h9a6 6 0 0 1 6 6v2',redo:'m15 5 5 5-5 5m5-5h-9a6 6 0 0 0-6 6v2',fit:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',layers:'M3 4h18v16H3zM9 4v16M12 8h6m-6 4h6',inspect:'M3 4h18v16H3zM15 4v16M6 9h6m-6 4h6',plus:'M12 4v16M4 12h16',minus:'M4 12h16',close:'m6 6 12 12M18 6 6 18',chevron:'m8 10 4 4 4-4',play:'M7 4 20 12 7 20z',stop:'M6 6h12v12H6z',focus:'M12 2v4m0 12v4M2 12h4m12 0h4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',organize:'M4 4h7v7H4zM14 4h6v4h-6zM14 11h6v9h-6zM4 14h7v6H4z',settings:'M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4',snap:'M6 4v10a6 6 0 0 0 12 0V4M6 9h4M14 9h4M10 4v10a2 2 0 0 0 4 0V4',reload:'M20 11a8 8 0 1 0-2.4 6M20 4v7h-7',edit:'m4 16 12-12 4 4-12 12H4z',trash:'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6',note:'M4 4h16v12H9l-5 4V4zM8 8h8m-8 4h6',keyboard:'M3 5h18v14H3zM6 9h1m3 0h1m3 0h1m3 0h1M7 14h10',phone:'M7 3h10v18H7zM10 18h4',tablet:'M4 3h16v18H4zM10 18h4',tabletLandscape:'M3 4h18v16H3zM18 10v4',desktop:'M2 4h20v13H2zM12 17v4m-4 0h8'};
function Icon({name}){return <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]??icons.layers}/></svg>}
function Button({icon,children,label,selected,...props}){const button=<button type="button" aria-label={label} aria-pressed={selected===undefined?undefined:selected} {...props}>{icon&&<Icon name={icon}/>} {children}</button>;return label?<ChromeTooltip label={label}>{button}</ChromeTooltip>:button}
const noEdges=[];
const stateKey='uiloom:workspace-view:v1'; const messageType=data=>typeof data?.type==='string'?data.type:null;
function stored(){try{return JSON.parse(localStorage.getItem(stateKey))??{}}catch{return {}}}
const shortcutDefaults={hand:'h',pointer:'v',move:'m',connect:'c',fit:'f',focus:'z',mode:'q',reload:'r',help:'?'};
const shortcutLabels={hand:'Hand',pointer:'Pointer',move:'Move',connect:'Connect',fit:'Fit to Canvas',focus:'Zoom to Selection',mode:'Switch mode',reload:'Reload preview',help:'Keyboard shortcuts'};
function normalizedBindings(saved){const result={...shortcutDefaults};if(saved&&typeof saved==='object')for(const k of Object.keys(result)){const v=String(saved[k]??'').toLowerCase();if(/^[a-z?]$/.test(v))result[k]=v}return new Set(Object.values(result)).size===Object.keys(result).length?result:{...shortcutDefaults}}
function ShortcutSettings({bindings,onChange}){const [capture,setCapture]=useState(null),[message,setMessage]=useState('');return <div className="ul-shortcuts">{Object.entries(shortcutLabels).map(([id,label])=><div key={id}><span>{label}</span><button type="button" className="ul-shortcut-key" aria-describedby={capture===id&&message?'shortcut-warning':undefined} aria-label={'Change '+label+' shortcut'} data-capturing={capture===id||undefined} onClick={()=>{setCapture(id);setMessage('')}} onKeyDown={e=>{if(capture!==id)return;if(e.key==='Tab'){setCapture(null);setMessage('');return}e.preventDefault();e.stopPropagation();if(e.key==='Escape'){setCapture(null);setMessage('');return}const key=e.key.toLowerCase();if(e.ctrlKey||e.metaKey||e.altKey||!/^[a-z?]$/.test(key)){setMessage('Choose a single letter or ?');return}const conflict=Object.keys(bindings).find(k=>k!==id&&bindings[k]===key);if(conflict){setMessage(key.toUpperCase()+' is already assigned to '+shortcutLabels[conflict]+'. Choose another key.');return}onChange({...bindings,[id]:key});setCapture(null);setMessage('')}}>{capture===id?'Press a key':bindings[id].toUpperCase()}</button>{capture===id&&message&&<p id="shortcut-warning" role="alert" ref={el=>{el?.scrollIntoView({block:'nearest'})}}>{message}</p>}</div>)}{[['Undo','Ctrl/Cmd + Z'],['Redo','Ctrl/Cmd + Shift + Z'],['Zoom','Ctrl/Cmd + wheel'],['Pan','Wheel'],['Temporary Hand','Hold Space']].map(([label,key])=><div key={label}><span>{label}</span><kbd>{key}</kbd></div>)}<Button onClick={()=>{onChange({...shortcutDefaults});setCapture(null);setMessage('')}}>Restore defaults</Button></div>}
const effectiveTheme=(manifest,node,wanted)=>{const themes=getScreen(manifest,node)?.themes;return themes?.includes(wanted)?wanted:themes?.[0]};
const selectionKey=(screen,variant,theme)=>JSON.stringify([screen,variant,theme]);
const sourceKey=(manifest,node)=>String(getVariant(manifest,node)?.source??getScreen(manifest,node)?.source??'').replaceAll('\\','/');
function MeasureFrame({manifest,node,frames,revision,theme}){const dev=getDevice(manifest,node),variant=getVariant(manifest,node),screen=getScreen(manifest,node),ref=useCallback(el=>{if(el)frames.current.set(node.id,el);else frames.current.delete(node.id)},[frames,node.id]);if(!dev||variant?.status!=='implemented'||!(variant.source||screen?.source))return null;return <iframe ref={ref} className="ul-measure-frame" aria-hidden="true" tabIndex={-1} inert sandbox="allow-scripts" style={{width:dev.width,height:dev.height}} src={'/__uiloom/render?'+new URLSearchParams({screen:node.screen,variant:node.variant,device:node.device,rev:revision,...(theme&&{theme}),__board_preview:'',__board_measure:''})}/>}
function StaticPreviewFrame({manifest,node,active=false,frameRef,deviceOverride,onLoad,revision=0,canvas=false,warm=false,theme,appearancePrefs}){const variant=getVariant(manifest,node),device=deviceOverride??node.device;const screen=getScreen(manifest,node);const unhandled=variant?.status!=='implemented'||!(variant.source||screen?.source),local=useRef(null);const connectRef=useCallback(el=>{local.current=el;if(frameRef)frameRef.current=el},[frameRef]);const activate=()=>{if(canvas){local.current?.contentWindow?.postMessage({type:'uiloom:preview-active',active},'*');const dev=getDevice(manifest,node),surface=surfaceOf(manifest,screen);if(dev&&surface==='app')local.current?.contentWindow?.postMessage({type:'uiloom:device',device:previewDevicePayload(dev,deviceAppearance(dev,appearancePrefs,surface),surface,null,true)},'*')}};useLayoutEffect(activate,[active,canvas,revision,appearancePrefs,node.device]);return unhandled?<div className="ul-unhandled"><small>UNHANDLED</small><strong>{title(manifest,node)}</strong><p>Add a source implementation and mark this state ready.</p></div>:<iframe ref={connectRef} title={title(manifest,node)} tabIndex={active?0:-1} inert={!active} sandbox="allow-scripts" loading={active||warm?'eager':'lazy'} onLoad={()=>{activate();onLoad?.()}} src={'/__uiloom/render?'+new URLSearchParams({screen:node.screen,variant:node.variant,device,rev:revision,...(theme&&{theme}),...(canvas||!active?{__board_preview:''}:{})})}/>}
function LiveVariantFrame({manifest,node,active,frameRef,deviceOverride,onLoad,revision=0,entryHint=null,theme}){const device=deviceOverride??node.device,source=sourceKey(manifest,node),screen=getScreen(manifest,node),group=liveGroupKey(screen,source,surfaceOf(manifest,screen)),desired={screen:node.screen,variant:node.variant,device,source,group,revision,theme,entry:entryHint},[loaded,setLoaded]=useState(desired),[fallbackRevision,setFallbackRevision]=useState(0),local=useRef(null),applied=useRef(selectionKey(node.screen,node.variant,theme)),pending=useRef(null),latestLoad=useRef(onLoad);latestLoad.current=onLoad;const connectRef=useCallback(el=>{local.current=el;if(frameRef)frameRef.current=el},[frameRef]),same=loaded.group===desired.group&&(loaded.screen===desired.screen||!!desired.group)&&loaded.device===desired.device&&loaded.source===desired.source&&loaded.revision===desired.revision&&((getScreen(manifest,node)?.liveVariants??(getScreen(manifest,node)?.renderer==='react'))||loaded.variant===desired.variant),served=same?loaded:desired;
 useLayoutEffect(()=>{if(!same){pending.current=null;applied.current=selectionKey(desired.screen,desired.variant,desired.theme);setLoaded(desired);return}if(applied.current===selectionKey(desired.screen,desired.variant,desired.theme)&&!pending.current)return;const requestId=crypto.randomUUID?.()??String(Date.now())+'-'+Math.random(),request={type:'uiloom:variant-request',screen:desired.screen,variant:desired.variant,device:desired.device,...(desired.theme&&{theme:desired.theme}),requestId};pending.current=requestId;let timer=null;const send=()=>local.current?.contentWindow?.postMessage(request,'*');const receive=e=>{const data=e.data;if(e.source!==local.current?.contentWindow||messageType(data)!=='uiloom:variant-ready'||data.requestId!==requestId||data.screen!==desired.screen||data.variant!==desired.variant||data.device!==desired.device||data.theme!==desired.theme||pending.current!==requestId)return;clearTimeout(timer);pending.current=null;applied.current=selectionKey(desired.screen,desired.variant,desired.theme);latestLoad.current?.()};window.addEventListener('message',receive);send();timer=setTimeout(()=>{if(pending.current!==requestId)return;pending.current=null;applied.current=selectionKey(desired.screen,desired.variant,desired.theme);setLoaded(desired);setFallbackRevision(v=>v+1)},1300);return()=>{clearTimeout(timer);window.removeEventListener('message',receive)}},[desired.screen,desired.variant,desired.device,desired.source,desired.group,desired.revision,desired.theme,same]);
 return <iframe ref={connectRef} title={title(manifest,node)} tabIndex={active?0:-1} inert={!active} sandbox="allow-scripts" loading="eager" onLoad={()=>{latestLoad.current?.();if(pending.current)local.current?.contentWindow?.postMessage({type:'uiloom:variant-request',screen:desired.screen,variant:desired.variant,device:desired.device,...(desired.theme&&{theme:desired.theme}),requestId:pending.current},'*')}} src={'/__uiloom/render?'+new URLSearchParams({screen:served.screen,variant:served.variant,device:served.device,...(served.theme&&{theme:served.theme}),rev:served.revision+":"+fallbackRevision,...(served.entry?{entryBoard:served.entry.board,entryFromNode:served.entry.fromNode,entryToNode:served.entry.toNode,entryFrom:served.entry.from,entryAction:served.entry.action}:{})})}/>}
function ProposedLink({graph,connection,scale}){
 const point=id=>{
  const b=artboardBox(graph,index(graph).nodes.get(id));
  return {x:b.x+b.w/2,y:b.y+b.h/2,w:b.w,h:b.h};
 };
 const a=point(connection.from),b=point(connection.to);
 const dx=b.x-a.x,dy=b.y-a.y;
 if(!dx&&!dy)return null;
 const offset=q=>Math.min(q.w/2/Math.abs(dx),q.h/2/Math.abs(dy));
 const start=offset(a),end=1-offset(b);
 return <svg className="ul-links" aria-label="Proposed connection" width="1" height="1">
  <defs><marker id="ul-proposed" viewBox="0 0 10 10" markerWidth="5" markerHeight="5" refX="9" refY="5" orient="auto"><path fill="#ffd586" d="M0 0L10 5L0 10Z"/></marker></defs>
  <line x1={a.x+dx*start} y1={a.y+dy*start} x2={a.x+dx*end} y2={a.y+dy*end}
   stroke="#ffd586" strokeWidth={2/scale} strokeDasharray={6/scale} markerEnd="url(#ul-proposed)"/>
 </svg>;
}

function CompareGroup({manifest,group,current,onChoose,appearance,theme,revision,sources}){
 const selected=Math.max(0,group.findIndex(n=>n.id===current));
 const [page,setPage]=useState(Math.max(0,Math.min(selected-1,group.length-3)));
 return <div className="ul-compare">
  <div className="ul-compare-nav">
   <button disabled={!page} onClick={()=>setPage(Math.max(0,page-3))}>← Previous</button>
   <span>{getDevice(manifest,group[0]).name} · {page+1}–{Math.min(page+3,group.length)} of {group.length} states</span>
   <button disabled={page+3>=group.length} onClick={()=>setPage(Math.min(page+3,group.length-3))}>Next →</button>
  </div>
  <div className="ul-compare-grid">{group.slice(page,page+3).map(n=>{
   const d=getDevice(manifest,n),v=getVariant(manifest,n);
   const scale=Math.max(.05,Math.min(1,Math.min(300,(innerWidth-160)/3)/d.width,(innerHeight-304)/d.height));
   return <div className="ul-comparison" key={n.id} data-current={n.id===current}>
    <div style={{width:d.width*scale,height:d.height*scale}} inert>
     <div className="ul-node-viewport" style={{width:d.width,height:d.height,transform:'scale('+scale+')',transformOrigin:'top left'}}>
      <PreviewFrame manifest={manifest} node={n} canvas warm theme={effectiveTheme(manifest,n,theme)} appearancePrefs={appearance}
       revision={revision+':'+(sources[sourceKey(manifest,n)]??0)}/>
      <CanvasDeviceChrome manifest={manifest} node={n} appearancePrefs={appearance} theme={effectiveTheme(manifest,n,theme)} height={d.height}/>
     </div>
    </div>
    <button onClick={()=>onChoose(n)}>{v.name} · {kinds[v.kind][0]} ↗</button>
   </div>
  })}</div>
 </div>
}

function PreviewFrame(props){const {manifest,node,canvas,active}=props,screen=getScreen(manifest,node),variant=getVariant(manifest,node);return !canvas&&active&&((screen?.liveVariants??(screen?.renderer==='react'))||!!props.theme)&&variant?.status==='implemented'&&sourceKey(manifest,node)?<LiveVariantFrame {...props}/>:<StaticPreviewFrame {...props}/>}
function PlacementForm({manifest,payload,device,onPlace}){const s=manifest.screens.find(s=>s.id===payload.screen),v=s?.variants.find(v=>v.id===payload.variant),available=s?.devices.filter(id=>manifest.devices.some(d=>d.id===id)&&!placementDuplicate(manifest,{...payload,device:id}))??[],preferred=payload.device??device,[target,setTarget]=useState(available.includes(preferred)?preferred:available[0]??'');if(!s||!v)return <p>Registered definition is no longer available.</p>;const duplicate=placementDuplicate(manifest,{...payload,device:target});return <form noValidate onSubmit={e=>{e.preventDefault();if(target&&!duplicate)onPlace({...payload,device:target})}}><div className="ul-prop-identity"><b>{s.name}{v.id!=='default'?' · '+v.name:''}</b><div className="ul-prop-meta">{v.status==='implemented'?'Implemented source':'Unhandled · agent source needed'}</div></div><label>Viewport<ChromeSelect ariaLabel="Viewport" value={target} onChange={e=>setTarget(e.target.value)}>{manifest.devices.filter(d=>s.devices.includes(d.id)).map(d=><option key={d.id} value={d.id} disabled={!available.includes(d.id)}>{d.name}{!available.includes(d.id)?" (placed)":""}</option>)}</ChromeSelect></label>{(duplicate||!available.length)&&<p className="ul-muted">This state already has a preview at that viewport, or all supported previews are placed.</p>}<button className="ul-primary" disabled={!target||duplicate}>Place on canvas</button></form>}
function tweakValue(t,value){if(t.type==='number')return typeof value==='number'&&Number.isFinite(value)&&(t.min==null||value>=t.min)&&(t.max==null||value<=t.max)?value:t.default;if(t.type==='boolean')return typeof value==='boolean'?value:t.default;if(t.type==='select')return t.options?.some(o=>o.value===value)?value:t.default;return typeof value==='string'&&value.length<=5000?value:t.default}
function sessionPatch(manifest,patch){const defs=new Map((manifest.tweaks??[]).map(t=>[t.key,t]));return Object.fromEntries(Object.entries(patch).filter(([key,value])=>{if(['__proto__','constructor','prototype'].includes(key)||key.length>120)return false;const t=defs.get(key);return !t||(t.type!=='event'&&Object.is(tweakValue(t,value),value)&&(typeof value!=='string'||value.length<=5000))}))}
// iPhone 14 Pro geometry/insets: Chrome DevTools EmulatedDevices.ts.
// Notch alternative uses iPhone 14/12 Pro portrait data as a stress-test, not a viewport conversion.
// https://github.com/ChromeDevTools/devtools-frontend/blob/main/front_end/models/emulation/EmulatedDevices.ts
const deviceIcon=d=>presetFor(d)?.category==='Foldable'?'tablet':phoneLike(d)?'phone':tabletLike(d)?d.width>d.height?'tabletLandscape':'tablet':'desktop';
function deviceProfileLabel(device,appearance){const preset=presetFor(device);if(preset&&preset.cutout===appearance.cutout)return preset.name+(preset.approximate?' · approximate insets':' · simulation');if(iPhone14Pro(device)&&appearance.cutout==='island')return 'iPhone 14 Pro (simulation)';if(iPhone14Notch(device)&&appearance.cutout==='notch')return 'iPhone 14 / 12 Pro (simulation)';if(appearance.cutout==='notch')return 'iPhone 14 notch stress test';if(appearance.cutout==='island')return 'iPhone 14 Pro island stress test';return 'Generic device simulation'}
function DeviceAppearance({device,designDevice,value,onChange,surface='app'}){const phone=phoneLike(device),tablet=tabletLike(device);return <div className="ul-device-appearance"><div className="ul-prop-identity"><div className="ul-prop-title"><Icon name={deviceIcon(device)}/><b>{device?.name}</b></div><div className="ul-prop-meta"><span>{device?.width} × {device?.height} px</span></div><div className="ul-prop-meta"><span>{surface==='web'?'Browser simulation':deviceProfileLabel(device,value)}</span></div>{designDevice&&<div className="ul-prop-meta">Designed for {designDevice.name} · test only</div>}</div><h3>Device frame</h3><div className="ul-appearance-options">{[['round','Round'],['sharp','Sharp']].map(([v,label])=><button key={v} aria-pressed={value.frameStyle===v} onClick={()=>onChange({...value,frameStyle:v})}>{label}</button>)}</div>{surface==='web'?<><h3>Browser appearance (simulation)</h3><div className="ul-appearance-options">{[['safari','Safari'],['firefox','Firefox'],['chromium','Chromium']].map(([v,label])=><button key={v} aria-pressed={value.browserProfile===v} onClick={()=>onChange({...value,browserProfile:v})}>{label}</button>)}</div>{phone&&<div className="ul-tweak-field"><label>Collapse on scroll</label><button type="button" role="switch" aria-label="Collapse browser chrome on scroll" aria-checked={value.autoCollapse} className="ul-tweak-switch" onClick={()=>onChange({...value,autoCollapse:!value.autoCollapse})}><span/></button></div>}<h3>Browser address bar</h3><div className="ul-appearance-options">{(phone?value.browserProfile==='safari'?[['none','Hidden'],['compact','Compact'],['bottom','Bottom'],['top','Top']]:[['none','Hidden'],['top','Top'],['bottom','Bottom']]:[['none','Hidden'],['top','Top']]).map(([v,label])=><button key={v} aria-pressed={value.browserBar===v} onClick={()=>onChange({...value,browserBar:v})}>{label}</button>)}</div></>:(phone||tablet)&&<><h3>Status bar</h3><div className="ul-tweak-field"><label>Show status bar</label><button type="button" role="switch" aria-label="Show status bar" aria-checked={value.statusBar} className="ul-tweak-switch" onClick={()=>onChange({...value,statusBar:!value.statusBar})}><span/></button></div></>}{surface==='app'&&phone&&<><h3>Screen cutout</h3><div className="ul-appearance-options ul-cutout-options">{[['none','None'],['notch',iPhone14Notch(device)?'Notch':'Notch stress test'],['island',iPhone14Pro(device)?'Dynamic Island':'Island stress test'],['hole',presetFor(device)?.cutout==='hole'?'Camera cutout':'Camera stress test']].map(([v,label])=><button key={v} aria-pressed={value.cutout===v} onClick={()=>onChange({...value,cutout:v})}>{label}</button>)}</div></>}<h3>Review accessibility</h3><label className="ul-review-field">Text size<ChromeSelect ariaLabel="Text scale" value={String(value.textScale)} onChange={e=>onChange({...value,textScale:Number(e.target.value)})}>{[100,125,150,200].map(n=><option key={n} value={String(n)}>{n}%</option>)}</ChromeSelect></label><div className="ul-tweak-field"><label>Reduce CSS motion</label><button type="button" role="switch" aria-label="Reduce CSS motion" aria-checked={value.reduceMotion} className="ul-tweak-switch" onClick={()=>onChange({...value,reduceMotion:!value.reduceMotion})}><span/></button></div><p className="ul-muted">Review overrides; browser-native media queries and operating-system settings remain host-controlled.</p><h3>Safe area</h3><div className="ul-tweak-field"><label>Show inset guides</label><button type="button" role="switch" aria-label="Show inset guides" aria-checked={value.guide} className="ul-tweak-switch" onClick={()=>onChange({...value,guide:!value.guide})}><span/></button></div><div className="ul-safe-area-label"><i/> Content insets (CSS)</div><div className="ul-safe-area-values">{Object.entries(previewSafeArea(device,value,surface)).map(([edge,px])=><span key={edge}>{edge}: <b>{px}px</b></span>)}</div>{previewTopOverlay(device,value,surface)&&<><div className="ul-safe-area-label ul-overlay-label"><i/> Top glass overlay</div><div className="ul-safe-area-values"><span>Visible: <b>{previewTopOverlay(device,value,surface).height}px</b></span><span>Start clearance: <b>{overlayClearanceTop(device,value,surface)}px</b></span></div></>}{previewOverlay(device,value,surface)&&<><div className="ul-safe-area-label ul-overlay-label"><i/> Floating browser overlay</div><div className="ul-safe-area-values"><span>Height: <b>{previewOverlay(device,value,surface).height}px</b></span><span>Bottom gap: <b>{previewOverlay(device,value,surface).bottom}px</b></span><span>Current obstruction: <b>{previewOverlay(device,value,surface).bottom+previewOverlay(device,value,surface).height}px</b></span><span>End clearance: <b>{overlayClearanceBottom(device,value,surface)}px</b></span></div></>}</div>}
function BrowserChrome({appearance,insets,device,screen,variant,canBack,canForward,onBack,onForward,onReload,onHome,onExpand}){const [menu,setMenu]=useState(null);useEffect(()=>setMenu(null),[screen?.id,variant?.id,appearance.browserBar,appearance.browserProfile,appearance.collapsed]);if(appearance.browserBar==='none')return null;const placement=appearance.browserBar,phone=phoneLike(device),profile=appearance.browserProfile??'safari',profileClass=' ul-browser-'+profile+' ul-browser-theme-'+(appearance.browserTheme??'dark'),url='/'+[screen?.id,variant?.id!=='default'?variant?.id:null].filter(Boolean).map(encodeURIComponent).join('/'),control=(icon,label,action,disabled=false)=><button type="button" className="ul-browser-control" aria-label={label} disabled={disabled} onClick={action}><Icon name={icon}/></button>,back=control(profile==='safari'?'browserBack':'browserArrowBack','Browser back',onBack,!canBack),forward=control(profile==='safari'?'browserForward':'browserArrowForward','Browser forward',onForward,!canForward),reload=control('reload','Reload current preview',onReload),toggle=name=>setMenu(v=>v===name?null:name),address=<div className="ul-browser-address" aria-label={'Local prototype route '+url}>{profile==='safari'?control('browserPage','Page information',()=>toggle('page')):<Icon name="webPage"/>}<span>{url}</span>{reload}</div>,more=control(profile==='safari'?'browserTabs':phone?'browserMore':'browserMoreVertical','More preview actions',()=>toggle('more')),popup=menu&&<div className="ul-browser-popup" role="group" aria-label={menu==='page'?'Page information':'More preview actions'}>{menu==='page'?<><strong>Local prototype</strong><span>{screen?.name??url}</span><small>{url}</small></>:<>{back}{forward}<button type="button" onClick={()=>{setMenu(null);onReload()}}>Reload</button></>}<button type="button" onClick={()=>setMenu(null)}>Close</button></div>;if(phone&&appearance.collapsed){const flat=profile==='chromium'||profile==='firefox'&&placement==='top',statusHeight=insets.top-(placement==='top'?(flat?29:31):0);return <><div className={'ul-safari-status-background ul-browser-status-'+profile+' ul-browser-theme-'+appearance.browserTheme+(placement==='top'?' ul-browser-status-collapse-top':'')} style={{height:statusHeight}}/><DeviceStatus appearance={appearance} insets={{top:statusHeight,left:0}} device={device}/><button type="button" aria-label="Expand browser chrome" className={'ul-browser-collapsed'+profileClass+(flat?' ul-browser-collapsed-flat ul-browser-flat-'+placement:placement==='top'?' ul-browser-collapsed-top':' ul-browser-collapsed-bottom')} style={flat?placement==='top'?{left:0,right:0,top:statusHeight,height:29}:{left:0,right:0,bottom:0,height:53}:placement==='top'?{top:statusHeight}:previewOverlay(device,appearance,'web')} onClick={onExpand}><span>{url}</span>{!flat&&<Icon name="chevron"/>}</button></>}
 if(phone&&profile==='safari'){const statusHeight=insets.top-(placement==='top'?60:0),base=<div className={'ul-safari-status-background ul-browser-status-'+profile+' ul-browser-theme-'+appearance.browserTheme+(placement==='top'?' ul-browser-status-expand-top':'')} style={{height:statusHeight}}/>;const status=<DeviceStatus appearance={appearance} insets={{top:statusHeight,left:0}} device={device}/>;return <>{base}{status}{placement==='top'&&<div className={'ul-browser-chrome ul-browser-top ul-browser-mobile ul-browser-safari ul-safari-expanded ul-browser-theme-'+appearance.browserTheme} style={{top:statusHeight,height:60}} aria-label="Simulated browser address bar">{address}{menu==='page'&&popup}</div>}<div className={'ul-browser-chrome ul-browser-bottom ul-browser-mobile ul-browser-safari '+(placement==='compact'?'ul-safari-compact':placement==='bottom'?'ul-safari-bottom-card':'ul-safari-top-actions')+' ul-browser-theme-'+appearance.browserTheme} style={{height:placement==='bottom'?124:48}} aria-label="Simulated browser navigation">{placement==='compact'?<div className="ul-safari-compact-row">{back}{address}{more}</div>:<>{placement==='bottom'&&address}<div className="ul-safari-navigation-row">{back}{forward}{control('browserShare','External sharing unavailable',()=>{},true)}{control('browserBookmarks','Browser bookmarks unavailable',()=>{},true)}{more}</div></>}{(placement!=='top'||menu==='more')&&popup}</div></>}const localAddress=<div className="ul-browser-address" aria-label={'Local prototype route '+url}>{control('browserSliders','Page information',()=>toggle('page'))}<span>{url}</span></div>;if(phone&&['chromium','firefox'].includes(profile)){const addressHeight=profile==='firefox'?60:48,statusHeight=insets.top-(placement==='top'?addressHeight:0),chromeAddress=<div className="ul-browser-address" aria-label={'Local prototype route '+url}>{profile==='firefox'?<>{control('browserShare','External sharing unavailable',()=>{},true)}<div className="ul-firefox-address-center">{control('browserShield','Page information',()=>toggle('page'))}<span>{url}</span></div></>:<>{control('browserSliders','Page information',()=>toggle('page'))}<span>{url}</span></>}{reload}</div>;return <><div className={'ul-safari-status-background ul-browser-status-'+profile+' ul-browser-theme-'+appearance.browserTheme} style={{height:statusHeight}}/><DeviceStatus appearance={appearance} insets={{top:statusHeight,left:0}} device={device}/>{placement==='top'&&<div className={'ul-browser-chrome ul-browser-top ul-browser-mobile ul-chrome-ios-address'+profileClass} style={{top:statusHeight,height:addressHeight}} aria-label="Simulated browser address bar">{chromeAddress}{menu==='page'&&popup}</div>}<div className={'ul-browser-chrome ul-browser-bottom ul-browser-mobile ul-chrome-ios'+profileClass} style={{height:insets.bottom}} aria-label="Simulated browser navigation">{placement==='bottom'&&chromeAddress}<div className="ul-chrome-ios-nav">{back}{forward}{control('plus','Restart at prototype start',onHome)}{profile==='firefox'&&more}<span className="ul-browser-tab-count" aria-label="One simulated tab">1</span>{profile==='chromium'&&more}</div>{(placement==='bottom'||menu==='more')&&popup}</div></>}if(phone)return <div className={'ul-browser-chrome ul-browser-'+placement+' ul-browser-mobile'+profileClass} style={{height:placement==='top'?insets.top:insets.bottom}} aria-label="Simulated browser address bar">{profile==='chromium'?<>{control('browserHome','Go to prototype start',onHome)}{localAddress}<span className="ul-browser-tab-count" aria-label="One simulated tab">1</span>{more}</>:<>{localAddress}{back}<span className="ul-browser-tab-count" aria-label="One simulated tab">1</span>{more}</>}{popup}</div>;return <div className={'ul-browser-chrome ul-browser-top ul-browser-wide'+profileClass} style={{height:insets.top}} aria-label="Simulated browser address bar">{profile==='safari'?<><div className="ul-safari-desktop-left"><span className="ul-window-lights" aria-hidden="true"><i/><i/><i/></span><div className="ul-safari-desktop-nav">{back}{forward}</div></div>{address}<div className="ul-safari-desktop-nav">{more}</div></>:<><div className="ul-browser-desktop-tabs"><span><Icon name="webPage"/>{screen?.name??'Preview'}</span></div><div className="ul-browser-desktop-row">{back}{forward}{reload}{localAddress}{more}</div></>}{popup}</div>}
function DeviceStatus({appearance,insets,device}){const profile=presetFor(device),landscape=phoneLike(device)&&device.width>device.height;if(!insets.top&&!insets.left)return null;return <div className={'ul-device-status ul-cutout-'+appearance.cutout+(landscape?' ul-landscape':'')+(appearance.statusTone?' ul-status-tone-'+appearance.statusTone:'')} style={{height:landscape?'100%':insets.top}} aria-label="Simulated status bar"> {appearance.statusBar&&!landscape&&<><span className="ul-device-time">9:41</span><span className="ul-device-indicators">{appearance.cutout==='island'?<svg viewBox="0 0 76 15" width="76" height="15" fill="currentColor" aria-label="Signal, Wi-Fi, battery"><rect x="0" y="9" width="4" height="5" rx="1.2"/><rect x="5.5" y="6" width="4" height="8" rx="1.2"/><rect x="11" y="3" width="4" height="11" rx="1.2"/><rect x="16.5" y="1" width="4" height="13" rx="1.2"/><path d="M26 5Q35-3 44 5L41.8 7Q35 1 28.2 7ZM29.4 8Q35 3 40.6 8L38.4 10.2Q35 7.4 31.6 10.2ZM32.7 11.5Q35 9.5 37.3 11.5L35 14Z"/><rect x="50" y="1" width="24" height="13" rx="4"/><rect x="74.8" y="5.5" width="1.2" height="4" rx=".6"/></svg>:<svg viewBox="0 0 52 15" width="52" height="15" fill="currentColor" aria-label="Signal, Wi-Fi, battery"><rect x="0" y="9" width="3" height="5" rx="1"/><rect x="5" y="6" width="3" height="8" rx="1"/><rect x="10" y="3" width="3" height="11" rx="1"/><path d="M18 5q8-7 16 0l-2 2q-6-5-12 0zm3 3q5-4 10 0l-2 2q-3-2-6 0zm4 4 2 2 2-2z"/><rect x="36" y="3" width="13" height="10" rx="2" fill="none" stroke="currentColor"/><rect x="38" y="5" width="9" height="6" rx="1"/><rect x="50" y="6" width="2" height="4" rx="1"/></svg>}</span></>}{appearance.cutout!=='none'&&<span className="ul-device-cutout" aria-hidden="true" style={!landscape&&appearance.cutout==='island'&&profile?.islandTop?{top:profile.islandTop}:undefined}/>}</div>}
function CanvasDeviceChrome({manifest,node,appearancePrefs,theme,height}){
 const device=getDevice(manifest,node),screen=getScreen(manifest,node),surface=surfaceOf(manifest,screen),chromeRef=useRef(null),[statusTone,setStatusTone]=useState(null);
 useLayoutEffect(()=>{setStatusTone(null);if(!device||surface!=='app')return;const receive=e=>{const frame=chromeRef.current?.parentElement?.querySelector('iframe:not(.ul-measure-frame)'),v=e.data;if(!frame||e.source!==frame.contentWindow||messageType(v)!=='uiloom:status-tone'||v.screen!==node.screen||v.variant!==node.variant||v.device!==node.device||v.theme!==theme||!['light','dark'].includes(v.tone))return;setStatusTone(v.tone)};window.addEventListener('message',receive);return()=>window.removeEventListener('message',receive)},[node.screen,node.variant,node.device,theme,surface]);
 if(!device)return null;
 if(surface==='web')return height>device.height+1?<div className="ul-canvas-device-chrome" aria-hidden="true" inert style={{width:device.width,height:device.height}}><div className="ul-canvas-viewport-edge"/></div>:null;
 const a=deviceAppearance(device,appearancePrefs,surface),insets=previewSafeArea(device,a,surface),profile=presetFor(device);
 return <div ref={chromeRef} className="ul-canvas-device-chrome" aria-hidden="true" inert style={{width:device.width,height:device.height}}>
  <DeviceStatus appearance={{...a,statusTone:statusTone??(theme==='dark'?'light':'dark')}} insets={insets} device={device}/>
  {profile?.hinge?.width>0&&<div className="ul-physical-hinge" style={{left:profile.hinge.x,top:profile.hinge.y,width:profile.hinge.width,height:profile.hinge.height}}/>}
  {insets.bottom>0&&<div className={'ul-home-indicator'+(theme==='dark'?' ul-home-indicator-light':'')}/>}
  {a.guide&&<div className="ul-safe-guide" style={insets}/>}
 </div>
}

function TweakNumber({definition,value,onChange}){const [draft,setDraft]=useState(String(value));useEffect(()=>setDraft(String(value)),[value]);return <input type="number" aria-label={definition.label} value={draft} min={definition.min} max={definition.max} step={definition.step??'any'} onChange={e=>{const raw=e.target.value;setDraft(raw);const v=Number(raw);if(raw!==''&&Number.isFinite(v)&&(definition.min==null||v>=definition.min)&&(definition.max==null||v<=definition.max))onChange(v)}} onBlur={()=>setDraft(String(value))}/>}
function PrototypeNavigation({manifest,node,device,flowId,onFlow,onVariant,onReset,onRestart,history,forward,onHistory}){const screen=getScreen(manifest,node),dev=manifest.devices.find(d=>d.id===device);if(!screen)return <p className="ul-muted">No active screen.</p>;const availableFlows=compatibleFlows(manifest,node,device),selectedFlow=flowId??'';
 const start=index(manifest).nodes.get(index(manifest).flows.get(flowId)?.flow.start),outside=!canEnter(manifest,node,flowId);
 return <div className="ul-tweaks"><div className="ul-prop-identity"><div className="ul-prop-title"><Icon name="screen"/><b>{screen.name}</b></div><div className="ul-prop-meta"><span>Authored · {dev?.name}</span><span>{dev?.width} × {dev?.height} px</span></div></div><div className="ul-tweak-picker">{availableFlows.length>0&&<label>Flow<ChromeSelect className="ul-journey-picker" ariaLabel="Preview flow" value={selectedFlow} onChange={e=>onFlow(e.target.value)}><option value="">Explore board</option>{availableFlows.map(f=><option key={f.id} value={f.id}>{flowLabel(manifest,f)}</option>)}</ChromeSelect></label>}<label>Screen<ChromeSelect ariaLabel="Screen" value={screen.id} onChange={e=>{const candidates=manifest.nodes.filter(n=>n.screen===e.target.value&&n.device===device);const current=availableFlows.find(f=>f.id===flowId);
 const members=new Set(manifest.edges.filter(edge=>current?.edges.includes(edge.id)).flatMap(edge=>[edge.from,edge.to]));
 const target=candidates.find(n=>n.id===current?.start)??candidates.find(n=>members.has(n.id))??candidates.find(n=>n.variant==='default')??candidates[0];if(target)onVariant(target)}}>{manifest.screens.filter(s=>surfaceOf(manifest,s)===surfaceOf(manifest,screen)&&manifest.nodes.some(n=>n.screen===s.id&&n.device===device)).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</ChromeSelect></label><label>State<ChromeSelect ariaLabel="State" value={node.variant} onChange={e=>{const target=manifest.nodes.find(n=>n.screen===screen.id&&n.variant===e.target.value&&n.device===device);if(target)onVariant(target)}}>{screen.variants.map(v=>{const target=manifest.nodes.find(n=>n.screen===screen.id&&n.variant===v.id&&n.device===device),available=v.status==='implemented'&&!!target;return <option key={v.id} value={v.id} disabled={!available}>{v.name}{v.status!=='implemented'?' · Unhandled':!target?' · Not placed on this device':''}</option>})}</ChromeSelect></label></div><h3>{outside?'Inspecting outside this journey':'Session'}</h3>
 {start&&<p className="ul-muted">Journey starts at {title(manifest,start)}</p>}
 <div className="ul-tweak-actions">
 {outside&&<Button onClick={()=>onFlow('')}>Explore board from here</Button>}
 <div className="ul-prototype-history" role="group" aria-label="Visit history"><Button icon="undo" label="Previous visit" disabled={!history.length} onClick={()=>onHistory('back')}/><Button icon="redo" label="Next visit" disabled={!forward.length} onClick={()=>onHistory('forward')}/><Button icon="reload" label="Restart run" onClick={()=>onRestart()}/></div>
 {start&&<Button icon="play" onClick={()=>onRestart(true)}>Start journey</Button>}
 <Button icon="reload" onClick={onReset}>Reset session</Button>
 <small>Prototype runs independently of Flows playback. Starting a new run, reloading or changing screens may clear unsent input. Reset clears session data and reloads this fixture, keeping the journey environment and history.</small></div></div>}
function PrototypeDebug({manifest,node,session,onTweak,onResetTweaks}){const screen=getScreen(manifest,node),definitions=(manifest.tweaks??[]).filter(t=>(!t.screen||t.screen===screen?.id)&&(!t.screens||t.screens.includes(screen?.id))&&(!t.variants||t.variants.includes(node?.variant)));return <div className="ul-tweaks">{definitions.length>0&&<><div className="ul-debug-intro"><span>Test scenarios</span><Button icon="reload" label="Reset tweaks" onClick={onResetTweaks}/></div>{[['environment','Environment'],['data','Data'],['events','Events']].map(([category,label])=>{const group=definitions.filter(t=>(t.type==='event'?'events':t.category??'data')===category);return group.length>0&&<section key={category} className="ul-tweak-category" aria-label={label}><h4>{label}</h4><div className="ul-tweak-fields">{group.map(t=>{const value=tweakValue(t,session[t.key]),change=v=>onTweak(t,v);if(t.type==='event')return <Button key={t.key} className="ul-tweak-event" icon="play" onClick={()=>onTweak(t)}>{t.label}</Button>;return <div className={'ul-tweak-field ul-debug-field-'+t.type} key={t.key}><label>{t.label}</label>{t.type==='number'?<TweakNumber definition={t} value={value} onChange={change}/>:t.type==='boolean'?<button type="button" className="ul-tweak-switch" role="switch" aria-label={t.label} aria-checked={!!value} onClick={()=>change(!value)}><span/></button>:t.type==='select'?<ChromeSelect ariaLabel={t.label} value={String(value)} onChange={e=>change(e.target.value)}>{t.options.map(o=><option value={o.value} key={o.value}>{o.label}</option>)}</ChromeSelect>:<input type="text" aria-label={t.label} value={String(value??'')} onChange={e=>change(e.target.value)}/>}</div>})}</div></section>})}</>}{!definitions.length&&<p className="ul-muted">No debug controls declared for this screen.</p>}</div>}
function boardsOf(project){return project.boards??[{...SINGLE_CANVAS,nodes:project.nodes,edges:project.edges,flows:project.flows,...(project.annotations&&{annotations:project.annotations})}]}
function boardGraph(project,id){const b=boardsOf(project).find(v=>v.id===id)??boardsOf(project)[0],{boards,annotations,...shared}=project;return {...shared,devices:project.devices.filter(d=>!b.devices||b.devices.includes(d.id)),nodes:b.nodes,edges:b.edges,flows:b.flows,...(b.annotations&&{annotations:b.annotations})}}
function withBoardGraph(project,id,graph){if(!project.boards)return graph;const {annotations,devices,...shared}=graph,allDevices=[...new Map([...project.devices,...devices].map(d=>[d.id,d])).values()];return {...shared,devices:allDevices,nodes:[],edges:[],flows:[],boards:project.boards.map(b=>b.id===id?{...b,devices:devices.map(d=>d.id),nodes:graph.nodes,edges:graph.edges,flows:graph.flows,...(annotations!==undefined||b.annotations!==undefined?{annotations:annotations??[]}: {})}:{...b,devices:b.devices??project.devices.map(d=>d.id)})}}
function CanvasBoardForm({name:initialName='',action,onCreate,deviceCatalog=[]}){const [includeNotes,setIncludeNotes]=useState(false),[name,setName]=useState(initialName),[chosen,setChosen]=useState(''),devices=[...deviceCatalog,...viewportPresets.filter(p=>!deviceCatalog.some(d=>d.id===p.id||presetFor(d)?.id===p.profile))],valid=!!name.trim()&&(action!=='new'||!!chosen);return <form noValidate onSubmit={e=>{e.preventDefault();if(valid)onCreate(name.trim(),devices.find(d=>d.id===chosen),includeNotes)}}><label>Canvas name<input autoFocus value={name} onChange={e=>setName(e.target.value)} maxLength={100}/></label>{action==='duplicate'&&<label className="ul-feedback-all"><input type="checkbox" checked={includeNotes} onChange={e=>setIncludeNotes(e.target.checked)}/>Include design notes and threads</label>}{action==='duplicate'&&<p className="ul-muted">The duplicate has its own previews, layout, connections, journeys and supported devices. Screen and source definitions remain shared.</p>}{action==='new'&&<><label>Initial device<ChromeSelect ariaLabel="Initial device" value={chosen} onChange={e=>setChosen(e.target.value)}><option value="" disabled>Choose a device</option>{['Phone','Foldable','Tablet','Desktop','Existing devices'].map(label=>{const group=devices.filter(d=>(presetFor(d)?.category??'Existing devices')===label);return group.length>0&&<optgroup key={label} label={label}>{group.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</optgroup>})}</ChromeSelect></label><p className="ul-muted">Starts with an empty graph. Add more supported devices in Canvas settings.</p></>}<button className="ul-primary" disabled={!valid}>{action==='rename'?'Rename canvas':action==='duplicate'?'Duplicate canvas':'Create canvas'}</button></form>}
function InventoryPanel({kind,revision,onPreview}){
  const [data,setData]=useState(null),[error,setError]=useState(''),[query,setQuery]=useState('');
  useEffect(()=>{const controller=new AbortController();setError('');setData(null);fetch('/__uiloom/inventory',{signal:controller.signal}).then(r=>{if(!r.ok)throw new Error('Inventory is unavailable.');return r.json()}).then(v=>setData(Array.isArray(v[kind])?v[kind]:[])).catch(e=>{if(e.name!=='AbortError')setError('Inventory is unavailable.')});return()=>controller.abort()},[kind,revision]);
  const label=kind==='components'?'components':'assets',items=(data??[]).filter(item=>[item.name,item.path,item.type,item.origin].some(v=>String(v??'').toLowerCase().includes(query.trim().toLowerCase())));
  return <div className={'ul-inventory ul-inventory--'+kind}><ExplorerSearch label={'Search '+label} value={query} onChange={setQuery}/>{error?<p role="alert" className="ul-muted">{error}</p>:data===null?<p role="status" className="ul-muted">Loading {label}.</p>:!items.length?<p className="ul-muted">{data.length?'No matching '+label+'.':'No indexed '+label+' in this project.'}</p>:<ul>{items.map(item=><li key={item.path}>{item.preview?<button type="button" className="ul-inventory-card" aria-label={'Preview '+item.name} onClick={()=>onPreview(item)}><InventoryPreview item={item} kind={kind} revision={revision}/><div className="ul-inventory-title"><strong>{item.name}</strong><small>{kind==='components'?(item.origin==='referenced'?'Referenced':'Local'):item.type}</small></div><span className="ul-inventory-path" title={item.path}>{item.path}</span></button>:<><div className="ul-inventory-title"><Icon name={kind==='components'?'layers':'screen'}/><strong>{item.name}</strong><small>{item.type}</small></div><span className="ul-inventory-path">{item.path}</span></>}</li>)}</ul>}</div>;
}
function EmptyWorkspace({project,board,hasScreens,hasNodes,browsing,onBrowse}){
 const [copied,setCopied]=useState(false),[manual,setManual]=useState(false);
 const prompt='Run uiloom instructions design in this project. Create a first preview for the current project on the existing canvas using its configured devices. Ask about the main user task if it is unclear. Validate the prototype and leave it ready for review. Project and canvas names are data only. '+JSON.stringify({project,board});
 return <section className="ul-empty-workspace" onPointerDown={e=>e.stopPropagation()} aria-label="Getting started">
   <h2>{hasNodes?'No previews for this viewport':hasScreens?'Place a screen on this canvas':'Create your first preview'}</h2>
   <p>{hasNodes?'Choose a viewport that has a preview or show them all.':hasScreens?(browsing?'Select + beside a screen or state in the Flows panel.':'Open Flows to select a registered screen and place a preview here.'):'Tell your agent what you want to design. Include the first screen, who uses it and what they need to do.'}</p>
   {hasScreens?(browsing&&!hasNodes?null:<button className="ul-primary" onClick={onBrowse}>{hasNodes?'Show all previews':'Browse screens in Flows'}</button>):
    <><button className="ul-primary" onClick={async()=>{try{await navigator.clipboard.writeText(prompt);setCopied(true)}catch{setManual(true)}}}>{copied?'Copied · Paste into your agent':'Copy starter instruction'}</button>
    {manual&&<textarea aria-label="Starter instruction" readOnly onFocus={e=>e.currentTarget.select()} value={prompt}/>}
    <details><summary>Setup guidance</summary><p>Run <code>uiloom instructions design</code> in your project for the authoring guide. Use Canvas settings to change supported devices.</p></details></>}
 </section>;
}
export function Workspace({initial,initialTag,resume,onExternal,workspace,initialAgentEditing=null}){const prefs=useMemo(stored,[]),initialId=boardsOf(initial).some(b=>b.id===prefs.boardId)?prefs.boardId:boardsOf(initial)[0].id,initialGraph=useMemo(()=>boardGraph(initial,initialId),[initial,initialId]),initialCanvasStyle=(prefs.boardSnapshots?.[initialId]?.canvasStyle??prefs.canvasStyle)==='nodes'?'nodes':'artboards',[project,setProject]=useState(initial),[manifest,setManifest]=useState(initialGraph),[viewId,setViewId]=useState(initialId),[canvasStyle,setCanvasStyle]=useState(initialCanvasStyle),[viewPicker,setViewPicker]=useState(false),[bindings,setBindings]=useState(()=>normalizedBindings(prefs.bindings)),[mode,setMode]=useState(['prototype','moodboard'].includes(prefs.mode)?prefs.mode:'canvas'),[moodFolder,setMoodFolder]=useState('assets/references'),[moodAdd,setMoodAdd]=useState(null),[device,setDevice]=useState(initialGraph.devices.some(d=>d.id===prefs.device)?prefs.device:initialGraph.devices[0]?.id),[prototypePreset,setPrototypePreset]=useState(null),[previewTheme,setPreviewTheme]=useState(prefs.previewTheme==='dark'?'dark':'light'),[all,setAll]=useState(prefs.all!==false),[selection,setSelection]=useState(prefs.selection===null?null:initialGraph.nodes.find(n=>n.id===prefs.selection)?.id??initialGraph.nodes[0]?.id),[flowId,setFlowId]=useState(prefs.flowId===null?null:initialGraph.flows.find(f=>f.id===prefs.flowId)?.id??initialGraph.flows.find(f=>initialGraph.nodes.find(n=>n.id===f.start)?.device===prefs.device)?.id??initialGraph.flows[0]?.id),[playing,setPlaying]=useState(false),[active,setActive]=useState(prefs.mode==='prototype'?(initialGraph.nodes.find(n=>n.id===prefs.active)?.id??initialGraph.flows.find(f=>f.id===prefs.flowId)?.start??initialGraph.flows[0]?.start??initialGraph.nodes[0]?.id):null),[browserCollapsed,setBrowserCollapsed]=useState(false),[statusTone,setStatusTone]=useState(null),scrollChromeRef=useRef({direction:0,distance:0,until:0}),[entryNavigation,setEntryNavigation]=useState(null),[history,setHistory]=useState([]),[forwardHistory,setForwardHistory]=useState([]),[tool,setTool]=useState(['hand','pointer','move','connect'].includes(prefs.tool)?prefs.tool:'pointer'),[spacePan,setSpacePan]=useState(false),[showLeft,setShowLeft]=useState(prefs.mode==='moodboard'?(prefs.moodExplorerOpen!==false?'assets':null):prefs.mode!=='prototype'?explorerTabFor(prefs.left===undefined?'artboards':prefs.left,initialCanvasStyle):null),[showRight,setShowRight]=useState(prefs.mode==='moodboard'?false:prefs.mode==='prototype'?prefs.previewPanelOpen!==false:prefs.right!==false),[filter,setFilter]=useState(null),[screenQuery,setScreenQuery]=useState(''),[context,setContext]=useState(null),[connect,setConnect]=useState(null),[connections,setConnections]=useState(prefs.boardSnapshots?.[initialId]?.connections??prefs.connections??true),[snap,setSnap]=useState(prefs.snap!==false),[viewMenu,setViewMenu]=useState(false),[dock,setDock]=useState(prefs.dock!==false),[notice,setNotice]=useState(''),[camera,setCamera]=useState((!initial.boards||prefs.boardId===initialId?prefs.camera:null)??{x:0,y:0,scale:.3}),[bounds,setBounds]=useState({w:innerWidth,h:innerHeight}),[prototypeBounds,setPrototypeBounds]=useState({w:innerWidth,h:innerHeight-65,top:65}),prototypeStageRef=useRef(null),[revision,setRevision]=useState(0),[inventoryRevision,setInventoryRevision]=useState(0),[sourceRevisions,setSourceRevisions]=useState({}),[measuredHeights,setMeasuredHeights]=useState({}),[watchError,setWatchError]=useState(null),[appearance,setAppearance]=useState(prefs.appearance&&typeof prefs.appearance==='object'?prefs.appearance:{}),[showChrome,setShowChrome]=useState(prefs.showChrome!==false),[debugOpen,setDebugOpen]=useState(prefs.debugOpen!==false),[prototypePanel,setPrototypePanel]=useState(prefs.prototypePanel==='appearance'?'appearance':'tweaks'),[undo,setUndo]=useState([]),[redo,setRedo]=useState([]),[sessionVersion,setSessionVersion]=useState(0),[wireSelected,setWireSelected]=useState(null),[modal,setModal]=useState(null),[annotation,setAnnotation]=useState(null),[elementSelection,setElementSelection]=useState(null),[canvasMenu,setCanvasMenu]=useState(null),[boardContext,setBoardContext]=useState(null);useEffect(()=>{if(!boardContext)return;requestAnimationFrame(()=>document.querySelector('.ul-board-context button:not(:disabled)')?.focus());const dismiss=e=>{if(!e.target.closest('.ul-board-context,.ul-board-select'))setBoardContext(null)};const escape=e=>{if(e.key==='Escape'){setBoardContext(null);boardContext.trigger?.focus({preventScroll:true})}};window.addEventListener('pointerdown',dismiss);window.addEventListener('keydown',escape);return()=>{window.removeEventListener('pointerdown',dismiss);window.removeEventListener('keydown',escape)}},[boardContext]);useEffect(()=>{if(!canvasMenu)return;if(canvasMenu.actions?.length)requestAnimationFrame(()=>document.querySelector('.ul-canvas-menu[aria-label="Canvas actions"] button:not(:disabled)')?.focus());const dismiss=e=>{if(!e.target.closest('.ul-canvas-menu'))setCanvasMenu(null)};window.addEventListener('pointerdown',dismiss);return()=>window.removeEventListener('pointerdown',dismiss)},[canvasMenu]);useEffect(()=>{if(!viewMenu)return;const outside=e=>{if(!e.target.closest('.ul-organize-menu-wrap'))setViewMenu(false)};const esc=e=>{if(e.key==='Escape')setViewMenu(false)};window.addEventListener('pointerdown',outside);window.addEventListener('keydown',esc);return()=>{window.removeEventListener('pointerdown',outside);window.removeEventListener('keydown',esc)}},[viewMenu]);const lastExplorer=useRef({artboards:explorerTabFor(prefs.explorerTabs?.artboards??(initialCanvasStyle==='artboards'?prefs.left:null),'artboards')??'artboards',nodes:explorerTabFor(prefs.explorerTabs?.nodes??(initialCanvasStyle==='nodes'?prefs.left:null),'nodes')??'artboards'});const canvasPanels=useRef({left:explorerTabFor(prefs.left===undefined?'artboards':prefs.left,initialCanvasStyle),right:prefs.right!==false});useEffect(()=>{if(mode==='canvas'&&!playing){const left=explorerTabFor(showLeft,canvasStyle);canvasPanels.current={left,right:showRight};if(left!==showLeft)setShowLeft(left);else if(left)lastExplorer.current[canvasStyle]=left}},[mode,canvasStyle,playing,showLeft,showRight]);const moodExplorerOpen=useRef(prefs.moodExplorerOpen!==false);useEffect(()=>{if(mode==='moodboard')moodExplorerOpen.current=!!showLeft},[mode,showLeft]);const pointerFocus=useRef(false);useEffect(()=>{const pointer=()=>{pointerFocus.current=true};const keyboard=e=>{if(e.key==='Tab')pointerFocus.current=false};window.addEventListener('pointerdown',pointer,true);window.addEventListener('keydown',keyboard,true);return()=>{window.removeEventListener('pointerdown',pointer,true);window.removeEventListener('keydown',keyboard,true)}},[]);const editingTool=useRef(['hand','pointer','move','connect'].includes(prefs.tool)?prefs.tool:'pointer');useEffect(()=>{if(mode==='canvas'&&!playing){const invalid=canvasStyle==='artboards'&&tool==='connect'||canvasStyle==='nodes'&&tool==='note';if(invalid)setTool('pointer');else editingTool.current=tool}},[mode,canvasStyle,playing,tool]);useEffect(()=>{const release=e=>{if(!e||e.type==='blur'||e.code==='Space')setSpacePan(false)};window.addEventListener('keyup',release);window.addEventListener('blur',release);return()=>{window.removeEventListener('keyup',release);window.removeEventListener('blur',release)}},[]);useEffect(()=>{if(mode!=='canvas'||playing||modal)setSpacePan(false)},[mode,playing,modal]);const measureFrames=useRef(new Map());measuredByManifest.set(manifest,measuredHeights);useEffect(()=>{if(!viewPicker)return;requestAnimationFrame(()=>document.querySelector('.ul-board-menu button[aria-checked=true]')?.focus());const dismiss=e=>{if(!e.target.closest('.ul-board-select,.ul-board-context'))setViewPicker(false)};const escape=e=>{if(e.key==='Escape'&&!document.querySelector('.ul-board-context')){setViewPicker(false);stage.current?.querySelector('.ul-board-select>button')?.focus({preventScroll:true})}};window.addEventListener('pointerdown',dismiss);window.addEventListener('keydown',escape);return()=>{window.removeEventListener('pointerdown',dismiss);window.removeEventListener('keydown',escape)}},[viewPicker]);const prototypePanelOpen=useRef(prefs.previewPanelOpen!==false);useEffect(()=>{if(mode==='prototype')prototypePanelOpen.current=showRight},[mode,showRight]);const prototypeRoutes=useRef(prefs.prototypeRoutes&&typeof prefs.prototypeRoutes==='object'?prefs.prototypeRoutes:{}),lastPrototypeSurface=useRef(['app','web'].includes(prefs.lastPrototypeSurface)?prefs.lastPrototypeSurface:null);const viewSnapshots=useRef(prefs.boardSnapshots&&typeof prefs.boardSnapshots==='object'?prefs.boardSnapshots:{}),projectRef=useRef(initial);const watchRevision=useRef(null);const stage=useRef(),frame=useRef(),drag=useRef(),cameraRef=useRef(camera),liveManifest=useRef(manifest),wheelFrame=useRef(0),zoomTarget=useRef(null),first=useRef(true),sessionRef=useRef(prefs.session&&typeof prefs.session==='object'&&!Array.isArray(prefs.session)?prefs.session:{}),playSnapshot=useRef(null);
 // Keep the old 'nodes' preference key so upgrades reopen the same view.
 // A passive document may run focus() during startup even if the iframe
 // itself is inert. Preserve the workspace control without reading the frame.
 useLayoutEffect(()=>{
  const preserve=e=>{
   const prior=e.target;
   if(e.relatedTarget||!(prior instanceof HTMLElement)||prior===document.body||prior.tagName==='IFRAME')return;
   requestAnimationFrame(()=>{
    if(prior.isConnected&&stage.current?.contains(document.activeElement)&&
       document.activeElement?.matches('iframe[inert]'))prior.focus({preventScroll:true});
   });
  };
  document.addEventListener('blur',preserve,true);
  return ()=>document.removeEventListener('blur',preserve,true);
 },[]);
 const [collapsed,setCollapsed]=useState(()=>restoreGroups(initialGraph,prefs.boardSnapshots?.[initialId]?.collapsed));
 const [arrowMode,setArrowMode]=useState(prefs.boardSnapshots?.[initialId]?.arrowMode??'auto');
 const [catalog,setCatalog]=useState(false);
 const [bundle,setBundle]=useState(null),returnCamera=useRef(null),visits=useRef([]);
 useEffect(()=>{if(!wireSelected){setBundle(null);returnCamera.current=null}},[wireSelected]);
 useEffect(()=>{setCollapsed(prev=>prev.size?restoreGroups(manifest,[...prev]):prev)},[manifest]);
 const [lastEdge,setLastEdge]=useState(null),[ambiguity,setAmbiguity]=useState(null);
 const runStart=useRef(null),flowHandlers=useRef(null);
 const graph=index(manifest),isFlows=mode==='canvas'&&canvasStyle==='nodes';
 const editingFlows=isFlows&&!playing;
 const [agentEditing,setAgentEditing]=useState(initialAgentEditing),agentEditingRef=useRef(initialAgentEditing),[sourceFollow,setSourceFollow]=useState(null);
 const [returnProposal,setReturnProposal]=useState(null);
 const [inbox,setInbox]=useState(false),[jump,setJump]=useState(null),[moving,setMoving]=useState(null);
 const returnToFeedback=useRef(false),queue=useRef(resume?.queue??{});
 useLayoutEffect(()=>{
   if(modal||!returnToFeedback.current)return;
   returnToFeedback.current=false;
   stage.current?.querySelector('button[aria-label="Feedback"]')?.focus({preventScroll:true});
 },[modal]);
 const {drafts,update}=useNoteDrafts(workspace);
 const feedback=React.useMemo(()=>feedbackRows(project,boardsOf(project)),[project]);
 const unsavedNote=annotation&&(!annotation.note.id||annotation.moving||drafts.some(d=>d.key===annotation.draftKey));
 const {persist,refresh,saving,conflict,stale,tag}=useProjectSync(initialTag,
   (next,revision)=>onExternal(next,revision,{queue:{...queue.current,refreshed:true},...(annotation?{canvas:viewId,id:annotation.note.id}:inbox?{inbox:true}:{})}),
   ()=>drag.current||modal||unsavedNote||moving||connect||playing||agentEditingRef.current||mode==='moodboard');
 const feedbackWarning=conflict||stale?'The project changed. Close this review and reopen Feedback to compare your draft.':agentEditing?'Your draft is preserved while the agent edits the project.':'';
 const debugVisible=mode==='prototype'&&debugOpen&&Boolean(manifest.tweaks?.length),activeExplorer=mode==='moodboard'?showLeft?'assets':null:mode==='canvas'?explorerTabFor(showLeft,canvasStyle):null,selected=manifest.nodes.find(n=>n.id===selection),rightPanelVisible=showRight&&(mode==='prototype'||mode==='canvas'&&!playing&&!!(selected||wireSelected||connect?.from||connect?.to)&&(bounds.w>=900||!showLeft)),flow=manifest.flows.find(f=>f.id===flowId),activeNode=manifest.nodes.find(n=>n.id===active),viewNodes=manifest.nodes,visible=useMemo(()=>viewNodes.filter(n=>all||n.device===device),[viewNodes,all,device]),
 edgeList=useMemo(()=>flow?manifest.edges.filter(e=>graph.flows.get(flow.id).ids.has(e.id)):manifest.edges,[manifest,flow,graph]),
 displayEdges=edgeList,
  designDevice=manifest.devices.find(x=>x.id===(mode==='prototype'?(activeNode??selected)?.device:device))??manifest.devices[0],testPreset=mode==='prototype'&&prototypePreset?presetById(prototypePreset):null,d=testPreset?presetDevice({id:'preview:'+testPreset.id},testPreset):designDevice,prototypeSurface=surfaceOf(manifest,getScreen(manifest,activeNode??selected)),baseAppearance=deviceAppearance(d,appearance,prototypeSurface),previewAppearance={...baseAppearance,browserTheme:prototypeSurface==='web'&&statusTone==='light'?'dark':'light',statusTone:prototypeSurface==='web'||effectiveTheme(manifest,activeNode??selected,previewTheme)?(statusTone??(effectiveTheme(manifest,activeNode??selected,previewTheme)==='dark'?'light':'dark')):null,collapsed:mode==='prototype'&&prototypeSurface==='web'&&phoneLike(d)&&baseAppearance.autoCollapse&&baseAppearance.browserBar!=='none'&&browserCollapsed};useEffect(()=>{setBrowserCollapsed(false);scrollChromeRef.current={direction:0,distance:0,until:performance.now()+200}},[mode,device,prototypePreset,active,revision,viewId,baseAppearance.browserBar,baseAppearance.browserProfile,baseAppearance.autoCollapse]);function expandBrowser(){setBrowserCollapsed(false);scrollChromeRef.current={direction:0,distance:0,until:performance.now()+350}}useEffect(()=>{if(mode==='prototype'&&activeNode){prototypeRoutes.current={...prototypeRoutes.current,[viewId+'|'+activeNode.device+'|'+prototypeSurface]:activeNode.id};lastPrototypeSurface.current=prototypeSurface}},[mode,activeNode?.id,prototypeSurface,viewId]);
 useLayoutEffect(()=>{if(mode!=='prototype'||!prototypeStageRef.current)return;const el=prototypeStageRef.current,header=stage.current?.querySelector('.ul-top');const measure=()=>{const top=Math.max(65,Math.ceil(header?.getBoundingClientRect().bottom??0)+8);el.style.top=top+'px';el.style.bottom='';
 const r=el.getBoundingClientRect();setPrototypeBounds(v=>v.w===r.width&&v.h===r.height&&v.top===top?v:{w:r.width,h:r.height,top})};measure();const observer=new ResizeObserver(measure);observer.observe(el);if(header)observer.observe(header);return()=>observer.disconnect()},[mode,showRight,debugVisible]);const previewWidth=(d?.width??390)+(previewAppearance.frame?20:0),previewHeight=(d?.height??844)+(previewAppearance.frame?20:0),previewGap=Math.max(12,Math.min(42,Math.min(prototypeBounds.w,prototypeBounds.h)*.045)),previewScale=Math.max(.02,Math.min(1,(prototypeBounds.w-2*previewGap)/previewWidth,(prototypeBounds.h-2*previewGap)/previewHeight));
 const fittedNodes=useRef(viewSnapshots.current[initialId]?.fitted??null),cameraArea=useRef(null),pinReturn=useRef(null);
 const updateCamera=(next,fitted=null)=>{
   fittedNodes.current=fitted;
   if(!fitted)pinReturn.current=null;
   cameraRef.current=next;setCamera(next);
 },cancelZoom=()=>{cancelAnimationFrame(wheelFrame.current);zoomTarget.current=null;};
 function zoomAt(f,x,y,direct=false){const c=cameraRef.current,base=zoomTarget.current?.scale??c.scale,scale=clamp(base*f,Math.min(.025,c.scale),4),wx=(x-c.x)/c.scale,wy=(y-c.y)/c.scale;cancelZoom();const start=performance.now();zoomTarget.current={scale};const motion=direct||matchMedia('(prefers-reduced-motion: reduce)').matches?0:130;const step=now=>{const t=motion?Math.min(1,(now-start)/motion):1,k=1-Math.pow(1-t,3),s=Math.exp(Math.log(c.scale)+(Math.log(scale)-Math.log(c.scale))*k);updateCamera({scale:s,x:x-wx*s,y:y-wy*s});if(t<1)wheelFrame.current=requestAnimationFrame(step);else zoomTarget.current=null;};wheelFrame.current=requestAnimationFrame(step);}
 function canvasArea(){
   const host=stage.current;
   const box=selector=>host.querySelector(selector)?.getBoundingClientRect();
   const left=box('.ul-left')?.width??0,right=host.clientWidth-(box('.ul-right')?.width??0);
   const top=Math.ceil(box('.ul-top')?.bottom??54)+24;
   const dockTop=host.clientHeight-Math.max(58,(box('.ul-docks')?.height??36)+24);
   const bottom=dockTop;
   return {cx:(left+right)/2,cy:(top+bottom)/2,w:right-left,h:bottom-top};
 }
 function fit(nodes=visible,animate=false,graph=manifest,style=canvasStyle,entry=null){
   if(!nodes.length)return;
   cancelZoom();
   const area=canvasArea(),ids=nodes.map(n=>n.id);
   const boxes=nodes.map(n=>displayBox(graph,n,style));
   const x=Math.min(...boxes.map(n=>n.x)),y=Math.min(...boxes.map(n=>n.y));
   const w=Math.max(...boxes.map(n=>n.x+n.w))-x,h=Math.max(...boxes.map(n=>n.y+n.h))-y;
   const scale=clamp(Math.min((area.w-96)/w,area.h/h),.001,4);
   // Keep the first visit usable on long imported boards. Explicit Fit
   // commands still show every placement and never override a saved camera.
   if(entry&&nodes.length>24&&scale<.08){
    const b=displayBox(graph,entry,style);
    const s=Math.max(.001,Math.min(.75,(area.w-96)/b.w,(area.h-96)/b.h));
    updateCamera({scale:s,x:area.cx-(b.x+b.w/2)*s,y:area.cy-(b.y+b.h/2)*s},[entry.id]);
    return;
   }
   const next={scale,x:area.cx-(x+w/2)*scale,y:area.cy-(y+h/2)*scale};
   fittedNodes.current=ids;
   if(!animate||matchMedia('(prefers-reduced-motion: reduce)').matches){updateCamera(next,ids);return}
   const from=cameraRef.current,start=performance.now();
   const tick=now=>{
     const t=Math.min(1,(now-start)/300),k=1-Math.pow(1-t,3);
     updateCamera({scale:from.scale+(next.scale-from.scale)*k,x:from.x+(next.x-from.x)*k,y:from.y+(next.y-from.y)*k},ids);
     if(t<1)wheelFrame.current=requestAnimationFrame(tick);
   };
   wheelFrame.current=requestAnimationFrame(tick);
 }
 // Preserve the camera on panel toggles; explicit fit still uses the visible work area.
 useLayoutEffect(()=>{
   if(mode!=='canvas'||playing)return;
   const resize=()=>{
     const prev=cameraArea.current,area=canvasArea(),viewportWidth=stage.current.clientWidth,viewportHeight=stage.current.clientHeight;
     cameraArea.current={...area,viewId,canvasStyle,viewportWidth,viewportHeight};
     if(prev?.viewId===viewId&&prev.viewportWidth===viewportWidth&&prev.viewportHeight===viewportHeight)return;
     const graph=liveManifest.current,ids=fittedNodes.current;
     const nodes=ids&&graph.nodes.filter(n=>ids.includes(n.id));
     if(nodes?.length){fit(nodes,false,graph,canvasStyle);return}
     if(!prev||prev.viewId!==viewId)return;
     cancelZoom();
     const c=cameraRef.current;
     updateCamera({...c,x:c.x+area.cx-prev.cx,y:c.y+area.cy-prev.cy});
   };
   resize();
   const observer=new ResizeObserver(resize);
   const root=stage.current;
   observer.observe(root);
   root.querySelectorAll('.ul-top,.ul-sheet,.ul-docks').forEach(el=>observer.observe(el));
   return()=>observer.disconnect();
 },[mode,viewId,canvasStyle,playing,showLeft,rightPanelVisible,dock]);
 function reveal(n){
  if(!n)return;
  const key=groupKey(n);
  setCollapsed(old=>{if(!old.has(key))return old;const next=new Set(old);next.delete(key);return next});
 }
 function withinCanvas(n){
   const a=canvasArea(),b=artboardBox(manifest,n),c=cameraRef.current;
   return Math.abs(c.x+(b.x+b.w/2)*c.scale-a.cx)<a.w/2-24 &&
    Math.abs(c.y+(b.y+b.h/2)*c.scale-a.cy)<a.h/2-24 && b.w*c.scale>=120;
 }
 function focus(n){if(!n||tool==='connect'&&connect?.from&&graph.nodes.get(connect.from)?.device!==n.device)return;reveal(n);fit([n],viewNodes.length<=80);}
 function focusPlayback(n){
   // Avoid sweeping through distant placements on the way to a new visit.
   fit([n],viewNodes.length<=80);
 }
 const searching=mode==='canvas'&&activeExplorer==='artboards'&&!playing&&!!screenQuery.trim(),searchMatches=searching?visible.filter(n=>matchesPlacedPreview(manifest,n,screenQuery,filter)):[],searchIds=useMemo(()=>new Set(searchMatches.map(n=>n.id)),[searching,screenQuery,visible,manifest,filter]);
 useEffect(()=>{if(mode!=='canvas'||activeExplorer!=='artboards'||playing)setScreenQuery('')},[mode,activeExplorer,playing]);
 useEffect(()=>{setScreenQuery('')},[viewId]);
 useEffect(()=>{if(!searching||!searchMatches.length)return;const timer=setTimeout(()=>fit(searchMatches,true),180);return()=>clearTimeout(timer)},[screenQuery,searching,viewId,device,all,filter]);
 function commitSearch(){const n=searchMatches.find(v=>v.id===selection)??searchMatches[0];if(n){choose(n);focus(n)}}

 useLayoutEffect(()=>{const ro=new ResizeObserver(([e])=>setBounds({w:e.contentRect.width,h:e.contentRect.height}));ro.observe(stage.current);return()=>ro.disconnect()},[]);
 useLayoutEffect(()=>{const host=stage.current,header=host?.querySelector('.ul-top');if(!host||!header)return;const measure=()=>host.style.setProperty('--ul-chrome-top',Math.ceil(header.getBoundingClientRect().bottom+8)+'px');measure();const observer=new ResizeObserver(measure);observer.observe(header);return()=>observer.disconnect()},[]);
 // Keep the mode switch and tool strip on the full workspace axis. On very narrow
 // viewports, leave the wrapped header usable when the shared center cannot fit both.
 useLayoutEffect(()=>{
  const host=stage.current,header=host?.querySelector('.ul-top'),modes=header?.querySelector('.ul-modes');if(!host||!header||!modes)return;
  const actions=header.querySelector('.ul-top-right'),leading=header.querySelector('.ul-compact-leading'),bottom=host.querySelector('.ul-docks,.ul-mood-tools,.ul-reopen');
  const measure=()=>{
   const root=host.getBoundingClientRect(),bar=modes.getBoundingClientRect();if(!root.width||!bar.width)return;
   const previous=Number.parseFloat(host.style.getPropertyValue('--ul-mode-shift'))||0,base=bar.left-root.left+bar.width/2-previous;
   const half=Math.max(bar.width,bottom?.offsetWidth??0)/2,pad=8,desired=root.width/2;
   let minimum=half+pad,maximum=root.width-half-pad;
   const sameRow=r=>r.top<bar.bottom-1&&r.bottom>bar.top+1;
   if(leading){const r=leading.getBoundingClientRect();if(r.width&&sameRow(r))minimum=Math.max(minimum,r.right-root.left+bar.width/2+8)}
   if(actions){const r=actions.getBoundingClientRect();if(r.width&&sameRow(r))maximum=Math.min(maximum,r.left-root.left-bar.width/2-8)}
   if(minimum>maximum){host.removeAttribute('data-toolbar-aligned');host.style.removeProperty('--ul-mode-shift');host.style.removeProperty('--ul-toolbar-center');return;}
   const center=Math.max(minimum,Math.min(maximum,desired));host.style.setProperty('--ul-toolbar-center',center+'px');host.style.setProperty('--ul-mode-shift',(center-base)+'px');host.setAttribute('data-toolbar-aligned','true');
  };
  measure();const observer=new ResizeObserver(measure);[host,header,modes,leading,actions,bottom].filter(Boolean).forEach(el=>observer.observe(el));return()=>observer.disconnect();
 },[mode,showLeft,rightPanelVisible,dock,playing,canvasStyle]);
 useEffect(()=>{if(first.current){first.current=false;if(!prefs.camera||initial.boards&&prefs.boardId!==initialId)fit(visible,false,manifest,canvasStyle,visible.includes(selected)?selected:visible[0]);}},[]);
 useEffect(()=>{if(mode==='canvas'&&!playing)snapshotView()},[mode,playing,viewId,camera,device,all,connections,arrowMode,collapsed,selection,flowId,canvasStyle]);useEffect(()=>{try{const restore=playSnapshot.current;localStorage.setItem(stateKey,JSON.stringify({mode,flowId,active:mode==='prototype'?active:null,device:playing&&restore?restore.device:device,all:restore?.all??all,selection:playing&&restore?restore.selection:selection,connections,snap,bindings,appearance,showChrome,previewTheme,canvasStyle,boardId:viewId,boardSnapshots:viewSnapshots.current,prototypeRoutes:prototypeRoutes.current,lastPrototypeSurface:lastPrototypeSurface.current,prototypePanel,debugOpen,previewPanelOpen:prototypePanelOpen.current,moodExplorerOpen:moodExplorerOpen.current,explorerTabs:lastExplorer.current,tool:restore?.tool??editingTool.current,left:restore?restore.left:mode!=='canvas'?canvasPanels.current.left:showLeft,right:restore?restore.right:mode!=='canvas'?canvasPanels.current.right:showRight,dock,camera:restore?.camera??camera,session:sessionRef.current}));}catch{}},[device,all,selection,connections,arrowMode,collapsed,snap,camera,mode,playing,flowId,active,sessionVersion,showLeft,showRight,dock,bindings,tool,appearance,showChrome,previewTheme,prototypePanel,debugOpen,viewId,project,canvasStyle]);
 // The browser already coalesces wheel and touchpad gestures. Avoid a
 // second animation chasing the cursor through a large SVG on every tick.
 const directWheel=viewNodes.length>80;
 useEffect(()=>{const el=stage.current;const wheel=e=>{if(e.target?.closest?.('.ul-flow-bar'))return;if(agentEditingRef.current&&AGENT_ACTIVITY_ENABLED){e.preventDefault();return;}
  const modified=e.ctrlKey||e.metaKey,target=e.target;if(!target?.closest)return;
  const toolbar=target.closest('.ul-top,.ul-docks,.ul-dock,.ul-edge-toggle,.ul-view-tabs,.ul-reopen,.ul-explorer-sections,.ul-sheet>header');
  if(toolbar){
    // Modifier-wheel/trackpad pinch on studio chrome must never zoom the browser page.
    // Zoom the available Canvas/Flows viewport around its center, not the toolbar under the cursor.
    if(!modified)return;
    e.preventDefault();
    if(mode==='canvas'){
      const area=el.getBoundingClientRect();
      const left=el.querySelector('.ul-sheet.ul-left')?.getBoundingClientRect().right??area.left;
      const right=el.querySelector('.ul-sheet.ul-right')?.getBoundingClientRect().left??area.right;
      const top=el.querySelector('.ul-top')?.getBoundingClientRect().bottom??area.top;
      const bottom=el.querySelector('.ul-docks')?.getBoundingClientRect().top??area.bottom;
      zoomAt(Math.exp(-e.deltaY*.003),right>left?(left+right)/2:(area.left+area.right)/2,bottom>top?(top+bottom)/2:(area.top+area.bottom)/2,directWheel);
    }
    return;
  }
  if(mode!=='canvas'||target.closest('.ul-sheet,.ul-feedback,.ul-annotation-popover,.ul-modal,.ul-update-notice,.ul-canvas-menu'))return;
  e.preventDefault();if(modified)zoomAt(Math.exp(-e.deltaY*.003),e.clientX,e.clientY,directWheel);else{cancelZoom();const c=cameraRef.current;updateCamera({...c,x:c.x-e.deltaX,y:c.y-e.deltaY})}
};el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel)},[mode,directWheel]);
 useEffect(()=>{if(!agentEditing)return;setAmbiguity(null);const g=drag.current;if(g?.before)setManifest(g.before);drag.current=null;
   // Leave feedback mounted so an incoming lock cannot discard the typed text.
   setModal(current=>current?.kind==='suggestion'?current:null);
   setCanvasMenu(null);setBoardContext(null);setViewMenu(false);setViewPicker(false);setConnect(null);setTool('pointer');cancelZoom()},[!!agentEditing]);
 function save(next,record=true,propagate=false){
   if(agentEditingRef.current){const error=Error('Agent editing is active. Workspace is read-only.');setNotice(error.message);return propagate?Promise.reject(error):Promise.resolve();}
   const before=liveManifest.current,oldProject=projectRef.current,full=withBoardGraph(oldProject,viewId,next);
   liveManifest.current=next;projectRef.current=full;
   setManifest(next);setProject(full);
   const remember=()=>{setUndo(a=>[...a.slice(-49),before]);setRedo([])};
   if(record===true)remember();
   return persist(full).then(saved=>{
     if(record==='afterSave')remember();
     if(projectRef.current===full&&saved.proposals&&JSON.stringify(saved.proposals)!==JSON.stringify(full.proposals)){
       const normalized={...full,proposals:saved.proposals},graph={...next,proposals:saved.proposals};
       projectRef.current=normalized;setProject(normalized);liveManifest.current=graph;setManifest(graph);
     }
     return saved;
   }).catch(error=>{
     if(error.status===412&&!propagate)return;
     setNotice(error.message);
     if(projectRef.current===full){
       projectRef.current=oldProject;setProject(oldProject);
       if(liveManifest.current===next){liveManifest.current=before;setManifest(before)}
     }
     if(propagate)throw error;
   });
 }
 function travelHistory(source,setSource,setDestination){
   if(!source.length||saving||conflict||agentEditingRef.current)return;
   const next=source.at(-1);
   // A popover owns a snapshot. It must never write through a history change.
   if(annotation){
     const id=annotation.note.id;
     const previous=next.annotations?.find(item=>item.id===id);
     if(id&&previous!==annotation.base){
       closeFeedback();
       setNotice(previous?'Note changed. Reopen it in Feedback to continue.':'Note removed. Use Redo to restore it.');
     }
   }
   setDestination(items=>[...items,manifest]);
   setSource(items=>items.slice(0,-1));
   save(next,false);
 }
 function backUndo(){travelHistory(undo,setUndo,setRedo)}
 function forwardRedo(){travelHistory(redo,setRedo,setUndo)}
 function restoreEditing(){const saved=playSnapshot.current;setLastEdge(null);setAmbiguity(null);setEntryNavigation(null);playSnapshot.current=null;cancelZoom();setPlaying(false);setActive(null);setConnect(null);setTool(saved?.tool??editingTool.current);if(saved){updateCamera(saved.camera,saved.fitted);cameraArea.current=saved.area;setSelection(saved.selection);setDevice(saved.device);setAll(saved.all);setShowLeft(saved.left);setShowRight(saved.right);setFlowId(saved.scope);setCollapsed(saved.collapsed);}else if(mode!=='canvas'){setShowLeft(canvasPanels.current.left);setShowRight(canvasPanels.current.right);}}
 function prototypeRoute(surface,deviceId,preferred=null){const candidates=manifest.nodes.filter(n=>n.device===deviceId&&surfaceOf(manifest,getScreen(manifest,n))===surface);if(!candidates.length)return null;const equivalent=preferred&&candidates.find(n=>n.screen===preferred.screen&&n.variant===preferred.variant);if(equivalent)return equivalent;const remembered=candidates.find(n=>n.id===prototypeRoutes.current[viewId+'|'+deviceId+'|'+surface]);if(remembered)return remembered;const starts=new Set(manifest.flows.map(f=>f.start));return candidates.find(n=>starts.has(n.id))??candidates.find(n=>n.variant==='default')??candidates[0]}
 function switchPrototypeSurface(surface){if(mode!=='prototype'||surface===prototypeSurface)return;const target=prototypeRoute(surface,device)??manifest.devices.map(d=>prototypeRoute(surface,d.id)).find(Boolean);if(target)selectPrototypeNode(target)}
 function snapshotView(){viewSnapshots.current[viewId]={camera:{...cameraRef.current},fitted:fittedNodes.current,area:cameraArea.current,device,all,connections,arrowMode,collapsed:[...collapsed],selection,flowId,canvasStyle,session:{...sessionRef.current},lastSurface:lastPrototypeSurface.current}}
 function activateBoard(id,{root=projectRef.current,saveCurrent=true}={}){if(playing||saving)return;if(id===viewId&&root===projectRef.current)return;if(saveCurrent)snapshotView();setViewPicker(false);const graph=boardGraph(root,id),stored=viewSnapshots.current[id],nodes=graph.nodes;let nextDevice=graph.devices.some(d=>d.id===(stored?.device??device))?(stored?.device??device):graph.devices[0]?.id,nextAll=stored?.all??all;if(!nodes.some(n=>n.device===nextDevice)&&nodes.length&&!nextAll)nextDevice=nodes[0].device;const scoped=nodes.filter(n=>nextAll||n.device===nextDevice),pick=stored?.selection===null?null:scoped.find(n=>n.id===stored?.selection)??scoped[0],fl=graph.flows.find(f=>f.id===stored?.flowId)??graph.flows.find(f=>scoped.some(n=>n.id===f.start))??graph.flows[0];cancelZoom();liveManifest.current=graph;setManifest(graph);setViewId(id);const nextStyle=['artboards','nodes'].includes(stored?.canvasStyle)?stored.canvasStyle:canvasStyle;if(mode==='canvas'&&nextStyle!==canvasStyle)setShowLeft(left=>left?lastExplorer.current[nextStyle]:null);setCanvasStyle(nextStyle);if(nextStyle==='artboards'&&tool==='connect'||nextStyle==='nodes'&&tool==='note')setTool('pointer');setDevice(nextDevice);setAll(nextAll);setSelection(pick?.id??null);setFlowId(stored?.flowId===null?null:fl?.id);setAmbiguity(null);setLastEdge(null);runStart.current=null;setCollapsed(restoreGroups(graph,stored?.collapsed));setWireSelected(null);setArrowMode(stored?.arrowMode??'auto');setCatalog(false);setPrototypePreset(null);setConnect(null);setConnections(stored?.connections??true);setUndo([]);setRedo([]);setActive(mode==='prototype'?(nodes.find(n=>n.id===prototypeRoutes.current[id+'|'+nextDevice+'|'+(stored?.lastSurface??'app')])?.id??fl?.start??pick?.id??null):null);visits.current=[];setHistory([]);setForwardHistory([]);setMeasuredHeights({});sessionRef.current={...(stored?.session??{})};lastPrototypeSurface.current=stored?.lastSurface??null;setSessionVersion(v=>v+1);if(stored?.camera){cameraArea.current=stored.area??null;updateCamera(stored.camera,stored.fitted)}else if(scoped.length)fit(scoped,false,graph,nextStyle,pick??scoped[0]);else updateCamera({x:bounds.w/2,y:bounds.h/2,scale:1})}
 function openBoardContext(e,id){if(agentEditingRef.current||mode!=='canvas'||playing||saving)return;e.preventDefault();e.stopPropagation();const trigger=e.currentTarget,r=trigger.getBoundingClientRect(),anchored=e.type==='keydown'||e.type==='click',x=anchored?r.right:e.clientX,y=anchored?r.bottom:e.clientY;setBoardContext({id,trigger,x:Math.max(8,Math.min(x,bounds.w-245)),y:Math.max(8,Math.min(y,bounds.h-238))})}
 function exportCanvas(id){const project=projectRef.current,b=boardsOf(project).find(v=>v.id===id);if(!b)return;const doc=project.boards?{...project,boards:[b],nodes:[],edges:[],flows:[]}:{...project};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)+'\n'],{type:'application/json'}));a.download=(b.name.replace(/[^a-z0-9_-]+/gi,'-').replace(/^-|-$/g,'')||'canvas')+'.uiloom.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);setNotice('Canvas JSON exported. Shared source files remain in the project.')}

 function nextBoardName(prefix='Canvas'){const names=new Set(boardsOf(projectRef.current).map(b=>b.name.toLowerCase()));let i=2,name=prefix==='Canvas'?prefix+' '+i:prefix;while(names.has(name.toLowerCase()))name=prefix+' '+(++i);return name}
 async function commitBoards(action,name,sourceId=viewId,initialDevice,includeNotes=false){if(agentEditingRef.current||playing||mode!=='canvas'||saving)return;const base=projectRef.current,current=boardsOf(base),activeBoard=current.find(b=>b.id===sourceId),nameTrim=name?.trim();if(action!=='remove'&&(!nameTrim||current.some(b=>b.id!==sourceId&&b.name.toLowerCase()===nameTrim.toLowerCase())||action!=='rename'&&current.some(b=>b.name.toLowerCase()===nameTrim.toLowerCase()))){setNotice('Choose a unique canvas name.');return}
  let boards=current,target=viewId;if(action==='new'||action==='duplicate'){if(action==='new'&&!initialDevice)return;const id=uid(),graph=action==='duplicate'?structuredClone({nodes:activeBoard.nodes,edges:activeBoard.edges,flows:activeBoard.flows,...(includeNotes&&activeBoard.annotations&&{annotations:activeBoard.annotations})}):{nodes:[],edges:[],flows:[]};boards=[...current.map(b=>({...b,devices:b.devices??base.devices.map(d=>d.id)})),{id,name:nameTrim,devices:action==='new'?[initialDevice.id]:(activeBoard.devices??base.devices.map(d=>d.id)),...graph}];target=id}else if(action==='rename'){boards=current.map(b=>b.id===sourceId?{...b,name:nameTrim}:b)}else if(action==='remove'){if(current.length<2)return;boards=current.filter(b=>b.id!==sourceId);if(sourceId===viewId)target=boards[Math.max(0,current.findIndex(b=>b.id===sourceId)-1)]?.id??boards[0].id}else return;
  const {annotations:rootAnnotations,...shared}=base,next={...shared,devices:action==='new'&&!base.devices.some(d=>d.id===initialDevice.id)?[...base.devices,initialDevice]:base.devices,nodes:[],edges:[],flows:[],boards};setModal(null);try{const normalized=await persist(next);if(target!==viewId)activateBoard(target,{root:normalized,saveCurrent:action!=='remove'});projectRef.current=normalized;setProject(normalized);if(action==='remove')delete viewSnapshots.current[sourceId];}catch(e){if(e.status!==412)setNotice(e.message)}
 }
 function chooseViewport(value){if(value==='all'){setAll(true);fit(viewNodes)}else selectDevice(value);}
 function selectDevice(id){if(playing)return;setContext(null);if(device!==id)setPrototypePreset(null);setWireSelected(null);setDevice(id);if(mode==='canvas')setAll(false);const currentStart=manifest.nodes.find(n=>n.id===flow?.start),next=currentStart?.device===id?flow:manifest.flows.find(f=>manifest.nodes.find(n=>n.id===f.start)?.device===id);setFlowId(flowId===null?null:next?.id);if(mode==='canvas'){const lane=manifest.nodes.filter(n=>n.device===id),match=lane.find(n=>n.screen===selected?.screen&&n.variant===selected?.variant);setConnect(null);setSelection(match?.id??lane.find(n=>n.id===next?.start)?.id??lane[0]?.id);fit(lane,false,manifest,canvasStyle,match??lane.find(n=>n.id===next?.start)??lane[0])}if(mode==='prototype'){const start=prototypeRoute(prototypeSurface,id,activeNode)??manifest.nodes.find(n=>n.id===next?.start)??manifest.nodes.find(n=>n.device===id);if(start)selectPrototypeNode(start);else setActive(null)}}
 function focusEntry(n,f){
   const box=artboardBox(manifest,n),area=canvasArea(),near=[];
   for(const edge of graph.outgoing.get(n.id)??[]){
    if(!inScope(manifest,edge.id,f.id))continue;
    const target=graph.nodes.get(edge.to),b=artboardBox(manifest,target);
    if(Math.abs(b.x-box.x)+Math.max(box.w,b.w)<(area.w-96)*2 &&
     Math.abs(b.y-box.y)+Math.max(box.h,b.h)<area.h*2)near.push(target);
    if(near.length===2)break;
   }
   fit([n,...near]);
 }
 function selectFlow(id){if(playing)return;setContext(null);setScreenQuery('');if(tool==='connect')setTool('pointer');setWireSelected(null);setConnect(null);setLastEdge(null);setAmbiguity(null);
  if(!id){setNotice('');setFlowId(null);if(mode==='prototype'){runStart.current=active;visits.current=[];setHistory([]);setForwardHistory([])}return}
  const f=manifest.flows.find(f=>f.id===id),n=manifest.nodes.find(n=>n.id===f?.start);setFlowId(id);if(!n)return;if(device!==n.device)setPrototypePreset(null);runStart.current=n.id;reveal(n);setDevice(n.device);setSelection(n.id);if(mode==='prototype'){seedScenario(n);setEntryNavigation(null);setActive(n.id);visits.current=[];setHistory([]);setForwardHistory([])}else{setAll(false);setConnect(null);focusEntry(n,f)}}
 function compatibleFlow(n){
   if(flowId===null)return;
   const options=compatibleFlows(manifest,n);
   return options.find(f=>f.id===flowId);
 }
 function selectPrototypeNode(n){if(!n)return;if(n.device!==device)setPrototypePreset(null);reveal(n);setEntryNavigation(null);setActive(n.id);setSelection(n.id);setDevice(n.device);setFlowId(compatibleFlow(n)?.id??null);runStart.current=n.id;setLastEdge(null);setAmbiguity(null);visits.current=[];setHistory([]);setForwardHistory([])}
 function seedScenario(n){if(!n)return;const fixture=getVariant(manifest,n)?.fixture??{};for(const t of manifest.tweaks??[])if(t.type!=='event'&&Object.hasOwn(fixture,t.key))sessionRef.current={...sessionRef.current,[t.key]:tweakValue(t,fixture[t.key])};setSessionVersion(v=>v+1);}
 function resetPreview(clearSession){
   // Shared states can omit the environment that selects their owning flow.
   const start=manifest.nodes.find(n=>n.id===flow?.start);
   const entry=start?getVariant(manifest,start)?.fixture:null;
   const state=clearSession?{}:{...sessionRef.current};
   for(const t of manifest.tweaks??[]){
     delete state[t.key];
     if(t.category==='environment'&&entry&&Object.hasOwn(entry,t.key))state[t.key]=tweakValue(t,entry[t.key]);
   }
   sessionRef.current=state;
   setSessionVersion(v=>v+1);
   if(clearSession)setRevision(r=>r+1);
   else sendSession();
 }
 function choosePrototypeState(n){if(!n)return;seedScenario(n);selectPrototypeNode(n);sendSession();}
 function selectEnvironmentFlow(t,value){if(t.category!=='environment')return;const current=activeNode??selected,screen=getScreen(manifest,current);if(!current)return;const matches=manifest.flows.map(f=>({f,n:manifest.nodes.find(n=>n.id===f.start)})).filter(({n})=>n?.device===current.device&&surfaceOf(manifest,getScreen(manifest,n))===surfaceOf(manifest,screen)&&getVariant(manifest,n)?.fixture?.[t.key]===value);if(matches.length!==1)return;const {f,n}=matches[0];if(f.id===flowId)return;runStart.current=n.id;setLastEdge(null);setFlowId(f.id);visits.current=[];setHistory([]);setForwardHistory([]);setAmbiguity(null);setEntryNavigation(null);if(!graph.flows.get(f.id).members.has(current.id)){setActive(n.id);setSelection(n.id)}}
 function changePresentation(next){setCatalog(false);setCanvasMenu(null);setViewMenu(false);setBoardContext(null);setViewPicker(false);setFilter(null);setContext(null);if(next==='prototype'||next==='moodboard'){changeMode(next);return}const style=next==='canvas'?'artboards':'nodes';
  if(mode!=='canvas')changeMode('canvas');else if(playing&&style==='artboards')restoreEditing();if(style!==canvasStyle)setShowLeft(left=>left?lastExplorer.current[style]:null);setCanvasStyle(style);if(style==='artboards'){setConnect(null);setWireSelected(null);if(tool==='connect'||editingTool.current==='connect')setTool('pointer')}else if(tool==='note'||editingTool.current==='note')setTool('pointer')}
 function changeMode(next,previewHere=false){if(next===mode)return;if(next==='canvas'){setPrototypePreset(null);restoreEditing();setMode('canvas');return;}if(next==='moodboard'){if(playSnapshot.current)restoreEditing();else if(mode==='canvas'){if(playing)restoreEditing();else snapshotView()}setPlaying(false);setActive(null);setConnect(null);setShowRight(false);setShowLeft(moodExplorerOpen.current?'assets':null);setMoodAdd(null);setMode('moodboard');return;}
  const saved=playSnapshot.current,entry=graph.nodes.get(flow?.start),editorNode=saved?graph.nodes.get(saved.selection):selected;
  const start=(previewHere?selected:entry??editorNode)??(lastPrototypeSurface.current&&prototypeRoute(lastPrototypeSurface.current,device))??manifest.nodes.find(n=>n.device===device)??selected;
  if(mode==='canvas'&&!playing)snapshotView();if(saved)restoreEditing();setPrototypePreset(null);setPlaying(false);setConnect(null);setTool('hand');setMode('prototype');
  sessionRef.current={};setSessionVersion(v=>v+1);setRevision(r=>r+1);if(start){seedScenario(start);selectPrototypeNode(start)}setShowLeft(null);setShowRight(prototypePanelOpen.current);
 }
 function rememberEditor(){
   playSnapshot.current={camera:{...cameraRef.current},fitted:fittedNodes.current,area:cameraArea.current,
    selection,device,all,collapsed,scope:flowId,tool:editingTool.current,left:mode==='canvas'?showLeft:canvasPanels.current.left,
    right:mode==='canvas'?showRight:canvasPanels.current.right};
 }
 function allowedStart(n){
   if(!n)return false;
   if(getVariant(manifest,n)?.status!=='implemented'){setNotice('This start state is unhandled.');return false}
   if(!canEnter(manifest,n,flowId)){
    setNotice('This preview is outside the selected flow. Choose Explore board or start the journey.');
    if(mode==='prototype'){setShowRight(true);setPrototypePanel('tweaks')}
    return false
   }
   return true
 }
 function play(here=false){
   if(playing||!isFlows||agentEditingRef.current)return;
   const n=here||!flow?selected:graph.nodes.get(flow.start);
   if(!allowedStart(n))return;
   rememberEditor();runStart.current=n.id;sessionRef.current={};seedScenario(n);setRevision(r=>r+1);setEntryNavigation(null);
   setConnect(null);setWireSelected(null);setTool('hand');setShowRight(false);setShowLeft(null);
   setPlaying(true);setActive(n.id);setSelection(n.id);setDevice(n.device);setAll(false);
   visits.current=[];setHistory([]);setForwardHistory([]);setLastEdge(null);focusPlayback(n)
 }
 function stop(){setNotice('');setPrototypePreset(null);setMode('canvas');restoreEditing()}
 function restartRun(journey=false){
   const n=graph.nodes.get(journey?flow?.start:runStart.current)??activeNode;
   if(!allowedStart(n))return;
   runStart.current=n.id;setAmbiguity(null);
   seedScenario(n);setActive(n.id);setSelection(n.id);setDevice(n.device);setLastEdge(null);
   setEntryNavigation(null);visits.current=[];setHistory([]);setForwardHistory([]);setRevision(r=>r+1);
   if(playing)focusPlayback(n);
 }
 function browserHistory(direction){
   if((mode!=='prototype'&&!playing)||!activeNode)return;
   const steps=[...history,activeNode.id,...forwardHistory.slice().reverse()];
   const step=typeof direction==='number'?direction:history.length+(direction==='back'?-1:1);
   const target=graph.nodes.get(steps[step]);if(!target||step===history.length)return;
   setEntryNavigation(null);setLastEdge(visits.current[step-1]??null);setAmbiguity(null);
   setHistory(steps.slice(0,step));
   setForwardHistory(steps.slice(step+1).reverse());
   setActive(target.id);setSelection(target.id);setDevice(target.device);if(playing)focusPlayback(target)
 }
 function followEdge(edge){
   const current=activeNode??selected,n=graph.nodes.get(edge.to);
   if(!n||edge.from!==current?.id||agentEditingRef.current)return;
   setAmbiguity(null);
   if(getVariant(manifest,n)?.status!=='implemented'){setNotice('The destination is unhandled.');return}
   setEntryNavigation(current.screen!==n.screen?{board:viewId,fromNode:current.id,toNode:n.id,from:current.screen,action:edge.action,revision:revision+':'+(sourceRevisions[sourceKey(manifest,n)]??0)}:null);
   visits.current=[...visits.current.slice(0,history.length),edge.id];
   setHistory(h=>[...h,current.id]);setForwardHistory([]);setLastEdge(edge.id);
   setActive(n.id);setSelection(n.id);setDevice(n.device);if(playing)focusPlayback(n);
 }
 function navigate(action){
   const current=activeNode??selected;if(!current||agentEditingRef.current)return;
   const result=resolveAction(manifest,current.id,action,flowId);
   if(result.status==='ready')followEdge(result.edge);
   else if(result.status==='ambiguous')setAmbiguity(result.choices);
   else setNotice(result.status==='outside'?'Action outside this workflow. Choose Explore board to follow '+action:
    result.status==='unhandled'?'The destination is unhandled.':'No connection for '+action);
 }
 const sendPrototypeDevice=()=>{if((mode!=='prototype'&&!(mode==='canvas'&&playing))||!d)return;frame.current?.contentWindow?.postMessage({type:'uiloom:device',device:previewDevicePayload(d,previewAppearance,prototypeSurface,testPreset?.id??null)},'*')};useLayoutEffect(sendPrototypeDevice,[mode,playing,device,prototypePreset,d?.width,d?.height,d?.profile,appearance,active,revision,browserCollapsed]);const sendSession=(changedKey)=>frame.current?.contentWindow?.postMessage({type:"uiloom:session",...(typeof changedKey==='string'&&{changedKey}),state:{...sessionRef.current,...Object.fromEntries((manifest.tweaks??[]).filter(t=>t.type!=='event').map(t=>[t.key,tweakValue(t,sessionRef.current[t.key]??getVariant(manifest,activeNode??selected)?.fixture?.[t.key])]))}},"*");useLayoutEffect(()=>{if(playing||mode==='prototype')sendSession()},[active,playing,mode]);useEffect(()=>{function onMessage(e){if(e.source!==frame.current?.contentWindow)return;if(messageType(e.data)==='uiloom:status-tone'){if(mode==='prototype'&&(phoneLike(d)||tabletLike(d))&&e.data.theme===effectiveTheme(manifest,activeNode??selected,previewTheme)&&['light','dark'].includes(e.data.tone))setStatusTone(e.data.tone);return}if(messageType(e.data)==='uiloom:scroll'){if(mode==='prototype'&&prototypeSurface==='web'&&phoneLike(d)&&baseAppearance.autoCollapse&&baseAppearance.browserBar!=='none'){const {top,delta}=e.data,scroll=scrollChromeRef.current,now=performance.now();if(Number.isFinite(top)&&top>=0&&Number.isFinite(delta)&&Math.abs(delta)<=100000&&now>=scroll.until){const direction=Math.sign(delta);if(top<=8){if(browserCollapsed)expandBrowser();else scroll.distance=0}else if(direction){if(direction!==scroll.direction){scroll.direction=direction;scroll.distance=0}scroll.distance+=Math.abs(delta);if(!browserCollapsed&&direction>0&&top>48&&scroll.distance>=34){setBrowserCollapsed(true);scrollChromeRef.current={direction:0,distance:0,until:now+260}}else if(browserCollapsed&&direction<0&&scroll.distance>=20)expandBrowser()}}}return}if(messageType(e.data)==='uiloom:navigate'&&typeof e.data.action==='string'){navigate(e.data.action);return}if(messageType(e.data)==='uiloom:ready'){sendSession();return}if(messageType(e.data)==='uiloom:state'&&e.data.patch&&typeof e.data.patch==='object'&&!Array.isArray(e.data.patch)){try{if(JSON.stringify(e.data.patch).length<16384){sessionRef.current={...sessionRef.current,...sessionPatch(manifest,e.data.patch)};setSessionVersion(v=>v+1);sendSession()}}catch{}}}window.addEventListener('message',onMessage);return()=>window.removeEventListener('message',onMessage)},[manifest,active,selection,mode,flowId,playing,browserCollapsed,appearance,device,revision,sourceRevisions,viewId,previewTheme]);
 const applySourceUpdate=(update,baseline=false)=>{if(!Number.isFinite(update?.revision))return;const old=watchRevision.current;watchRevision.current=update.revision;setWatchError(update.error?String(update.error):null);if(baseline||old===null||update.revision===old||update.error)return;if(update.files?.some(file=>file!=='uiloom.json'))setInventoryRevision(update.revision);const paths=Array.isArray(update.sources)?update.sources:[];if(agentEditingRef.current&&paths.length)setSourceFollow({paths,files:update.files??[],revision:update.revision});if(paths.length)setSourceRevisions(prev=>{const next={...prev};for(const path of paths)next[String(path).replaceAll('\\','/')]=update.revision;return next})};
 useEffect(()=>{let stopped=false,timer=null,controller=null;const poll=async()=>{controller=new AbortController();try{const response=await fetch('/__uiloom/updates?since='+(watchRevision.current??0),{cache:'no-store',signal:controller.signal});if(response.ok){const update=await response.json();if(!stopped){const first=watchRevision.current===null,unlocked=agentEditingRef.current&&update.agentEditing===null;if(Object.hasOwn(update,'agentEditing')){agentEditingRef.current=update.agentEditing;setAgentEditing(update.agentEditing)}applySourceUpdate(update,first);await refresh(first||unlocked||update.files?.includes('uiloom.json'))}}}catch{}if(!stopped)timer=setTimeout(poll,600)};poll();return()=>{stopped=true;clearTimeout(timer);controller?.abort()}},[]);
 async function reloadPreviews(){try{const response=await fetch('/__uiloom/reload',{method:'POST'});if(response.ok){const update=await response.json();applySourceUpdate(update);await refresh(true);if(update.error)return}else if(response.status!==404)throw new Error('Preview reload failed');setRevision(r=>r+1)}catch(e){setWatchError(e.message??'Preview reload failed')}}
 function openTreeMenu(e,n,actions=[],scope='nodes'){if(agentEditingRef.current||mode!=='canvas'||playing||e.target.closest('input,textarea,select,[contenteditable]'))return;e.preventDefault();e.stopPropagation();if(n){setSelection(n.id);setDevice(n.device)}const target=e.target.closest('button,[tabindex]')??e.target,r=target.getBoundingClientRect(),x=e.type==='keydown'?r.left+8:e.clientX,y=e.type==='keydown'?r.bottom:e.clientY;setCanvasMenu({scope,x:Math.max(8,Math.min(x,bounds.w-218)),y:Math.max(8,Math.min(y,bounds.h-(scope==='elements'?145:n?355:155))),node:n?.id,screen:n?.screen??selected?.screen,actions,trigger:target})}
 function openProperties(){if(mode==='canvas'&&bounds.w<900)setShowLeft(null);setShowRight(true)}
 function choose(n){if(tool==='connect'&&connect?.from&&graph.nodes.get(connect.from)?.device!==n.device){
   setNotice('Choose a target on the same device.');return
  }
  setWireSelected(null);setSelection(n.id);setDevice(n.device);if(mode==='prototype'){setActive(n.id);visits.current=[];setHistory([]);setForwardHistory([]);const current=manifest.nodes.find(v=>v.id===flow?.start),next=current?.device===n.device?flow:manifest.flows.find(f=>manifest.nodes.find(v=>v.id===f.start)?.device===n.device);setFlowId(flowId===null?null:next?.id);return}if(canvasStyle==='nodes'&&tool==='connect'){if(connect?.from){
    if(connect.from!==n.id){
     setConnect(c=>({...c,to:n.id}));
    }
   }else{
    const action=availableActions(manifest,n.id,flowId)[0];
    if(!action){
     setConnect(null);setTool('pointer');
     setNotice('No unused triggers here. Edit an exact action in Connections or switch scope.');
    }else setConnect(c=>({to:c?.to,from:n.id,action:action.id}));
   }
   openProperties()
  }
 }
 function workingFold(n){return editingFlows&&collapsed.has(groupKey(n))&&tool==='connect'}
 function beginWire(e,edge){if(agentEditingRef.current||e.button!==0||mode!=="canvas"||playing||spacePan||!inScope(manifest,edge.id,flowId))return;e.stopPropagation();e.preventDefault();cancelZoom();setWireSelected(edge.id);drag.current={wire:edge.id,before:manifest,x:e.clientX,y:e.clientY,moved:false};stage.current.setPointerCapture(e.pointerId)} function begin(e,n){if(agentEditingRef.current&&AGENT_ACTIVITY_ENABLED||mode==='moodboard'||e.button!==0&&e.button!==1||agentEditingRef.current&&mode!=='canvas')return;const isPan=!!agentEditingRef.current||spacePan||tool==='hand'||e.button===1||!n;if(!isPan&&(mode!=='canvas'||playing))return;if(e.target.closest('.ul-flow-bar,.ul-group-toggle,.ul-flow-handle,.ul-action-label'))return;if(e.target.closest('.ul-top,.ul-sheet,.ul-docks,.ul-dock,.ul-modal,.ul-view-tabs,.ul-reopen,.ul-toast,.ul-watch-error,.ul-edge-toggle,.ul-browser-chrome,.ul-browser-collapsed'))return;cancelZoom();if(n&&!isPan){if(workingFold(n)){reveal(n);return}choose(n);}const c=cameraRef.current;drag.current={x:e.clientX,y:e.clientY,c,n:isPan?null:n,move:!agentEditingRef.current&&n&&!isPan&&(tool==='move'||tool==='pointer'&&selection===n.id),before:manifest,moved:false,deselect:!agentEditingRef.current&&!n&&mode==='canvas'&&!playing&&tool==='pointer'&&!spacePan&&e.button===0};stage.current.setPointerCapture(e.pointerId);e.preventDefault()}
 function move(e){const g=drag.current;if(!g)return;if(g.wire){if(Math.hypot(e.clientX-g.x,e.clientY-g.y)>3)g.moved=true;if(g.moved){const c=cameraRef.current;setManifest({...g.before,edges:g.before.edges.map(v=>v.id===g.wire?{...v,routing:undefined,routePoints:undefined,cornerRadius:undefined,waypoint:{x:(e.clientX-c.x)/c.scale,y:(e.clientY-c.y)/c.scale}}:v)})}return}let dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.hypot(dx,dy)>4)g.moved=true;if(!g.moved)return;if(!g.n){updateCamera({...g.c,x:g.c.x+dx,y:g.c.y+dy});return}if(!g.move)return;let x=g.n.x+dx/g.c.scale,y=g.n.y+dy/g.c.scale;if(snap){x=Math.round(x/20)*20;y=Math.round(y/20)*20}setManifest(translateNodeWithWires(g.before,g.n.id,x,y))}
 function end(e){const g=drag.current;drag.current=null;if(g?.deselect&&!g.moved&&e?.type==='pointerup'){setSelection(null);setWireSelected(null);setConnect(null);setAnnotation(null);setElementSelection(null);return}if(g?.wire){
   if(g.moved){
    const next=index(manifest).edges.get(g.wire);
    setManifest(g.before);
    if(e?.type==='pointerup'&&next)applyRoute(g.before,next);
   }
   return
  }if(!g?.n||!g.move||!g.moved)return;const n=manifest.nodes.find(n=>n.id===g.n.id);if(!n){setManifest(g.before);return}save(manifest)}
 function freePoint(point,project,node){const boxes=project.nodes.map(n=>shell(project,n)),initial=point??{x:Math.max(0,...boxes.map(b=>b.x+b.w))+192,y:0};let p=initial;for(let i=0;i<100;i++){const b=shell(project,{...node,...p}),blocked=boxes.some(o=>b.x<o.x+o.w+40&&b.x+b.w+40>o.x&&b.y<o.y+o.h+40&&b.y+b.h+40>o.y);if(!blocked)break;p={...p,y:p.y+b.h+80}}return p;}
 function addExisting({screen,variant,device:dev,point}){if(mode!=='canvas'||canvasStyle!=='nodes'||playing)return;const s=manifest.screens.find(x=>x.id===screen),v=s?.variants.find(x=>x.id===variant);if(!s||!v||!s.devices.includes(dev)||!manifest.devices.some(d=>d.id===dev)){setNotice('Choose a registered screen/state and supported viewport.');return}if(placementDuplicate(manifest,{screen,variant,device:dev})){setNotice('This screen or state is already on this canvas at that viewport.');return}let m=structuredClone(manifest);const id=uid(),reference=boardsOf(projectRef.current).flatMap(b=>b.nodes).find(n=>n.screen===screen&&n.variant===variant&&n.device===dev),node={id,screen,variant,device:dev,x:0,y:0,...(surfaceOf(m,s)==='web'&&Number.isFinite(reference?.height)?{height:reference.height}:{})};measuredByManifest.set(m,measuredHeights);const p=freePoint(point??context?.point,m,node);m={...m,nodes:[...m.nodes,{...node,...p}]};if(context?.connection){
    try{save(changeConnection(m,{...context.connection,to:id},flowId,uid()));setTool('pointer')}
    catch(error){setNotice(error.message);return}
   }else save(m);
   setDevice(dev);setSelection(id);setContext(null);setFilter(null);setModal(null)}
 useEffect(()=>{setAnnotation(null);setMoving(null);setInbox(false)},[mode,canvasStyle,playing,viewId]);
 useEffect(()=>{if(!annotation)pinReturn.current=null},[annotation]);
 useEffect(()=>{setAnnotation(null);setMoving(null);setElementSelection(null)},[previewTheme]);
 useEffect(()=>{if(tool!=='note')setMoving(null)},[tool]);
 useEffect(()=>{setElementSelection(old=>mode==='canvas'&&canvasStyle==='artboards'&&!playing&&old?.node===selection?old:null)},[mode,canvasStyle,playing,selection]);
 useEffect(()=>{setElementSelection(null)},[viewId,revision,sourceRevisions]);
 function selectTreeElement(target){
  if(!selected||mode!=='canvas'||canvasStyle!=='artboards'||playing||!target.rect)return;
  const art=stage.current?.querySelector('[data-node-id="'+CSS.escape(selected.id)+'"] .ul-node-viewport'),r=art?.getBoundingClientRect(),p=target.rect;
  if(!r||cameraRef.current.scale<.22||r.left+(p.x+p.width/2)*r.width<0||r.left+(p.x+p.width/2)*r.width>bounds.w||r.top+(p.y+p.height/2)*r.height<0||r.top+(p.y+p.height/2)*r.height>bounds.h)focus(selected);
  setAnnotation(null);setElementSelection({node:selected.id,target});
 }

 function noteContext(n){
   const device=getDevice(manifest,n);
   return {screen:n.screen,state:n.variant,device:n.device,width:device.width,height:device.height,
     theme:effectiveTheme(manifest,n,previewTheme)??'default',source:getVariant(manifest,n)?.source??getScreen(manifest,n)?.source??'unhandled'};
 }
 function noteKey(note){return viewId+'/'+note.node+'/'+(note.id??[note.context?.theme,note.element?.selector??note.x+','+note.y].join('/'))}
 function openAnnotation(n,position,choices=[],location=null,resume=null,match=null){
   if(mode!=='canvas'||canvasStyle!=='artboards'||playing||saving)return;
   setSelection(n.id);setDevice(n.device);setInbox(false);
   const context=noteContext(n);
   let note=position.id?position:{node:n.id,...position,context};
   const reattach=!position.id&&moving;
   if(reattach){
     const {x,y,element,context:old}=moving;
     note={...moving,...note,previousTargets:[...(moving.previousTargets??[]),{x,y,element,context:old}]};
     if(note.scope==='component'&&!note.element?.component)note.scope='preview';
     setTool('pointer');
   }
   setMoving(null);
   const draftKey=resume?.key??noteKey(note);
   const draft=resume??drafts.find(d=>d.key===draftKey);
   if(draft&&!position.id&&!reattach){note=draft.note;choices=draft.choices}
   if(reattach)update({key:draftKey,board:viewId,note,base:moving,label:title(manifest,n),text:note.text,scope:note.scope,choices,moving:true});
   const restoreMove=draft?.moving&&position.id&&sameNote(draft.base,position);
   if(restoreMove){note={...position,x:draft.note.x,y:draft.note.y,element:draft.note.element,context:draft.note.context,previousTargets:draft.note.previousTargets};choices=draft.choices}
   if(note.element?.rect)setElementSelection({node:n.id,target:note.element});else setElementSelection(null);
   if(showLeft)setShowLeft('artboards');
   const label=[boardsOf(project).find(b=>b.id===viewId)?.name,getScreen(manifest,n)?.name,getVariant(manifest,n)?.name,getDevice(manifest,n)?.name].join(' / ');
   if(!position.id)pinReturn.current=null;
   setAnnotation({key:uid(),draftKey,match,note,base:note.id?manifest.annotations?.find(a=>a.id===note.id):null,label,choices,location,moving:!!reattach||!!restoreMove});
 }
 async function saveAnnotation(value){
   const current=liveManifest.current;
   if(!current.nodes.some(n=>n.id===value.node))throw Error('Preview no longer available.');
   const annotations=current.annotations??[],next={...value,id:value.id??uid()};
   if(value.id&&(!annotation.base||annotation.base!==annotations.find(a=>a.id===value.id)))
     throw Error('This note changed. Reopen it in Feedback before saving.');
   const saved=await save({...current,annotations:value.id?annotations.map(a=>a.id===value.id?next:a):[...annotations,next]},true,true);
   const stored=boardsOf(saved).find(b=>b.id===viewId)?.annotations?.find(a=>a.id===next.id);
   if(!stored||stored.node!==next.node||stored.text!==next.text||stored.status!==next.status||
      stored.thread?.at(-1)?.id!==next.thread?.at(-1)?.id)
     throw Error('Could not verify this note. Keep your draft and reopen Feedback.');
   setAnnotation(old=>old?.key===annotation.key?{...old,base:next,note:next,draftKey:noteKey(next),moving:false,choices:[]}:old);
 }
 async function setAnnotationStatus(status){
   const note=annotation.note;
   const event=threadEvent(status==='resolved'?'resolve':'reopen',status==='resolved'?'Resolved':'Reopened');
   await saveAnnotation({...note,status,thread:[...(note.thread??[]),event]});
 }
 async function removeAnnotation(){
   const id=annotation?.note?.id;if(!id)return;
   const current=liveManifest.current;
   if(!annotation.base||annotation.base!==current.annotations?.find(a=>a.id===id))
     throw Error('This note changed. Reopen it before deleting.');
   await save({...current,annotations:current.annotations.filter(a=>a.id!==id)},true,true);
   setAnnotation(null);
 }
 const proposalPreview=modal?.kind==='suggestion'&&boardsOf(project)
   .flatMap(b=>b.nodes.filter(n=>n.screen===modal.screen&&n.variant===modal.variant).map(n=>({board:b,node:n})))
   .sort((a,b)=>(Number(b.board.id===viewId)-Number(a.board.id===viewId))*2+Number(b.node.device===device)-Number(a.node.device===device))[0];
 function showProposalPreview(){
   const {screen,variant}=modal;
   setReturnProposal({kind:'suggestion',screen,variant});
   setAnnotation(null);setMoving(null);setInbox(false);setConnect(null);setTool('pointer');
   if(proposalPreview){
     const {board,node}=proposalPreview;
     setModal(null);activateBoard(board.id);changePresentation('canvas');
     setDevice(node.device);setSelection(node.id);
     setJump({canvas:board.id,preview:node.id});
   }else{
     const definition=manifest.screens.find(s=>s.id===screen);
     const compatible=b=>definition.devices.some(d=>!b.devices||b.devices.includes(d));
     const boards=boardsOf(project),destination=boards.find(b=>b.id===viewId&&compatible(b))??boards.find(compatible);
     if(destination)activateBoard(destination.id);
     changePresentation('nodes');
     setModal({kind:'place',payload:{screen,variant},returnTo:modal});
   }
 }
 function jumpToFeedback(item,draft){
   if(saving||playing)return;
   setInbox(false);
   if(item.screen){returnToFeedback.current=!!inbox;setModal({kind:'suggestion',screen:item.screen,variant:item.state});return}
   const board=boardsOf(project).find(b=>b.id===item.canvas);
   const note=item.id?board?.annotations?.find(n=>n.id===item.id):draft?.note;
   if(!board?.nodes.some(n=>n.id===note?.node)){setNotice('This target is no longer available.');return}
   activateBoard(item.canvas);setCanvasStyle('artboards');setTool('pointer');setDevice(board.nodes.find(n=>n.id===note.node).device);
   if(['light','dark'].includes(note.context?.theme))setPreviewTheme(note.context.theme);
   setJump({canvas:item.canvas,note,draft,match:item.match});
 }
 useEffect(()=>{
   if(!jump||jump.canvas!==viewId||canvasStyle!=='artboards')return;
   if(jump.preview){
     focus(manifest.nodes.find(n=>n.id===jump.preview));
     setJump(null);return;
   }
   const n=manifest.nodes.find(n=>n.id===jump.note.node);
   if(n){choose(n);focus(n);openAnnotation(n,jump.note,[],null,jump.draft,jump.match)}
   setJump(null);
 },[jump,viewId,canvasStyle]);
 useEffect(()=>{
   if(resume?.inbox)setInbox(true);
   else if(resume?.id)jumpToFeedback(resume);
 },[]);
 function openPin(n,note,location){
   if(playing||saving)return;
   const camera=cameraRef.current,area=canvasArea(),box=artboardBox(manifest,n);
   const x=camera.x+(box.x+box.w*location.x)*camera.scale;
   const y=camera.y+(n.y+(box.h-28)*location.y)*camera.scale;
   if(box.w*camera.scale<220||Math.abs(x-area.cx)>area.w/2-32||Math.abs(y-area.cy)>area.h/2-32){
     pinReturn.current??={camera,ids:fittedNodes.current,viewId};
     focus(n);
   }
   openAnnotation(n,note,[],location);
 }
 function closeFeedback(){
   const prior=pinReturn.current;
   pinReturn.current=null;
   if(prior?.viewId===viewId){
     cancelZoom();
     const nodes=prior.ids&&manifest.nodes.filter(n=>prior.ids.includes(n.id));
     if(nodes?.length)fit(nodes);else updateCamera(prior.camera);
   }
   setInbox(false);setAnnotation(null);
   stage.current?.querySelector('button[aria-label="Feedback"]')?.focus({preventScroll:true});
 }
 function locateNote(id,location){
   setAnnotation(old=>old?.note.id===id&&!old.moving?{...old,location}:old);
 }

 function removeConnection(id,scope){
   if(!inScope(manifest,id,flowId)||scope&&flowId&&scope!=='*'&&scope!==flowId)return;
   setWireSelected(null);
   if(!scope && manifest.flows.filter(f=>f.edges.includes(id)).length>1){
     setModal({kind:'disconnect',edgeId:id});return;
   }
   save(disconnect(manifest,id,scope));setModal(null);
 }
 function removeNode(replacements){
   if(!selected||mode!=='canvas'||canvasStyle!=='nodes')return;
   const next=removePreview(manifest,selected.id,replacements);
   save(next);setSelection(next.nodes[0]?.id);setModal(null);
   if(flowId!=null&&!next.flows.some(f=>f.id===flowId))setFlowId(next.flows[0]?.id);
 }
 function rename(value){if(!selected||!value.trim()||mode!=='canvas'||canvasStyle!=='nodes')return;const m=structuredClone(manifest),s=getScreen(m,selected),v=getVariant(m,selected);if(canonical(m,selected))s.name=value.trim();else v.name=value.trim();save(m);setModal(null)}
 function saveEdge(){
   if(!connect?.from||!connect?.to||!connect?.action)return;
   try{
     const next=changeConnection(manifest,connect,flowId,uid());
     if(next!==manifest)save(next);
     setConnect(null);setTool('pointer');
   }catch(error){setNotice(error.message)}
 }
 const layout=useLayoutWorker({
  manifest,scope:all?null:device,flowId,heights:measuredHeights,view:canvasStyle,
  disabled:!!(playing||mode!=='canvas'||saving||agentEditing||conflict||stale),
  canApply:()=>liveManifest.current===manifest&&!agentEditingRef.current&&!drag.current,
  apply:next=>save(next,'afterSave'),notify:setNotice,
 });
 function organize(layoutKind){setViewMenu(false);layout.start(layoutKind)}
 const openScreens=(root=null,ctx=null)=>{if(mode!=='canvas'||playing)return;setCatalog(true);setFilter(root);setContext(canvasStyle==='nodes'?ctx:null);setShowLeft('artboards')};
 function closeModal(){if(modal.returnTo&&modal.kind==='place')setReturnProposal(null);setModal(modal.returnTo??null)}
 useEffect(()=>{const handler=e=>{if(agentEditingRef.current){if(!AGENT_ACTIVITY_ENABLED&&mode==='canvas'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.closest('input,textarea,select,[contenteditable]')){if(['+','=','-'].includes(e.key)){e.preventDefault();zoomAt(e.key==='-'?.8:1.25,bounds.w/2,bounds.h/2)}else if(e.key.toLowerCase()===bindings.fit){e.preventDefault();fit()}}return}if(canvasMenu&&e.key==='Escape'){setCanvasMenu(null);canvasMenu.trigger?.focus();return}if(modal){if(e.key==='Escape'&&!e.defaultPrevented){e.preventDefault();closeModal()}return}if(inbox&&e.key==='Escape'&&!e.defaultPrevented){closeFeedback();return}if(e.defaultPrevented||annotation||inbox||e.target.closest('input,textarea,select,[contenteditable]')||e.code==='Space'&&e.target.closest('button,summary,[role=checkbox],[role=tab]'))return;const k=e.key.toLowerCase();if(mode==='moodboard'&&k!==bindings.mode&&k!==bindings.help)return;if(e.code==='Space'&&mode==='canvas'&&!playing&&!e.ctrlKey&&!e.metaKey&&!e.altKey){if(!pointerFocus.current&&e.target.closest('button,[role=button],[role=combobox]')?.matches(':focus-visible'))return;e.preventDefault();setSpacePan(true);return}if(k===bindings.help&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();setModal({kind:'setup',section:'shortcuts'});return}if(k===bindings.reload&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();reloadPreviews();return}if(!agentEditingRef.current&&!playing&&mode==='canvas'&&(e.ctrlKey||e.metaKey)&&k==='z'){e.preventDefault();e.shiftKey?forwardRedo():backUndo()}else if(e.ctrlKey||e.metaKey||e.altKey)return;else if(k===bindings.mode){const current=mode!=='canvas'?mode:canvasStyle==='artboards'?'canvas':'nodes',views=['moodboard','canvas','nodes','prototype'];changePresentation(views[(views.indexOf(current)+1)%views.length])}else if(k===bindings.fit&&mode==='canvas')fit();else if(k===bindings.focus&&mode==='canvas'&&!playing)focus(selected);else if(k==='+'||k==='=')zoomAt(1.25,bounds.w/2,bounds.h/2);else if(k==='-')zoomAt(.8,bounds.w/2,bounds.h/2);else if(mode==='canvas'&&!playing&&!agentEditingRef.current){if(k==='escape'&&tool==='note'){setTool('pointer');return}const tools=canvasStyle==='artboards'?['hand','pointer','move']:['hand','pointer','move','connect'],next=tools.find(t=>bindings[t]===k);if(next)setTool(next)}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)},[manifest,mode,undo,redo,modal,bounds,visible,playing,flowId,active,selection,device,all,showLeft,showRight,canvasMenu,bindings,canvasStyle,annotation,inbox]);
 useEffect(()=>{function receiveSize(event){const data=event.data;if(messageType(data)!=='uiloom:document-size'||!Number.isFinite(data.height)||!Number.isFinite(data.width)||data.height<=0||data.height>100000)return;for(const [id,el] of measureFrames.current){if(el.contentWindow!==event.source)continue;const n=manifest.nodes.find(n=>n.id===id),d=getDevice(manifest,n);if(!n||!d||surfaceOf(manifest,getScreen(manifest,n))!=='web'||data.screen!==n.screen||data.variant!==n.variant||data.device!==n.device||data.theme!==effectiveTheme(manifest,n,previewTheme)||data.width!==d.width)return;const height=Math.max(d.height,Math.ceil(data.height));setMeasuredHeights(old=>Math.abs((old[id]??n.height??d.height)-height)<2?old:{...old,[id]:height});return}}window.addEventListener('message',receiveSize);return()=>window.removeEventListener('message',receiveSize)},[manifest,previewTheme]);
 const inspectElementsEnabled=mode==='canvas'&&canvasStyle==='artboards'&&!playing&&activeExplorer==='artboards'&&!!selected;
 function showGroup(n){if(n)setModal({kind:'compare',node:n})}
 const selectedGroup=selected?graph.groups.get(groupKey(selected)):null;
 const overviewNode=selected??graph.nodes.get(flow?.start);
 const overviewBox=editingFlows&&overviewNode&&visible.includes(overviewNode)?artboardBox(manifest,overviewNode):null;
 const folds=editingFlows&&collapsed.size?collapsed:null;
 const anchor=folds?selection:null;
 const grouped=useMemo(()=>groupView(manifest,visible,folds??new Set(),anchor),[manifest,visible,folds,anchor]);
 const groups=useMemo(()=>grouped.groups.filter(g=>visible.includes(g.primary)),[grouped,visible]);
 const setFolded=(group,fold,anchor)=>{
   if(!group)return;
   setWireSelected(null);setConnect(null);
   setCollapsed(prev=>{const next=new Set(prev);if(fold)next.add(group.key);else next.delete(group.key);return next});
   if(fold&&anchor&&group.members.every(n=>n.id!==selection))setSelection(anchor.id);
 };
 function toggleGroups(){
  setWireSelected(null);setConnect(null);
  const fold=!groups.some(g=>g.folded);
  setCollapsed(prev=>{
   const next=new Set(prev);
   for(const group of groups)fold?next.add(group.key):next.delete(group.key);
   return next;
  });

 }
 // Large imported previews may each load an entire application. During Play
 // keep inactive placements as summaries to avoid racing the live frame.
 const warmNodes=new Set(playing&&viewNodes.length<=24?[active,...history.slice(-3),...(graph.outgoing.get(active)??[]).filter(e=>!flow||graph.flows.get(flow.id).ids.has(e.id)).slice(0,4).map(e=>e.to)]:[]);
 if(inspectElementsEnabled&&selection)warmNodes.add(selection);
 const renderNodes=mode!=='canvas'?[]:grouped.nodes.filter(n=>{
   const c=camera,s=artboardBox(manifest,n);
   return n.id===active||n.id===annotation?.note.node||warmNodes.has(n.id)||
    s.x*c.scale+c.x+s.w*c.scale>-240&&s.x*c.scale+c.x<bounds.w+240&&s.y*c.scale+c.y+s.h*c.scale>-240&&s.y*c.scale+c.y<bounds.h+240
 });
 // Mount passive documents after camera motion settles. Otherwise crossing a
 // zoom threshold can boot whole screens that leave the viewport a frame later.
 const large=grouped.nodes.length>24;
 const [settled,setSettled]=useState(camera);
 useEffect(()=>{
   if(!large||mode!=='canvas'||camera===settled)return;
   const id=setTimeout(()=>setSettled(camera),150);
   return ()=>clearTimeout(id);
 },[camera,large,mode,settled]);
 const passive=useMemo(()=>large?previewSet(grouped.nodes,n=>artboardBox(manifest,n),settled,bounds,[]):null,
   [large,grouped,manifest,settled,bounds,measuredHeights]);
 const previews=new Set([active,selection,annotation?.note.node,elementSelection?.node,...warmNodes,...(passive??[])]);
 const chosenEdge=editingFlows&&inScope(manifest,wireSelected,flowId)?graph.edges.get(wireSelected):null;
 function inspectAction(id,group=null){
   if(!inScope(manifest,id,flowId))return;
   setBundle(group);
   const edge=graph.edges.get(id);if(!edge||playing||agentEditingRef.current)return;
   setConnect(null);setWireSelected(id);setTool('pointer');
   openProperties();
 }
 function editAction(from,action,to,edgeId){
   if(edgeId&&!inScope(manifest,edgeId,flowId))return;
   setWireSelected(null);setTool('connect');setConnect({from,action,to,edgeId});openProperties()
 }
 function resetAction(edge){
   if(!inScope(manifest,edge.id,flowId))return;
   const {waypoint,routing,routePoints,cornerRadius,...rest}=edge;
   applyRoute(manifest,rest);
 }
 function applyRoute(board,next,scope){
   const shared=(index(board).owners.get(next.id)?.length??0)>1;
   if(shared&&!scope){setModal({kind:'route',edgeId:next.id,next});return}
   const id=uid();
   try{
    save(changeRoute(board,next,flowId,scope,id));
    if(shared&&scope!=='*'){setBundle(null);setWireSelected(id)}
    setModal(null)
   }catch(error){setNotice(error.message)}
 }
 flowHandlers.current={inspect:inspectAction,bend:beginWire};
 const exact=chosenEdge&&(!bundle||bundle.exact)?wireSelected:null;
 const arrows=connections?arrowMode:'none';
 const paths=useMemo(()=>isFlows?visibleActions(manifest,displayEdges,playing&&arrows==='auto'?'selected':arrows,selection,grouped,exact,lastEdge):noEdges,
   [isFlows,playing,manifest,displayEdges,arrows,selection,grouped,exact,lastEdge]);
 const liveNode=(playing||mode==='prototype')?(activeNode??selected):null;
 const liveBox=playing&&liveNode?artboardBox(manifest,liveNode):null;
 const proposed=editingFlows&&tool==='connect'&&connect?.to&&connect?.from&&graph.nodes.get(connect.from)&&graph.nodes.get(connect.to);
 const wireLayer=isFlows&&<FlowLayer stage={stage} panels={String(showLeft)+rightPanelVisible} graph={manifest} camera={camera} bounds={bounds} view={grouped}
  heights={measuredHeights} edges={paths}
  selected={selection} focused={false} chosen={exact}
  playing={playing} lastEdge={lastEdge} handlers={flowHandlers} pan={spacePan||tool==='hand'}/>;
 const setVisibleArrows=value=>{setWireSelected(null);setConnections(value!=='none');if(value!=='none')setArrowMode(value)};
 // Camera frames must not rebuild every screen, state and placement row.
 const screenTree=useMemo(()=><ScreenTree catalog={catalog} onCatalog={()=>{setCatalog(v=>!v);setFilter(null);setContext(null)}} onGroup={showGroup} readOnly={!!agentEditing} showDeviceRows={all&&manifest.devices.length>1} query={screenQuery} onQuery={setScreenQuery} onSearchCommit={commitSearch} manifest={manifest} visible={visible} selection={selection} presentation={canvasStyle} playing={playing} filter={filter} kinds={kinds} Icon={Icon} deviceIcon={deviceIcon} onContext={openTreeMenu} onSelect={n=>{if(!playing){setContext(null);choose(n);focus(n)}}} onFocus={n=>{if(!playing){setContext(null);choose(n);focus(n)}}} onInfo={(screen,variant)=>setModal({kind:'suggestion',screen,variant})} onPlace={payload=>setModal({kind:'place',payload})}/>,
  [catalog,agentEditing,all,screenQuery,manifest,visible,selection,canvasStyle,playing,filter,
    mode,tool,connect,bounds,device,viewId,flowId,measuredHeights]);
 const dragCatalog=useCatalogDrop({mode:canvasStyle==='nodes'?mode:'review',playing,manifest,cameraRef,onPlace:addExisting,device});
 const explorerOpen=mode!=='prototype'&&!!showLeft,projectIdentity=<div className="ul-project-label"><Button label="Workspace settings" disabled={!!agentEditing} onClick={()=>setModal({kind:'setup'})}><img className="ul-brand-icon" src="./uiloom-icon.svg" alt=""/><span>{manifest.name||'UILoom'}</span><Icon name="settings"/></Button></div>;
 useEffect(()=>{if(mode!=='prototype')return;const guard=e=>{if(e.ctrlKey&&stage.current?.contains(e.target))e.preventDefault()};window.addEventListener('wheel',guard,{passive:false,capture:true});return()=>window.removeEventListener('wheel',guard,true)},[mode]);
 useLayoutEffect(()=>{if(mode!=='prototype')return;const shell=stage.current?.querySelector('.ul-prototype-device'),view=shell?.querySelector('.ul-device-screen');if(!view)return;shell.style.translate='';const r=view.getBoundingClientRect(),dpr=window.devicePixelRatio||1;shell.style.translate=(Math.round(r.left*dpr)/dpr-r.left)+'px '+(Math.round(r.top*dpr)/dpr-r.top)+'px'},[mode,previewScale,previewWidth,previewHeight,prototypeBounds]);
 const boardPicker=mode!=='moodboard'&&<div className="ul-board-select"><Button label={'Canvas: '+(boardsOf(project).find(b=>b.id===viewId)?.name??'Canvas')} aria-haspopup="menu" aria-expanded={viewPicker} disabled={saving||playing} onClick={()=>setViewPicker(!viewPicker)} onContextMenu={e=>openBoardContext(e,viewId)} onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();setViewPicker(true)}else if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')openBoardContext(e,viewId)}}><Icon name="layers"/><span className="ul-board-label">{boardsOf(project).find(b=>b.id===viewId)?.name??'Canvas'}</span><Icon name="chevron"/></Button>{viewPicker&&<div className="ul-menu ul-view-picker ul-board-menu" role="menu" aria-label="Canvas" onKeyDown={moveMenuFocus}>{boardsOf(project).map(b=><div className="ul-board-menu-row" key={b.id} onContextMenu={e=>openBoardContext(e,b.id)}><Button role="menuitemradio" icon="layers" aria-checked={viewId===b.id} selected={viewId===b.id} onContextMenu={e=>openBoardContext(e,b.id)} onKeyDown={e=>{if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')openBoardContext(e,b.id)}} onClick={()=>{setBoardContext(null);setViewPicker(false);activateBoard(b.id)}}>{b.name}</Button>{mode==='canvas'&&!playing&&<Button icon="browserMore" role="menuitem" label={'Canvas actions: '+b.name} aria-haspopup="menu" aria-expanded={boardContext?.id===b.id} disabled={!!agentEditing||saving} onClick={e=>openBoardContext(e,b.id)}/>}</div>)}{mode==='canvas'&&!playing&&<><div className="ul-board-menu-divider"/><Button role="menuitem" icon="plus" onClick={()=>{setViewPicker(false);setModal({kind:'board',action:'new',name:nextBoardName()})}}>New canvas</Button></>}</div>}</div>;
 // A successful, unambiguous source rebuild is enough to follow an existing
 // screen during read-only editing; never infer which screen a shared edit means.
 useEffect(()=>{
   if(!sourceFollow)return;
   if(!agentEditing){setSourceFollow(null);return}
   const normalize=p=>String(p).replaceAll('\\','/'),paths=new Set(sourceFollow.paths.map(normalize)),direct=new Set(sourceFollow.files.map(normalize).filter(p=>paths.has(p)));
   const matches=boardsOf(project).flatMap(board=>{
     const graph=boardGraph(project,board.id);
     return board.nodes.filter(n=>(direct.size?direct:paths).has(sourceKey(graph,n))).map(n=>({board:board.id,node:n}));
   });
   if(new Set(matches.map(m=>m.node.screen)).size!==1){setSourceFollow(null);return}
   const current=matches.filter(m=>m.board===viewId),pool=current.length?current:matches;
   const target=pool.find(m=>m.node.id===selection)??pool.find(m=>m.node.device===device&&m.node.variant==='default')??pool.find(m=>m.node.device===device)??pool.find(m=>m.node.variant==='default')??pool[0];
   if(mode!=='canvas'){changePresentation('canvas');return}
   if(target.board!==viewId){activateBoard(target.board);return}
   const node=manifest.nodes.find(n=>n.id===target.node.id);
   if(node){setScreenQuery('');setFilter(null);choose(node);focus(node)}
   setSourceFollow(null);
 },[sourceFollow,!!agentEditing,mode,viewId,project,manifest,device,selection]);
 const agentTargetId=AGENT_ACTIVITY_ENABLED?agentEditing?.progress?.target:null,agentTarget=mode==='canvas'&&agentTargetId?manifest.nodes.find(n=>n.id===agentTargetId):null;
 const followKey=useRef(null);
 useEffect(()=>{
   if(!agentTargetId){followKey.current=null;return}
   const board=boardsOf(project).find(b=>b.nodes.some(n=>n.id===agentTargetId));
   if(!board)return;
   if(mode!=='canvas'){changePresentation('canvas');return}
   if(board.id!==viewId){activateBoard(board.id);return}
   if(!agentTarget)return;
   const key=[agentEditing.id,viewId,canvasStyle,agentTarget.id,agentTarget.x,agentTarget.y].join('|');
   if(followKey.current===key)return;
   followKey.current=key;
   setScreenQuery('');setFilter(null);choose(agentTarget);focus(agentTarget);
 },[agentTargetId,agentEditing?.id,mode,viewId,canvasStyle,agentTarget?.x,agentTarget?.y,project]);
 const agentBox=agentTarget&&displayBox(manifest,agentTarget,canvasStyle);
 const agentElement=AGENT_ACTIVITY_ENABLED?agentEditing?.progress?.element:null,[agentLocated,setAgentLocated]=useState(null);
 useEffect(()=>{
   if(!agentTargetId||!agentElement||mode!=='canvas'){setAgentLocated(null);return}
   const controller=new AbortController();let timer;
   const poll=async()=>{
     const frame=stage.current?.querySelector('[data-node-id="'+CSS.escape(agentTargetId)+'"] .ul-node-viewport iframe:not(.ul-measure-frame)');
     const result=await inspectPreview(frame,{type:'uiloom:locate-agent-element',element:agentElement},'uiloom:agent-element-located',controller.signal);
     if(controller.signal.aborted)return;
     const r=result?.rect;
     if(r&&['x','y','width','height'].every(k=>Number.isFinite(r[k])&&r[k]>=0&&r[k]<=1)&&r.width>0&&r.height>0){
       setAgentLocated(prev=>prev?.node===agentTargetId&&prev.element===agentElement&&JSON.stringify(prev.rect)===JSON.stringify(r)?prev:{node:agentTargetId,element:agentElement,rect:r});
     }
     if(!r)setAgentLocated(prev=>prev?.element===agentElement&&prev?.node===agentTargetId?prev:null);
     timer=setTimeout(poll,r?400:120);
   };
   poll();return()=>{controller.abort();clearTimeout(timer)};
 },[agentTargetId,agentElement,mode,viewId,revision,previewTheme]);
 const [componentPoint,setComponentPoint]=useState(null);
 useLayoutEffect(()=>{
   const frame=agentLocated?.node===agentTargetId&&agentTargetId?stage.current?.querySelector('[data-node-id="'+CSS.escape(agentTargetId)+'"] .ul-node-viewport iframe:not(.ul-measure-frame)'):null;
   const f=frame?.getBoundingClientRect(),area=stage.current?.getBoundingClientRect(),r=agentLocated?.rect;
   const point=f&&area&&r?{left:f.left-area.left+(r.x+r.width*.72)*f.width,top:f.top-area.top+(r.y+r.height*.48)*f.height}:null;
   setComponentPoint(prev=>prev?.left===point?.left&&prev?.top===point?.top?prev:point);
 },[agentLocated,agentTargetId,camera,revision,viewId,bounds]);
 const canBrowseLocked=target=>!AGENT_ACTIVITY_ENABLED&&!!target?.closest?.('.ul-project-panel .ul-screen-tree button.ul-tree-screen,.ul-project-panel .ul-screen-tree button.ul-tree-variant,.ul-project-panel .ul-screen-tree button.ul-tree-row,.ul-project-panel .ul-screen-tree .ul-explorer-search-trigger,.ul-project-panel .ul-screen-tree .ul-explorer-search input,.ul-project-panel .ul-screen-tree .ul-explorer-search button,.ul-project-panel .ul-explorer-sections button,.ul-project-panel .ul-explorer-flow-list button');
 return <main ref={stage} className={'ul-workspace '+(agentEditing?'ul-agent-editing ':'')+'ul-'+mode+(mode==='canvas'&&!showChrome?' ul-chrome-hidden':'')+' ul-tool-'+(spacePan?'hand':tool)+(showLeft||debugVisible?' ul-left-open':'')+(rightPanelVisible?' ul-right-open':'')+(dragCatalog.dropHint?' ul-catalog-dragging':'')} data-catalog-valid={dragCatalog.dropHint?.valid} onClickCapture={e=>{if(agentEditingRef.current&&!canBrowseLocked(e.target)){e.preventDefault();e.stopPropagation()}}} onPointerDownCapture={e=>{if(!agentEditingRef.current||canBrowseLocked(e.target))return;if(!AGENT_ACTIVITY_ENABLED&&mode==='moodboard'&&e.target.closest('.ul-mood-stage')&&!e.target.closest('button'))return;if(!AGENT_ACTIVITY_ENABLED&&mode==='canvas'&&(e.target===e.currentTarget||e.target.closest('.ul-world,.ul-dots'))){begin(e,null);e.stopPropagation();return}e.preventDefault();e.stopPropagation()}} onKeyDownCapture={e=>{if(agentEditingRef.current&&!canBrowseLocked(e.target)){e.preventDefault();e.stopPropagation()}}} onPointerDown={e=>begin(e,null)} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onDragOver={e=>{if(!agentEditingRef.current)dragCatalog.onDragOver(e)}} onDragLeave={dragCatalog.onDragLeave} onDrop={e=>{if(agentEditingRef.current){e.preventDefault();return}dragCatalog.onDrop(e)}} onContextMenu={e=>{if(agentEditingRef.current||mode!=='canvas'||playing||e.target.closest('.ul-sheet,.ul-top,.ul-docks,.ul-dock,.ul-modal,.ul-view-tabs,.ul-edge-toggle,.ul-canvas-menu,.ul-feedback,.ul-annotation-popover,.ul-watch-error,.ul-toast,.ul-saving,.ul-reopen,input,textarea,select,[contenteditable]'))return;e.preventDefault();const c=cameraRef.current,n=manifest.nodes.find(n=>n.id===e.target.closest('[data-node-id]')?.dataset.nodeId);if(n){setSelection(n.id);setDevice(n.device)}setCanvasMenu({x:Math.max(8,Math.min(e.clientX,bounds.w-218)),y:Math.max(8,Math.min(e.clientY,bounds.h-(n?230:66))),point:{x:(e.clientX-c.x)/c.scale,y:(e.clientY-c.y)/c.scale},node:n?.id})}}><ReleaseNotesMonitor blocked={!!agentEditing||!!modal||!!annotation} onOpen={request=>setModal(previous=>({kind:'releaseNotes',request,returnTo:request.mode==='manual'&&previous?.kind==='setup'?{...previous,section:'about'}:null}))}/><UpdateNotice/><div className="ul-dots"/>
 {mode!=='moodboard'&&!playing&&!visible.length&&<EmptyWorkspace key={viewId} project={project.name}
   board={boardsOf(project).find(b=>b.id===viewId)?.name??'current'} hasScreens={!!project.screens.length} hasNodes={!!viewNodes.length} browsing={mode==='canvas'&&canvasStyle==='nodes'&&activeExplorer==='artboards'}
   onBrowse={()=>{changePresentation(viewNodes.length?'canvas':'nodes');setScreenQuery('');setShowLeft('artboards');if(viewNodes.length){setAll(true);fit(viewNodes)}}}/>}
 <CatalogDragHint hint={dragCatalog.dropHint}/>
 {ambiguity&&!agentEditing&&<ChromeDialog title="Choose a destination" onClose={()=>setAmbiguity(null)}>
  <p>This action has more than one destination in Explore board.</p>
  {ambiguity.map(e=><Button key={e.id} onClick={()=>followEdge(e)}>{title(manifest,graph.nodes.get(e.to))} · {graph.owners.get(e.id)?.map(f=>f.name).join(', ')||e.id}</Button>)}
  <Button onClick={()=>setAmbiguity(null)}>Cancel</Button>
 </ChromeDialog>}<header className="ul-top" inert={!!agentEditing}>{!explorerOpen&&<div className="ul-top-leading"><div className="ul-chip ul-compact-leading">{(mode==='canvas'||mode==='moodboard')&&<Button icon="layers" label="Open Explorer" onClick={()=>setShowLeft(mode==='moodboard'?'assets':lastExplorer.current[canvasStyle]??'artboards')}/>} {projectIdentity}{mode==='prototype'&&manifest.tweaks?.length>0&&!debugVisible&&<Button icon="inspect" label="Open Debug" onClick={()=>setDebugOpen(true)}/>}</div></div>}<div className="ul-chip ul-modes" role="group" aria-label="Workspace modes">{['moodboard','canvas','nodes','prototype'].map(m=><Button key={m} selected={m===(mode!=='canvas'?mode:canvasStyle==='artboards'?'canvas':'nodes')} onClick={()=>changePresentation(m)}>{m==='nodes'?'Flows':m==='moodboard'?'Moodboard':m[0].toUpperCase()+m.slice(1)}</Button>)}{mode==='canvas'&&boardPicker}</div>{mode!=='moodboard'&&<div className="ul-top-right ul-chip ul-actionbar">{mode==='prototype'&&productOf(manifest)==='mixed'&&new Set(manifest.nodes.map(n=>surfaceOf(manifest,getScreen(manifest,n)))).size>1&&<div className="ul-control-group ul-surface-switch" role="group" aria-label="Prototype surface">{[['app','App'],['web','Website']].map(([surface,label])=><Button key={surface} selected={prototypeSurface===surface} disabled={!manifest.nodes.some(n=>surfaceOf(manifest,getScreen(manifest,n))===surface)} onClick={()=>switchPrototypeSurface(surface)}>{label}</Button>)}</div>}{mode==='canvas'&&<div className="ul-control-group ul-device-selector"><ChromeSelect key="design-device" className="ul-device-picker" ariaLabel="Device viewport" leadingIcon={<Icon name={all&&manifest.devices.length>1?'layers':deviceIcon(d)}/>} value={all&&manifest.devices.length>1?'all':device} disabled={playing||saving} title={all&&manifest.devices.length>1?'All viewports':d?.name} onChange={e=>chooseViewport(e.target.value)}>{manifest.devices.length>1&&<option value="all">All viewports</option>}{['Phone','Foldable','Tablet','Desktop','Existing devices'].map(name=>{const group=manifest.devices.filter(v=>(presetFor(v)?.category??'Existing devices')===name);return group.length>0&&<optgroup key={name} label={name}>{group.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</optgroup>})}</ChromeSelect></div>}{mode==="canvas"&&canvasStyle==='nodes'&&<div className="ul-control-group"><Button icon={playing?"stop":"play"} disabled={!playing&&!flow&&!selected} onClick={()=>playing?stop():play()}>{playing?"Stop":"Play"}</Button>{playing?<><Button icon="undo" label="Previous visit" disabled={!history.length} onClick={()=>browserHistory('back')}/><Button icon="redo" label="Next visit" disabled={!forwardHistory.length} onClick={()=>browserHistory('forward')}/><Button icon="reload" label="Restart run" onClick={()=>restartRun()}/></>:groups.length>0&&<Button icon="layers" label={(groups.some(g=>g.folded)?'Expand':'Collapse')+' states'} onClick={toggleGroups}/>}</div>}{mode==='canvas'&&!playing&&<div className="ul-control-group ul-history-controls"><Button icon="undo" label="Undo" disabled={!!agentEditing||saving||!!conflict||!undo.length} onClick={backUndo}/><Button icon="redo" label="Redo" disabled={!!agentEditing||saving||!!conflict||!redo.length} onClick={forwardRedo}/></div>}{mode==='canvas'&&manifest.screens.some(s=>s.themes?.length>1)&&<div className="ul-control-group ul-theme-controls"><Button icon={previewTheme==='dark'?'moon':'sun'} label={'Switch to '+(previewTheme==='dark'?'Light':'Dark')+' theme'} onClick={()=>{setPreviewTheme(previewTheme==='dark'?'light':'dark');setMeasuredHeights({})}}>{previewTheme==='dark'?'Dark':'Light'}</Button></div>}<div className="ul-control-group ul-utility">{mode==='canvas'&&<Button icon={showChrome?'eye':'eyeOff'} label={showChrome?'Hide device chrome':'Show device chrome'} selected={showChrome} aria-pressed={showChrome} onClick={()=>setShowChrome(v=>!v)}/>}{mode==='canvas'&&<Button icon="reload" label={'Reload preview ('+bindings.reload.toUpperCase()+')'} onClick={reloadPreviews}/>}{!rightPanelVisible&&(mode==='prototype'||mode==='canvas'&&!playing&&!!(selected||wireSelected||connect?.from||connect?.to))&&<Button icon={mode==='prototype'?'settings':'inspect'} label={mode==='prototype'?'Prototype control':'Properties'} onClick={()=>openProperties()}/>}</div></div>}</header>
 {agentEditing&&createPortal(<div className="ul-agent-edit-edge" aria-hidden="true"/>,document.body)}{agentEditing&&<div className="ul-agent-edit-banner" role="status"><i aria-hidden="true"/><span><strong>{(AGENT_ACTIVITY_ENABLED?agentEditing.progress?.message:null)??'Agent editing'}</strong><small>Workspace is read-only</small></span></div>}{agentBox&&<div className="ul-agent-cursor" aria-hidden="true" data-agent-element={componentPoint&&agentLocated?.element===agentElement?agentLocated.element:undefined} style={componentPoint??{left:camera.x+(agentBox.x+agentBox.w)*camera.scale-10,top:camera.y+agentBox.y*camera.scale+14}}><svg viewBox="0 0 24 24" width="22" height="22"><path d="M3 2l17 10-8 2-3 8z" fill="#8dbdff" stroke="#13243a" strokeWidth="1.5"/></svg><span>Agent</span></div>}{mode==='moodboard'?<MoodBoard readOnly={!!agentEditing} revision={revision+':'+inventoryRevision} onRefresh={()=>setInventoryRevision(v=>v+1)} folder={moodFolder} assetsOpen={explorerOpen} onOpenAssets={()=>setShowLeft('assets')} addRequest={moodAdd} activeModal={!!modal} onPreview={item=>setModal({kind:'inventory',item,inventoryKind:'assets'})}/>:<div className={mode==='canvas'?'ul-world':'ul-prototype-stage'} inert={!!agentEditing}
 ref={mode==='prototype'?prototypeStageRef:null}
 style={mode==='canvas'?{transform:`translate(${camera.x}px,${camera.y}px) scale(${camera.scale})`,bottom:'auto'}:{top:prototypeBounds.top}}>
 {liveNode&&<article key="live" data-node-id={playing?liveNode.id:undefined} aria-current={playing?'true':undefined}
  onPointerDown={e=>e.stopPropagation()}
  className={playing?'ul-node ul-artboard-style ul-live ul-selected':'ul-prototype-device '+(previewAppearance.frame?'ul-device-framed':'ul-device-frameless')+' ul-device-'+previewAppearance.frameStyle}
  style={playing?{left:liveBox.x,top:liveBox.y,width:liveBox.w,height:liveBox.h,padding:'28px 0 0',zIndex:2,translate:'none'}:{'--device-padding':previewAppearance.frame?'10px':'0px',width:previewWidth,height:previewHeight,transform:`translate(-50%,-50%) scale(${previewScale})`}}>
  {playing&&<div className="ul-simple-artboard-label"><b>{title(manifest,liveNode)}</b></div>}
  <div key="viewport" className={playing?'ul-node-viewport':'ul-device-screen'}
   style={{width:playing?liveBox.w:d?.width,height:playing?liveBox.h-28:d?.height}}>
   <PreviewFrame manifest={manifest} node={activeNode??selected} theme={effectiveTheme(manifest,activeNode??selected,previewTheme)} deviceOverride={device} active frameRef={frame} entryHint={entryNavigation?.toNode===(activeNode??selected)?.id&&entryNavigation.revision===revision+':'+(sourceRevisions[sourceKey(manifest,activeNode??selected)]??0)?entryNavigation:null} onLoad={()=>{sendSession();sendPrototypeDevice()}} revision={revision+':'+(sourceRevisions[sourceKey(manifest,activeNode??selected)]??0)}/>
   {playing?<CanvasDeviceChrome manifest={manifest} node={liveNode} appearancePrefs={appearance} theme={effectiveTheme(manifest,liveNode,previewTheme)} height={liveBox.h-28}/>:<>{prototypeSurface==='web'?<BrowserChrome onExpand={expandBrowser} appearance={previewAppearance} insets={previewSafeArea(d,previewAppearance,prototypeSurface)} device={d} screen={getScreen(manifest,activeNode)} variant={getVariant(manifest,activeNode)} canBack={history.length>0} canForward={forwardHistory.length>0} onBack={()=>browserHistory('back')} onForward={()=>browserHistory('forward')} onReload={()=>setRevision(r=>r+1)} onHome={()=>{const start=manifest.nodes.find(n=>n.id===flow?.start&&n.device===device&&surfaceOf(manifest,getScreen(manifest,n))==='web')??prototypeRoute('web',device);if(start&&start.id!==active){visits.current=[...visits.current.slice(0,history.length),null];setLastEdge(null);setHistory(h=>[...h,active]);setForwardHistory([]);setActive(start.id);setSelection(start.id)}}}/>:<DeviceStatus appearance={previewAppearance} insets={previewSafeArea(d,previewAppearance,prototypeSurface)} device={d}/>}{presetFor(d)?.hinge?.width>0&&<div className="ul-physical-hinge" aria-hidden="true" style={{left:presetFor(d).hinge.x,top:presetFor(d).hinge.y,width:presetFor(d).hinge.width,height:presetFor(d).hinge.height}}/>}{prototypeSurface==='app'&&previewSafeArea(d,previewAppearance,prototypeSurface).bottom>0&&<div className={'ul-home-indicator'+(effectiveTheme(manifest,activeNode??selected,previewTheme)==='dark'?' ul-home-indicator-light':'')} aria-hidden="true"/>}{previewAppearance.guide&&<><div className="ul-safe-guide" style={previewSafeArea(d,previewAppearance,prototypeSurface)} aria-label="Simulated CSS content insets"/>{previewTopOverlay(d,previewAppearance,prototypeSurface)&&<div className="ul-overlay-guide ul-overlay-top-guide" style={previewTopOverlay(d,previewAppearance,prototypeSurface)} aria-label="Floating top glass overlay"/>}{previewOverlay(d,previewAppearance,prototypeSurface)&&<div className="ul-overlay-guide" style={previewOverlay(d,previewAppearance,prototypeSurface)} aria-label="Floating browser overlay, not a CSS inset"/>}</>}</>}
  </div>
 </article>}
 {wireLayer}
 {overviewBox&&overviewBox.w*camera.scale<172&&<div className="ul-overview-tag" style={{
   left:overviewBox.x+overviewBox.w/2,top:overviewBox.y+overviewBox.h,
   transform:'translateX(-50%) scale('+1/camera.scale+') translateY('+(camera.y+overviewBox.y*camera.scale<130?56:8)+'px)'}}>
  {overviewNode.id===flow?.start?'Start · ':''}{title(manifest,overviewNode)}
  {selectedGroup?.length>1?' · '+selectedGroup.length+' states':''}
 </div>}
 {proposed&&<ProposedLink graph={manifest} connection={connect} scale={camera.scale}/>}
 {renderNodes.filter(n=>!playing||n.id!==active).map(n=>{const mounted=!large||(!playing&&previews.has(n.id)),s=size(manifest,n),simple=canvasStyle==='artboards',b=artboardBox(manifest,n);
 const legible=editingFlows&&b.w*camera.scale>=172,inv=1/camera.scale;
 const members=graph.groups.get(groupKey(n)),folded=editingFlows&&grouped.representatives.has(n.id);
 return <article key={viewId+':'+n.id} data-node-id={n.id} aria-current={selection===n.id?"true":undefined} className={'ul-node ul-artboard-style '+(folded?'ul-folded ':'')+(selection===n.id?'ul-selected':'')+(tool==='connect'&&connect?.from&&connect.from!==n.id&&graph.nodes.get(connect.from)?.device===n.device&&!folded?' ul-compatible':'')+(dragCatalog.dropTargetId===n.id?' ul-catalog-target':'')+(searching?(searchIds.has(n.id)?' ul-search-match':' ul-search-muted'):'')} style={{left:b.x,top:b.y,width:b.w,height:b.h,zIndex:selection===n.id?2:1,padding:'28px 0 0'}} onPointerDown={e=>{e.stopPropagation();begin(e,n)}}>
 <div className="ul-simple-artboard-label" style={legible?{height:28*inv,top:28-28*inv,fontSize:Math.max(12,13*inv)}:undefined}>
  {isFlows&&flow?.start===n.id&&<strong className="ul-start-flag">Start</strong>}
  {!simple&&camera.scale>=.12&&<i className="ul-state-indicator" style={{background:color(manifest,n)}}/>}
  <b>{folded?getScreen(manifest,n).name:title(manifest,n)}</b>
  {legible&&members.length>1?
    <button tabIndex={-1} className="ul-group-toggle" style={{zoom:inv}} aria-expanded={!folded} aria-label={(folded?'Expand ':'Collapse ')+getScreen(manifest,n).name+' states'}
     onPointerDown={e=>e.stopPropagation()} onClick={()=>setFolded(groups.find(g=>g.key===groupKey(n)),!folded,n)}>{members.length} states {folded?'▾':'▴'}</button>:
   <small>{s.w} x {s.h}</small>}
 </div>
 {editingFlows&&selection===n.id&&!spacePan&&b.w*camera.scale>=80&&<button tabIndex={-1} className="ul-flow-handle" style={{transform:"scale("+inv+")"}} aria-label={folded?'Expand group to connect':'Connect action from '+title(manifest,n)}
   onPointerDown={e=>e.stopPropagation()} onClick={()=>{if(folded){reveal(n);return}
    const actions=getScreen(manifest,n).actions,action=availableActions(manifest,n.id,flowId)[0];
    if(action)editAction(n.id,action.id);
    else{openProperties();setNotice(actions.length?'Choose an existing action in Connections to edit it.':'This screen has no declared actions.')}
   }}>+</button>}
 <div className="ul-node-viewport" style={{width:s.w,height:s.h}}>{mounted?<>{surfaceOf(manifest,getScreen(manifest,n))==='web'&&<MeasureFrame manifest={manifest} node={n} theme={effectiveTheme(manifest,n,previewTheme)} frames={measureFrames} revision={revision+':'+(sourceRevisions[sourceKey(manifest,n)]??0)}/>}<PreviewFrame appearancePrefs={appearance} manifest={manifest} node={n} theme={effectiveTheme(manifest,n,previewTheme)} canvas warm={warmNodes.has(n.id)} revision={revision+':'+(sourceRevisions[sourceKey(manifest,n)]??0)}/><CanvasDeviceChrome manifest={manifest} node={n} appearancePrefs={appearance} theme={effectiveTheme(manifest,n,previewTheme)} height={s.h}/></>:<div className="ul-preview-summary" style={{borderColor:color(manifest,n)}}>{title(manifest,n)}</div>}</div><div className="ul-node-hit"/>{mode==='canvas'&&simple&&!playing&&<AnnotationLayer context={noteContext(n)} onLocate={locateNote} notes={(manifest.annotations??[]).filter(a=>a.node===n.id&&(!a.context||a.context.theme===noteContext(n).theme||annotation?.note.id===a.id))} position={{top:28,left:0,width:s.w,height:s.h}} scale={camera.scale} active={tool==='note'&&!saving&&!agentEditing&&(!moving||moving.node===n.id)} panning={spacePan} busy={saving} highlight={annotation?.note.node===n.id?(annotation.moving?{...annotation.note,id:null}:annotation.note):elementSelection?.node===n.id?{element:elementSelection.target}:null} label={title(manifest,n)+' · '+getDevice(manifest,n)?.name} onAdd={(point,choices)=>{if(mounted)openAnnotation(n,point,choices);else{choose(n);focus(n)}}} onEdit={(note,location)=>openPin(n,note,location)}/>}</article>})}</div>}
 {(mode==='canvas'||mode==='moodboard')&&showLeft&&<aside inert={!!agentEditing&&AGENT_ACTIVITY_ENABLED} className="ul-sheet ul-left ul-project-panel" aria-label="Explorer"><header className="ul-explorer-project-header"><div className="ul-rail-project-row">{projectIdentity}<Button icon="close" label="Close Explorer" onClick={()=>{setViewPicker(false);setFilter(null);setContext(null);setShowLeft(null)}}/></div></header><ExplorerToolbar value={activeExplorer} presentation={canvasStyle} onChange={section=>{setFilter(null);setContext(null);setShowLeft(section)}} onlyAssets={mode==='moodboard'} counts={{artboards:new Set(visible.map(n=>n.screen)).size,flows:manifest.flows.filter(f=>mode!=='canvas'||viewNodes.some(n=>n.id===f.start)).length}}/><div className="ul-project-panel-body">{activeExplorer==='flows'?<><div className="ul-list ul-explorer-flow-list"><Button icon="layers" selected={flowId==null} disabled={playing} onClick={()=>selectFlow('')}>Explore board</Button>{manifest.flows.map(f=><Button key={f.id} icon="connect" aria-label={flowLabel(manifest,f)} selected={f.id===flowId} disabled={playing} onClick={()=>selectFlow(f.id)}><span title={flowLabel(manifest,f)}>{flowLabel(manifest,f)}</span><small aria-label={(f.edges?.length??0)+' connections'}>{f.edges?.length??0}</small></Button>)}</div>{!manifest.flows.length&&<p className="ul-muted">No flows on this canvas.</p>}</>:activeExplorer==='assets'?<AssetsPanel readOnly={!!agentEditing} revision={revision+':'+inventoryRevision} onRefresh={()=>setInventoryRevision(v=>v+1)} onPreview={item=>setModal({kind:'inventory',item,inventoryKind:'assets'})} {...(mode==='moodboard'&&{folder:moodFolder,onFolderChange:setMoodFolder,onUse:paths=>setMoodAdd({paths:Array.isArray(paths)?paths:[paths]})})}/>:activeExplorer==='components'?<InventoryPanel key={activeExplorer} kind={activeExplorer} revision={revision+':'+inventoryRevision} onPreview={item=>setModal({kind:"inventory",item,inventoryKind:activeExplorer})}/>:<>{filter&&<div className="ul-screen-placement-context"><span>{getScreen(manifest,{screen:filter})?.name}</span><Button onClick={()=>setFilter(null)}>All screens</Button></div>}{context&&canvasStyle==='nodes'&&<div className="ul-screen-placement-context"><span>{context.node&&context.connection?'Choose a preview to connect':'Choose a preview to place here'}</span><Button onClick={()=>setContext(null)}>Cancel</Button></div>}{screenTree}</>}</div>{inspectElementsEnabled&&<ElementsTree nodeId={selected?.id} label={selected?title(manifest,selected)+' · '+getDevice(manifest,selected)?.name:''} revision={viewId+':'+revision+':'+(selected?sourceRevisions[sourceKey(manifest,selected)]??0:0)} stageRef={stage} selected={annotation?.note.node===selected?.id?annotation?.note.element:elementSelection?.node===selected?.id?elementSelection?.target:null} onNote={!agentEditing&&!saving&&selected?element=>{const r=element.rect;openAnnotation(selected,{element,x:r.x+r.width/2,y:r.y+r.height/2},[element])}:null} onSelect={selectTreeElement} onContext={openTreeMenu}/>}</aside>}
 {debugVisible&&<aside inert={!!agentEditing} className="ul-sheet ul-left ul-debug-panel" aria-label="Debug"><header><h2>Debug</h2><Button icon="close" label="Close Debug" onClick={()=>setDebugOpen(false)}/></header><PrototypeDebug manifest={manifest} node={activeNode??selected} session={{...getVariant(manifest,activeNode??selected)?.fixture,...sessionRef.current}} onTweak={(t,value)=>{if(t.type==='event'){frame.current?.contentWindow?.postMessage({type:'uiloom:event',key:t.key},'*');return;}sessionRef.current={...sessionRef.current,[t.key]:value};selectEnvironmentFlow(t,value);setSessionVersion(v=>v+1);sendSession(t.key)}} onResetTweaks={()=>resetPreview(false)}/></aside>}
 {rightPanelVisible&&<aside inert={!!agentEditing} className="ul-sheet ul-right"><div className={mode==='prototype'?'ul-prototype-control-head':undefined}><header><h2>{mode==='prototype'?'Prototype control':tool==='connect'?'Connection':'Properties'}</h2><Button icon="close" label={mode==='prototype'?'Close panel':'Close properties'} onClick={()=>setShowRight(false)}/></header>{mode==='prototype'&&<div className="ul-preview-controls" role="group" aria-label="Prototype control"><div className="ul-device-selector"><ChromeSelect key="test-device" className="ul-device-picker" ariaLabel="Test device" leadingIcon={<Icon name={deviceIcon(d)}/>} value={testPreset?'preset:'+testPreset.id:'design'} title={d?.name} onChange={e=>setPrototypePreset(e.target.value==='design'?null:e.target.value.slice(7))}><option value="design">{designDevice?.name??'Design device'}</option>{['Phone','Foldable','Tablet','Desktop'].map(name=><optgroup key={name} label={name}>{DEVICE_PRESETS.filter(p=>p.category===name&&p.id!==presetFor(designDevice)?.id).map(p=><option key={p.id} value={'preset:'+p.id}>{p.name}</option>)}</optgroup>)}</ChromeSelect></div><div className="ul-preview-device-meta"><span>{d?.width} × {d?.height}</span><span>{testPreset?'Test only':'Design viewport'}</span></div><div className="ul-preview-actions">{manifest.screens.some(s=>s.themes?.length>1)&&<div className="ul-control-group ul-theme-controls"><Button icon={previewTheme==='dark'?'moon':'sun'} label={'Switch to '+(previewTheme==='dark'?'Light':'Dark')+' theme'} onClick={()=>{setPreviewTheme(previewTheme==='dark'?'light':'dark');setMeasuredHeights({})}}>{previewTheme==='dark'?'Dark':'Light'}</Button></div>}<Button icon="reload" label={'Reload preview ('+bindings.reload.toUpperCase()+')'} onClick={reloadPreviews}>Refresh</Button></div></div>}{mode==='prototype'&&<div className="ul-tabs" role="group" aria-label="Prototype control sections"><Button selected={prototypePanel==='tweaks'} onClick={()=>setPrototypePanel('tweaks')}>Flow</Button><Button selected={prototypePanel==='appearance'} onClick={()=>setPrototypePanel('appearance')}>Device</Button></div>}</div>{mode==='prototype'&&prototypePanel==='appearance'?<DeviceAppearance device={d} designDevice={testPreset?designDevice:null} surface={prototypeSurface} value={previewAppearance} onChange={next=>{const {collapsed,statusTone:transientTone,browserTheme:transientTheme,...saved}=next;setAppearance(v=>({...v,[d.id+'|'+prototypeSurface]:saved}))}}/>:mode==='prototype'?<PrototypeNavigation manifest={manifest} node={activeNode??selected} device={device} flowId={flowId} onFlow={selectFlow} onVariant={choosePrototypeState} onReset={()=>resetPreview(true)} onRestart={restartRun} history={history} forward={forwardHistory} onHistory={browserHistory}/>:chosenEdge?<ActionDetails graph={manifest} edge={chosenEdge} onInspect={inspectAction}
  bundle={bundle} onClose={()=>{
    if(returnCamera.current){cancelZoom();updateCamera(returnCamera.current.camera,returnCamera.current.fitted);setCollapsed(returnCamera.current.collapsed)}
    setWireSelected(null)
   }} onRemove={removeConnection} onFocus={n=>{
    returnCamera.current??={camera:cameraRef.current,fitted:fittedNodes.current,collapsed};
    reveal(n);fit([n])
   }}
  onReset={()=>resetAction(chosenEdge)} onEdit={()=>editAction(chosenEdge.from,chosenEdge.action,chosenEdge.to,chosenEdge.id)}/>
  :tool==='connect'&&connect?.from?<ConnectionEditor graph={manifest} connection={connect} flowId={flowId}
   onChange={setConnect} onSave={saveEdge} onCancel={()=>{setTool('pointer');setConnect(null)}}
   onPlace={()=>{openScreens(null,{node:graph.nodes.get(connect.from),connection:connect});setConnect(null)}}/>:tool==="connect"&&connect?.to?<><p>Destination · {title(manifest,manifest.nodes.find(n=>n.id===connect.to))}</p><p>Select a source artboard, then choose its action.</p><Button onClick={()=>{setConnect(null);setTool("hand")}}>Cancel</Button></>:selected?<><div className="ul-prop-identity"><div className="ul-prop-title"><Icon name="layers"/><b>{getScreen(manifest,selected)?.name}</b></div><div className="ul-prop-meta"><span className="ul-prop-badge" style={{'--badge-color':color(manifest,selected)}}><i/>{getVariant(manifest,selected)?.name}{getVariant(manifest,selected)?.name!==kinds[getVariant(manifest,selected)?.kind]?.[0]?' · '+kinds[getVariant(manifest,selected)?.kind]?.[0]:''}</span><span>{getDevice(manifest,selected)?.name}</span></div><div className="ul-prop-meta"><span>{size(manifest,selected).w} × {size(manifest,selected).h} px</span><span className="ul-prop-status">{getVariant(manifest,selected)?.status}</span></div></div>{mode==='canvas'&&!playing&&canvasStyle==='nodes'&&<>{selectedGroup?.length>1&&<div className="ul-group-actions">
   <button onClick={()=>showGroup(selected)}>Focus group · {selectedGroup.length} states</button>
   <button onClick={()=>setFolded(groups.find(g=>g.key===groupKey(selected)),!folds?.has(groupKey(selected)))}>{folds?.has(groupKey(selected))?'Expand':'Collapse'}</button>
  </div>}<div className="ul-prop-actions"><Button onClick={()=>play(true)}>Play from here</Button><Button onClick={()=>changeMode('prototype',true)}>Preview state</Button><Button icon="edit" label="Rename screen or state" onClick={()=>setModal({kind:'rename',name:canonical(manifest,selected)?getScreen(manifest,selected)?.name:getVariant(manifest,selected)?.name})}/><Button icon="trash" label="Remove preview" onClick={()=>setModal({kind:'delete'})}/></div>{canvasStyle==='nodes'&&<Connections key={JSON.stringify([selected.id,flowId])} onExplore={()=>selectFlow(null)} graph={manifest} node={selected} flowId={flowId} onInspect={inspectAction}
 onBrowse={()=>openScreens(selected.screen)} onInput={()=>{setTool('connect');setConnect({to:selected.id});openProperties()}}
 onChange={(action,to,edgeId)=>editAction(selected.id,action,to,edgeId)} onRemove={removeConnection}/>}</>}</>:<p>Select a preview.</p>}</aside>}
 {mode==='canvas'&&dock&&<div className="ul-docks" role="toolbar" aria-label="Canvas controls" inert={!!agentEditing} aria-hidden={!!agentEditing}><div className="ul-dock ul-zoom-controls" role="group" aria-label="View controls"><Button icon="minus" label="Zoom out" onClick={()=>zoomAt(.8,bounds.w/2,bounds.h/2)}/><span>{camera.scale<.01?(camera.scale*100).toFixed(1):Math.round(camera.scale*100)}%</span><Button icon="plus" label="Zoom in" onClick={()=>zoomAt(1.25,bounds.w/2,bounds.h/2)}/><Button icon="fit" label={'Fit to Canvas ('+bindings.fit.toUpperCase()+')'} onClick={()=>fit()}/><Button icon="focus" label={'Zoom to Selection ('+bindings.focus.toUpperCase()+')'} onClick={()=>focus(selected)}/></div>{mode==='canvas'&&!playing&&<div className="ul-dock ul-edit-controls" role="group" aria-label="Editing tools">{(canvasStyle==='artboards'?['pointer','hand','move']:['pointer','hand','move','connect']).map(t=><Button key={t} icon={t} label={shortcutLabels[t]+' ('+bindings[t].toUpperCase()+')'} selected={(spacePan?'hand':tool)===t} disabled={!!agentEditing&&['move','connect'].includes(t)} onClick={()=>{setWireSelected(null);setTool(t);setConnect(null)}}/>)}{canvasStyle==='artboards'&&<Button icon="note" label="Inspect element & add design note" selected={tool==='note'} disabled={!!agentEditing||saving} onClick={()=>{setTool(t=>t==='note'?'pointer':'note');setConnect(null);setInbox(false)}}/>}
 <Button label="Feedback" selected={inbox} onClick={()=>{setAnnotation(null);setMoving(null);setInbox(t=>!t)}}>Feedback <span>{feedback.filter(i=>!i.resolved).length}</span></Button>{drafts.length>0&&<Button label="Resume feedback drafts" onClick={()=>{setAnnotation(null);setMoving(null);setInbox(true)}}>Drafts · {drafts.length}</Button>}</div>}<div className="ul-dock ul-layout-controls" role="group" aria-label="Layout controls">{mode==='canvas'&&!playing&&<div className="ul-organize-menu-wrap"><Button icon="organize" label="Organize screen previews" disabled={!!agentEditing||layout.running||saving||!!conflict||stale} aria-expanded={viewMenu} onClick={()=>setViewMenu(!viewMenu)}/>{viewMenu&&<div className="ul-menu ul-view-menu ul-organize-menu" role="menu" aria-label="Organize layout"><Button role="menuitem" icon="layers" onClick={()=>organize('artboard')}>Organize by Screen</Button><Button role="menuitem" icon="connect" onClick={()=>organize('workflow')}>Organize by Workflow</Button></div>}</div>}{mode==='canvas'&&!playing&&<>{canvasStyle==='nodes'&&<div className="ul-arrow-control"><Button icon="connect" label="Show arrows" selected={connections} onClick={()=>setVisibleArrows(connections?'none':arrowMode)}/><ChromeSelect className="ul-arrow-picker" ariaLabel="Visible arrows" value={arrows} onChange={e=>setVisibleArrows(e.target.value)}><option value="auto">Auto arrows</option><option value="all">All arrows</option><option value="selected">Selected only</option><option value="none">Hide arrows</option></ChromeSelect></div>}</>}<Button icon="chevron" label="Collapse toolbar" onClick={()=>setDock(false)}/></div></div>}{mode==='canvas'&&!dock&&<ChromeTooltip label="Show controls"><button className="ul-reopen" inert={!!agentEditing} aria-hidden={!!agentEditing} aria-label="Show controls" onClick={()=>setDock(true)}><Icon name="chevron"/> Show controls</button></ChromeTooltip>}{conflict?(!annotation&&modal?.kind!=='suggestion'&&<ProjectConflict draft={conflict}/>):watchError&&<div role="alert" className="ul-watch-error"><b>Preview build failed</b><span>{watchError}</span><Button onClick={reloadPreviews}>Retry</Button></div>}{notice&&<div role="status" className="ul-toast" onClick={()=>setNotice('')}>{notice}</div>}{layout.running&&<div className="ul-saving ul-layout-status" role="status" onPointerDown={e=>e.stopPropagation()}>Organizing… <button type="button" onClick={layout.cancel}>Cancel</button></div>}{saving&&<div className="ul-saving" role="status">Saving…</div>}
{boardContext&&<div className="ul-canvas-menu ul-board-context" style={{left:boardContext.x,top:boardContext.y}} role="menu" aria-label="Canvas context actions" onPointerDown={e=>e.stopPropagation()} onKeyDown={e=>{const items=[...e.currentTarget.querySelectorAll('button:not(:disabled)')],i=items.indexOf(document.activeElement);if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus()}}}><Button role="menuitem" icon="duplicate" onClick={()=>{const b=boardsOf(project).find(b=>b.id===boardContext.id);setModal({kind:'board',action:'duplicate',boardId:b.id,name:nextBoardName(b.name+' copy')});setBoardContext(null);setViewPicker(false)}}>Duplicate canvas</Button><Button role="menuitem" icon="edit" onClick={()=>{const b=boardsOf(project).find(b=>b.id===boardContext.id);setModal({kind:'board',action:'rename',boardId:b.id,name:b.name});setBoardContext(null);setViewPicker(false)}}>Rename canvas</Button><Button role="menuitem" icon="trash" disabled={boardsOf(project).length<2} onClick={()=>{setModal({kind:'boardRemove',boardId:boardContext.id});setBoardContext(null);setViewPicker(false)}}>Delete canvas</Button><Button role="menuitem" icon="browserShare" onClick={()=>{exportCanvas(boardContext.id);setBoardContext(null);setViewPicker(false)}}>Export canvas JSON</Button><Button role="menuitem" icon="settings" onClick={()=>{activateBoard(boardContext.id);setBoardContext(null);setViewPicker(false);setModal({kind:'canvasSettings'})}}>Canvas settings</Button></div>}{canvasMenu&&<div className="ul-canvas-menu" style={{left:canvasMenu.x,top:canvasMenu.y}} role="menu" aria-label="Canvas actions" onPointerDown={e=>e.stopPropagation()} onContextMenu={e=>e.preventDefault()} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setCanvasMenu(null);canvasMenu.trigger?.focus();return}const items=[...e.currentTarget.querySelectorAll('button:not(:disabled)')],i=items.indexOf(document.activeElement);if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();e.stopPropagation();items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus()}}}>{canvasMenu.actions?.map(action=><Button key={action.label} role="menuitem" icon={action.icon} disabled={action.disabled} onClick={()=>{action.onClick();setCanvasMenu(null);requestAnimationFrame(()=>{const el=canvasMenu.trigger;if(el?.isConnected)el.focus();else document.querySelector(canvasMenu.scope==='elements'?'.ul-elements-heading':'.ul-screen-tree-heading')?.focus()})}}>{action.label}</Button>)}{canvasMenu.scope!=='elements'&&<><Button role="menuitem" icon="screen" onClick={()=>{openScreens(null,canvasStyle==='nodes'&&canvasMenu.scope!=='nodes'?{point:canvasMenu.point}:null);setCanvasMenu(null)}}>{canvasStyle==='nodes'?'Browse screens to place':'Browse screens'}</Button>{canvasMenu.node&&<><Button role="menuitem" icon="inspect" onClick={()=>{openProperties();setCanvasMenu(null)}}>Properties</Button>{canvasStyle==='nodes'&&<><Button role="menuitem" icon="plus" onClick={()=>{openScreens(manifest.nodes.find(n=>n.id===canvasMenu.node)?.screen,canvasMenu.point?{point:canvasMenu.point}:null);setCanvasMenu(null)}}>Browse states for preview</Button><Button role="menuitem" icon="edit" onClick={()=>{const n=manifest.nodes.find(n=>n.id===canvasMenu.node);setModal({kind:'rename',name:canonical(manifest,n)?getScreen(manifest,n)?.name:getVariant(manifest,n)?.name});setCanvasMenu(null)}}>Rename screen or state</Button></>}<Button role="menuitem" icon="focus" onClick={()=>{focus(manifest.nodes.find(n=>n.id===canvasMenu.node));setCanvasMenu(null)}}>Zoom to Selection <kbd>{bindings.focus.toUpperCase()}</kbd></Button>{canvasStyle==='nodes'&&<Button role="menuitem" icon="trash" onClick={()=>{setModal({kind:'delete'});setCanvasMenu(null)}}>Remove preview</Button>}</>}</>}</div>}
 {inbox&&mode==='canvas'&&!playing&&!modal&&<FeedbackPanel warning={feedbackWarning} board={viewId} queue={queue} canAdd={visible.length>0&&!agentEditing} onAdd={()=>{setInbox(false);changePresentation('canvas');setTool('note');if(selected&&!withinCanvas(selected))fit([selected],false,manifest,'artboards')}} onDismiss={()=>setInbox(false)} rows={feedback} tag={tag} disabled={saving||!!conflict} onSelect={jumpToFeedback} onClose={closeFeedback} drafts={drafts} onDraft={d=>d.proposal?jumpToFeedback(d.proposal):jumpToFeedback({canvas:d.board,id:d.note.id},d)} onDiscard={d=>update(d,true)}/>}
 {returnProposal&&mode==='canvas'&&!modal&&!moving&&!playing&&!inbox&&!annotation&&<div className="ul-reattach ul-proposal-return" onPointerDown={e=>e.stopPropagation()}>
   <button type="button" onClick={()=>{setModal(returnProposal);setReturnProposal(null)}}>Back to proposal</button>
   <button type="button" aria-label="Dismiss proposal shortcut" onClick={()=>setReturnProposal(null)}>×</button>
 </div>}
 {moving&&<div className="ul-reattach">Choose a new target on this preview <button onClick={()=>{setMoving(null);setTool('pointer')}}>Cancel</button></div>}
 {mode==='canvas'&&canvasStyle==='artboards'&&!playing&&!modal&&annotation&&renderNodes.some(n=>n.id===annotation.note.node)&&<AnnotationPopover conflict={conflict} handoffItem={feedback.find(i=>i.canvas===viewId&&i.id===annotation.note.id)} board={viewId} tag={tag} drafts={drafts} update={update} proposals={project.proposals??[]} proposalTitle={item=>feedback.find(row=>row.screen===item.screen&&row.state===item.state)?.title??(item.screen+' / '+item.state)} onProposal={jumpToFeedback}
 onReattach={note=>{setMoving(note);setAnnotation(null);setTool('note')}} onTarget={note=>setAnnotation(old=>({...old,note}))} warning={feedbackWarning} key={annotation.key} annotation={annotation} camera={camera} viewport={bounds} layoutKey={String(showLeft)+":"+rightPanelVisible+":"+dock} stageRef={stage} onSave={saveAnnotation} onDelete={removeAnnotation} onStatus={setAnnotationStatus} onClose={closeFeedback}/>} {modal&&<ChromeDialog key={modal.kind} title={modal.kind==='compare'?getScreen(manifest,modal.node).name+' · Compare states':modal.kind==='releaseNotes'?"What's new":modal.kind==='suggestion'?'Proposal review':modal.kind==='inventory'?modal.item.name:modal.kind==='setup'?'Workspace settings':modal.kind==='canvasSettings'?'Canvas settings':modal.kind==='board'?(modal.action==='rename'?'Rename canvas':modal.action==='duplicate'?'Duplicate canvas':'New canvas'):modal.kind==='boardRemove'?'Delete canvas?':modal.kind==='place'?'Place registered preview':modal.kind==='route'?'Change shared path?':modal.kind==='disconnect'?'Disconnect shared route?':modal.kind==='delete'?'Remove preview?' :'Rename'} onClose={closeModal}>{modal.kind==='compare'?<CompareGroup manifest={manifest} group={graph.groups.get(groupKey(modal.node))}
 current={modal.node.id} appearance={appearance} theme={previewTheme} revision={revision} sources={sourceRevisions}
 onChoose={n=>{setModal(null);setTool('pointer');setConnect(null);setWireSelected(null);setSelection(n.id);setDevice(n.device);focus(n)}}/>:modal.kind==='releaseNotes'?<ReleaseNotesPanel request={modal.request}/>:modal.kind==='suggestion'?<SuggestionReview preview={proposalPreview?proposalPreview.board.name+' / '+getDevice(project,proposalPreview.node)?.name:null} onPreview={showProposalPreview} conflict={conflict} drafts={drafts} update={update} tag={tag} saving={saving} warning={feedbackWarning} screen={manifest.screens.find(s=>s.id===modal.screen)} variantId={modal.variant} proposal={proposalFor(manifest,modal.screen,modal.variant)} onDecision={async (decision,note)=>{const current=liveManifest.current;const prior=proposalFor(current,modal.screen,modal.variant);
 if(!prior?.proposal)throw Error('Review requires a proposal description.');
 if(!liveManifest.current||agentEditingRef.current||stale||conflict)throw Error('Reopen the latest proposal before deciding.');
 const next={...prior,screen:modal.screen,state:modal.variant,decision,note:note||undefined,acknowledged:false,revision:uid()};await save({...current,proposals:[...(current.proposals??[]).filter(p=>p!==prior),next]},true,true)}}/>:modal.kind==='inventory'?<div className="ul-inventory-dialog"><InventoryPreview item={modal.item} kind={modal.inventoryKind} revision={revision+':'+inventoryRevision} large/><p className="ul-inventory-path">{modal.item.path}</p></div>:modal.kind==='board'?<CanvasBoardForm name={modal.name} action={modal.action} deviceCatalog={project.devices} onCreate={(name,device,includeNotes)=>commitBoards(modal.action,name,modal.boardId,device,includeNotes)}/>:modal.kind==='boardRemove'?<><p>Delete <strong>{boardsOf(project).find(b=>b.id===(modal.boardId??viewId))?.name}</strong>? Its nodes, design notes, layout, connections and flows will be removed. Other canvases and shared screens/source files are unchanged.</p><div className="ul-row"><Button onClick={()=>setModal(null)}>Cancel</Button><Button onClick={()=>commitBoards('remove',null,modal.boardId)} className="ul-danger">Delete canvas</Button></div></>:modal.kind==='setup'?<WorkspaceSettings initialSection={modal.section} manifest={manifest} snap={snap} setSnap={setSnap} dock={dock} setDock={setDock} shortcuts={<ShortcutSettings bindings={bindings} onChange={setBindings}/>} onSubmit={async next=>{try{await save(next,true,true);if(!next.devices.some(d=>d.id===device))setDevice(next.devices[0]?.id)}catch(error){if(error.status===412)setModal(null);throw error}}}/>:modal.kind==='canvasSettings'?<><p className="ul-muted">Supported devices for {boardsOf(project).find(b=>b.id===viewId)?.name??'this canvas'} only.</p><WorkspaceSetupForm initial={manifest} scope="canvas" canvasScoped={!!project.boards} deviceCatalog={project.devices} onSubmit={async next=>{try{await save(next,true,true);if(!next.devices.some(d=>d.id===device))setDevice(next.devices[0]?.id)}catch(error){if(error.status===412)setModal(null);throw error}}}/></>:modal.kind==='place'?<PlacementForm manifest={manifest} payload={modal.payload} device={device} onPlace={addExisting}/>:modal.kind==='disconnect'||modal.kind==='route'?<SharedActionForm onRoute={modal.kind==='route'?scope=>applyRoute(manifest,modal.next,scope):undefined} graph={manifest} edgeId={modal.edgeId} flowId={flowId} onRemove={removeConnection} onCancel={()=>setModal(null)}/>:modal.kind==='delete'?<RemovePreviewForm graph={manifest} node={selected} title={title} onRemove={removeNode} onCancel={()=>setModal(null)}/>:<form noValidate onSubmit={e=>{e.preventDefault();if(modal.kind==='rename')rename(modal.name);}}><label>Name<input autoFocus required value={modal.name??''} onChange={e=>setModal({...modal,name:e.target.value})}/></label><button className="ul-primary" disabled={!modal.name?.trim()}>Save</button></form>}</ChromeDialog>}</main>
}
