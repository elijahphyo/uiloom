import React,{useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ChromeTooltip,ChromeDialog} from './WorkspaceControls.jsx';
import {SCREEN_TYPES,STATE_TYPES,ScreenTypeGlyph,StateTypeGlyph} from './ScreenTypeGlyphs.jsx';
import explorerCss from './explorer.css';

if(typeof document!=='undefined'&&!document.getElementById('uiloom-explorer-css')){
 const style=document.createElement('style');style.id='uiloom-explorer-css';style.textContent=explorerCss;document.head.appendChild(style);
}

const paths={
 artboards:'M3 4h18v16H3zM9 4v16M12 8h6m-6 4h6',
 flows:'M3 5h6v6H3zM15 13h6v6h-6zM9 8h4c4 0 4 8 4 8',
 components:'M12 2l4 4-4 4-4-4zM6 8l4 4-4 4-4-4zM18 8l4 4-4 4-4-4zM12 14l4 4-4 4-4-4z',
 assets:'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M16 8h.01',
 search:'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4 4',
 close:'M6 6l12 12M18 6 6 18',
 expand:'M7 10l5 5 5-5M7 5l5 5 5-5',
 collapse:'M7 14l5-5 5 5M7 19l5-5 5 5',
 more:'M5 12h.01M12 12h.01M19 12h.01',
};
function ExplorerIcon({name}){return <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{name==='more'?<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></g>:<path d={paths[name]}/>}</svg>}
const sections=[['artboards','Nodes','Workflow nodes'],['flows','Flows','Prototype routes'],['components','Components','Reusable UI'],['assets','Assets','Project files']];
const allowedSections=style=>style==='nodes'?['artboards','flows']:['artboards','components','assets'];
export const validExplorerTab=(tab,style)=>allowedSections(style).includes(tab);
export const explorerTabFor=(tab,style)=>tab==null?null:validExplorerTab(tab,style)?tab:'artboards';
export function ExplorerToolbar({value,onChange,presentation='artboards',onlyAssets=false,counts}){
 const available=sections.filter(([id])=>onlyAssets?id==='assets':validExplorerTab(id,presentation)).map(section=>section[0]==='artboards'&&presentation==='artboards'?['artboards','Screens','']:section),active=available.find(([id])=>id===(onlyAssets?'assets':value))??available[0],tabsRef=useRef(null);
 useEffect(()=>{tabsRef.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})},[value,presentation,onlyAssets]);
 return <>
  {!onlyAssets&&<div ref={tabsRef} className="ul-explorer-sections" role="group" aria-label="Explorer sections">
   {available.map(([id,label])=><ChromeTooltip key={id} label={label} placement="bottom"><button type="button" aria-label={label} data-section={id} aria-pressed={id===value} onClick={()=>onChange(id)}><span>{label}</span></button></ChromeTooltip>)}
  </div>}
  {!['artboards','assets'].includes(active[0])&&<div className="ul-explorer-section-heading"><h3>{active[1]}</h3>{counts?.[value]!==undefined&&<small aria-label={counts[value]+' '+active[1].toLowerCase()}>{counts[value]}</small>}<span>{active[2]}</span></div>}
 </>;
}
export function ScreenTreeHeading({review,count,query,onQuery,onSearchCommit}){
 const [help,setHelp]=useState(false),helpId=useId(),noun=review?'screens':'nodes';
 return <>
  <div className="ul-explorer-section-heading ul-screen-tree-heading" tabIndex={0} aria-label={(review?'Screens':'Nodes')+' actions; right-click or Shift+F10 for menu'}>
   <h3>{review?'Screens':'Nodes'}</h3><small aria-label={count+' '+noun}>{count}</small><span className="ul-tree-heading-spacer"/>
   <ExplorerSearch label={'Search '+noun} value={query} onChange={onQuery} onSubmit={onSearchCommit}/>
   {review&&<ChromeTooltip label="Screen and state types"><button type="button" className="ul-screen-help" aria-label="Screen and state types" aria-expanded={help} aria-controls={help?helpId:undefined} onClick={()=>setHelp(v=>!v)} onKeyDown={e=>{if(e.key==='Escape')setHelp(false)}}>?</button></ChromeTooltip>}
  </div>
  {review&&help&&createPortal(<div onKeyDown={e=>e.stopPropagation()} style={{display:'contents'}}><ChromeDialog title="Screen and state types" onClose={()=>setHelp(false)}><div className="ul-screen-type-help" id={helpId}><h3>Screen types</h3><dl className="ul-type-legend">{SCREEN_TYPES.map(type=><div key={type.id}><dt><ScreenTypeGlyph surface={type.id}/>{type.name}</dt><dd>{type.description}</dd></div>)}</dl><h3>State types</h3><dl className="ul-state-legend">{STATE_TYPES.map(type=><div key={type.id}><dt><StateTypeGlyph kind={type.id}/>{type.name}</dt><dd>{type.description}</dd></div>)}</dl><p>Agents can name meaningful states and reuse the same screen/state definition across all device previews. Different preview sizes do not create different states.</p></div></ChromeDialog></div>,document.querySelector('.ul-workspace'))}
 </>;
}
/** Search is collapsed by default; activate with mouse or keyboard, Esc clears and closes. */
export function ExplorerSearch({label,value,onChange,onSubmit,placeholder=label,children}){
 const [open,setOpen]=useState(!!value),input=useRef(null),trigger=useRef(null);
 const close=()=>{onChange('');setOpen(false);requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}))};
 useEffect(()=>{if(open)input.current?.focus({preventScroll:true})},[open]);
 return <div className="ul-explorer-search-row" data-search-open={open}>
  {open?<div className="ul-explorer-search"><ExplorerIcon name="search"/><input ref={input} aria-label={label} placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}else if(e.key==='Enter'&&onSubmit){e.preventDefault();e.stopPropagation();onSubmit()}}}/><ChromeTooltip label="Close search"><button type="button" aria-label="Close search" onClick={close}><ExplorerIcon name="close"/></button></ChromeTooltip></div>:<ChromeTooltip label={label}><button ref={trigger} type="button" className="ul-explorer-search-trigger" aria-label={label} aria-expanded={false} onClick={()=>setOpen(true)}><ExplorerIcon name="search"/></button></ChromeTooltip>}{children}
 </div>;
}
