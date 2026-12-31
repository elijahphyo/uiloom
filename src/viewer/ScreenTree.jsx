import React,{useEffect,useState,useRef} from 'react';
import {ScreenTreeHeading} from './ExplorerToolbar.jsx';
import {proposalFor} from '../review-model.mjs';
import {ChromeTooltip} from './WorkspaceControls.jsx';
import {SURFACES} from '../screen-types.mjs';
import {surfaceOf} from './WorkspaceSetup.jsx';
import {ScreenTypeGlyph,StateTypeGlyph,stateType} from './ScreenTypeGlyphs.jsx';
import {beginRegisteredDrag,endRegisteredDrag} from './CatalogDrag.jsx';
import {placementDuplicate} from './catalogDrag.mjs';

function Disclosure(){return <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>}
export function matchesPlacedPreview(manifest,node,query,filter){const q=query.trim().toLowerCase(),screen=manifest.screens.find(s=>s.id===node.screen),variant=screen?.variants.find(v=>v.id===node.variant),device=manifest.devices.find(d=>d.id===node.device);if(!screen||filter&&screen.id!==filter)return false;return !q||[screen.id,screen.name,surfaceOf(manifest,screen)==='web'?'Web':'App',variant?.id,variant?.name,variant?.kind,variant?.status,device?.id,device?.name].some(value=>String(value??'').toLowerCase().includes(q))}
/** One logical screen, one state per variant ID, and its actual placed device previews. */
export function ScreenTree({catalog,onCatalog,onGroup,readOnly=false,manifest,visible,selection,presentation,playing,filter,kinds,Icon,deviceIcon,onSelect,onFocus,onContext,onPlace,onInfo,query,onQuery,onSearchCommit,showDeviceRows=true}){
 const review=presentation==='artboards',noun='screens',browse=catalog&&!review;
 const tree=useRef(null);
 const current=manifest.nodes.find(n=>n.id===selection);
 const screens=manifest.screens.filter(s=>(!filter||s.id===filter)&&(browse||visible.some(n=>n.screen===s.id)));
 const [closed,setClosed]=useState(()=>new Set(manifest.screens.flatMap(s=>[
   ...(manifest.nodes.length>80&&s.id!==current?.screen?['s:'+s.id]:[]),
   ...s.variants.filter(v=>current?.screen!==s.id||current?.variant!==v.id).map(v=>'v:'+s.id+':'+v.id)])));
 useEffect(()=>{setClosed(old=>{const next=new Set(old);if(current){next.delete('s:'+current.screen);next.delete('v:'+current.screen+':'+current.variant)}if(filter)next.delete('s:'+filter);return next})},[current?.screen,current?.variant,filter]);
 useEffect(()=>{
  if(!selection||query||playing)return;
  const request=requestAnimationFrame(()=>{
   const row=tree.current?.querySelector('[aria-pressed=true][data-preview-id]');
   row?.scrollIntoView({block:'nearest',inline:'nearest'});
  });
  return ()=>cancelAnimationFrame(request);
 },[selection,query,playing,browse]);
 const toggle=key=>setClosed(old=>{const next=new Set(old);next.has(key)?next.delete(key):next.add(key);return next});
 const q=query.trim().toLowerCase(),matches=(...parts)=>parts.some(part=>String(part??'').toLowerCase().includes(q));
 const devices=new Map(manifest.devices.map(d=>[d.id,d]));
 const implicitDefault=screen=>screen.variants.length===1&&screen.variants[0].id==='default'&&screen.variants[0].kind==='default'&&screen.variants[0].name.toLowerCase()==='default';
 const rows=screens.map(screen=>{
  const allScreen=(browse?manifest.nodes:visible).filter(n=>n.screen===screen.id),screenMatch=matches(screen.id,screen.name,surfaceOf(manifest,screen)==='web'?'Web':'App');
  const states=screen.variants.map(variant=>{
   const allInstances=allScreen.filter(n=>n.variant===variant.id),placed=visible.filter(n=>n.screen===screen.id&&n.variant===variant.id);
   const stateMatch=screenMatch||matches(variant.id,variant.name,variant.kind,variant.status);
   const matchingDevices=screen.devices.some(id=>matches(id,devices.get(id)?.name));
   // Unplaced proposals for a board screen still need their review entry.
   const reviewable=!placed.length&&proposalFor(manifest,screen.id,variant.id);
   if(!stateMatch&&!matchingDevices)return null;
   const instances=stateMatch?placed:placed.filter(n=>matches(n.device,devices.get(n.device)?.name));
   if(!browse&&!instances.length&&!(reviewable&&stateMatch))return null;
   const available=screen.devices.filter(id=>devices.has(id)&&!placementDuplicate(manifest,{screen:screen.id,variant:variant.id,device:id}));
   return {variant,instances,allInstances,available};
  }).filter(Boolean);
  return states.length?{screen,allScreen,states}:null;
 }).filter(Boolean);
 const keys=rows.flatMap(({screen,states})=>['s:'+screen.id,...(implicitDefault(screen)?[]:states.filter(s=>s.instances.length).map(s=>'v:'+screen.id+':'+s.variant.id))]);
 const showSurfaceHeading=!review||new Set(rows.map(({screen})=>surfaceOf(manifest,screen))).size>1;
 const actions=[{label:'Expand all '+noun,icon:'expandAll',onClick:()=>setClosed(new Set()),disabled:!!q||!keys.length},{label:'Collapse all '+noun,icon:'collapseAll',onClick:()=>setClosed(new Set(keys)),disabled:!!q||!keys.length}];
 const context=(e,n)=>onContext?.(e,n,actions);
 const keyboardMenu=e=>{if(e.key!=='ContextMenu'&&!(e.shiftKey&&e.key==='F10'))return;const preview=e.target.closest('[data-preview-id]'),state=e.target.closest('[data-state-id]'),screen=e.target.closest('[data-screen-id]');const n=manifest.nodes.find(n=>preview?.dataset.previewId===n.id)??(screen&&manifest.nodes.find(n=>n.screen===screen.dataset.screenId&&(!state||n.variant===state.dataset.stateId)));context(e,n||null)};
 return <div ref={tree} className="ul-tree ul-screen-tree" onContextMenu={e=>context(e,null)} onKeyDown={keyboardMenu}><ScreenTreeHeading review={review} count={rows.length} query={query} onQuery={onQuery} onSearchCommit={onSearchCommit}/>
  {!review&&!playing&&<button className="ul-catalog-toggle" onClick={onCatalog}>{browse?'← Board screens':'Browse project catalog'}</button>}
  {!rows.length?<p className="ul-muted">{q?'No matching '+noun+'.':review?(manifest.nodes.length?'No previews for this viewport.':manifest.screens.length?'Place a preview from Flows.':'Ask your agent to create a first screen.'):'No registered screens yet. Ask your agent to author them.'}</p>:null}
  {SURFACES.map(surface=>{const group=rows.filter(({screen})=>surfaceOf(manifest,screen)===surface);return group.length>0&&<section className="ul-screen-surface" key={surface} aria-label={surface==='app'?'App screens':'Web screens'}>{showSurfaceHeading&&<h4><ScreenTypeGlyph surface={surface}/>{surface==='app'?'App':'Web'}</h4>}{group.map(({screen,allScreen,states})=>{
   const sk='s:'+screen.id,open=!closed.has(sk)||!!q,representative=allScreen.find(n=>n.id===selection)??allScreen.find(n=>n.variant==='default')??allScreen[0],directPreview=!showDeviceRows&&implicitDefault(screen)?states[0]?.instances[0]:null;
   return <section className="ul-tree-group" key={screen.id} data-screen-id={screen.id}><button type="button" className="ul-tree-screen" data-preview-id={directPreview?.id} aria-pressed={directPreview?selection===directPreview.id:undefined} aria-expanded={directPreview?undefined:open} onContextMenu={e=>context(e,directPreview??representative)} onClick={()=>directPreview?onFocus(directPreview):toggle(sk)} onDoubleClick={()=>directPreview&&onFocus(directPreview)}>{!directPreview&&<span className={'ul-tree-chevron'+(open?' open':'')}><Disclosure/></span>}<ScreenTypeGlyph surface={surface}/><strong>{screen.name}</strong>{!implicitDefault(screen)&&<small title={states.length+' states'} aria-label={states.length+' states'}>{states.length}</small>}</button>{open&&!directPreview&&<div className="ul-tree-variants">
    {!review&&!playing&&[...new Set(allScreen.map(n=>n.device))].map(id=>{
     const group=allScreen.filter(n=>n.device===id);
     return group.length>1&&<button key={id} className="ul-tree-compare" onClick={()=>onGroup(group.find(n=>n.id===selection)??group[0])}>Focus group · {devices.get(id)?.name} · {group.length}</button>
    })}
    {states.map(({variant,instances,allInstances,available})=>{
    const vk='v:'+screen.id+':'+variant.id,expanded=!closed.has(vk)||!!q,representative=instances.find(n=>n.id===selection)??instances[0],canPlace=!readOnly&&browse&&!playing&&available.length>0,payload={screen:screen.id,variant:variant.id},stateLabel=screen.name+' / '+variant.name;
    const proposal=proposalFor(manifest,screen.id,variant.id);
    const pending=proposal?.decision==='pending'&&variant.status==='implemented';
    const stateContent=<>{showDeviceRows&&<span className={'ul-tree-chevron'+(expanded&&instances.length?' open':'')+(!instances.length?' ul-empty-chevron':'')}><Disclosure/></span>}<StateTypeGlyph kind={variant.kind} color={kinds[variant.kind]?.[1]??kinds.default[1]}/><span>{variant.name}</span>{(pending||showDeviceRows||variant.status==='unhandled'||!instances.length)&&<small title={allInstances.length+' placed previews'}>{pending?'Pending':variant.status==='unhandled'?(proposal?.decision==='approved'?'Approved':proposal?.decision==='rejected'?'Rejected':'Unhandled'):instances.length||(allInstances.length?'Other viewport':'Not placed')}</small>}</>;
    const dragProps=canPlace?{draggable:true,onDragStart:e=>beginRegisteredDrag(e,{...payload,label:stateLabel},kinds[variant.kind]?.[1]??kinds.default[1]),onDragEnd:endRegisteredDrag}:{};
    const infoButton=proposal&&<ChromeTooltip label={'Proposal details: '+stateLabel}><button type="button" className="ul-add-preview ul-suggestion-info" aria-label={'Proposal details: '+stateLabel} onClick={()=>onInfo(screen.id,variant.id)}><Icon name="info"/></button></ChromeTooltip>;
    const deviceRows=<div className={'ul-tree-devices'+(implicitDefault(screen)?' ul-tree-devices-implicit':'')}>{instances.map(n=><button type="button" key={n.id} className="ul-tree-row" data-preview-id={n.id} aria-pressed={selection===n.id} onContextMenu={e=>context(e,n)} onClick={()=>onSelect(n)} onDoubleClick={()=>onFocus(n)}><Icon name={deviceIcon(devices.get(n.device))}/><span>{devices.get(n.device)?.name??n.device}</span>{variant.status==='unhandled'&&<small>Unhandled</small>}</button>)}</div>;
    if(implicitDefault(screen))return <div className="ul-tree-implicit" key={variant.id} data-state-id={variant.id}>{instances.length>0?deviceRows:<div className="ul-tree-implicit-info">{variant.status==='unhandled'?'Unhandled':allInstances.length?'Other viewport':'Not placed'}</div>}{infoButton}{canPlace&&<button type="button" className="ul-tree-implicit-place" aria-label={'Place preview: '+stateLabel} onClick={()=>onPlace(payload)} {...dragProps}><Icon name="plus"/>Place preview</button>}</div>;
    return <div className="ul-tree-state" key={variant.id} data-state-id={variant.id}><div className="ul-screen-state-row">{instances.length?<button type="button" className="ul-tree-variant" data-preview-id={!showDeviceRows?representative?.id:undefined} aria-label={variant.name+' · '+stateType(variant.kind).name} aria-description={stateType(variant.kind).name+' state'} aria-expanded={showDeviceRows?expanded:undefined} aria-pressed={!showDeviceRows?selection===representative?.id:undefined} onContextMenu={e=>context(e,representative)} onClick={()=>showDeviceRows?toggle(vk):onFocus(representative)} onDoubleClick={()=>!showDeviceRows&&onFocus(representative)} {...dragProps}>{stateContent}</button>:<div className="ul-tree-variant ul-tree-unplaced" title={stateType(variant.kind).name+' state'} {...dragProps}>{stateContent}</div>}{infoButton}{canPlace&&<ChromeTooltip label={'Place preview: '+stateLabel}><button type="button" className="ul-add-preview" aria-label={'Place preview: '+stateLabel} onClick={()=>onPlace(payload)}><Icon name="plus"/></button></ChromeTooltip>}</div>{showDeviceRows&&expanded&&instances.length>0&&deviceRows}</div>;
   })}</div>}</section>;
  })}</section>})}
 </div>;
}
