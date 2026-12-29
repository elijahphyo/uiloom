import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {normalizeElementTree} from '../annotation-model.mjs';
import elementsCss from './elements-tree.css';

if(typeof document!=='undefined'&&!document.getElementById('uiloom-elements-tree')){
  const style=document.createElement('style');style.id='uiloom-elements-tree';style.textContent=elementsCss;document.head.appendChild(style);
}

// Read only the requested passive iframe. An opaque sandbox origin is expected;
// the random request ID and window identity prevent unrelated frames responding.
function readTree(frame,signal){
  if(!frame?.contentWindow||signal.aborted)return Promise.resolve(null);
  return new Promise(resolve=>{
    const target=frame.contentWindow,id=crypto.randomUUID();
    let timer;
    const finish=value=>{clearTimeout(timer);window.removeEventListener('message',receive);signal.removeEventListener('abort',cancel);resolve(value)};
    const cancel=()=>finish(null);
    const receive=e=>{if(e.source===target&&e.origin==='null'&&e.data?.type==='uiloom:elements-inspected'&&e.data.requestId===id)finish(normalizeElementTree(e.data.tree))};
    window.addEventListener('message',receive);signal.addEventListener('abort',cancel,{once:true});
    timer=setTimeout(()=>finish(null),650);
    target.postMessage({type:'uiloom:inspect-elements',requestId:id},'*');
  });
}
function Chevron({open}){return <svg className="ul-element-chevron" viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{transform:open?'rotate(90deg)':'none'}}><path d="m6 3 5 5-5 5"/></svg>}
const elementGlyphs={
  component:'M12 2 17 7 12 12 7 7 12 2ZM7 12 2 17 7 22 12 17 7 12ZM17 12 12 17 17 22 22 17 17 12Z',
  text:'M5 5h14M12 5v14m-4 0h8M5 5v3m14-3v3',
  image:'M3 4h18v16H3zM7 15l4-4 3 3 3-4 4 5M8 8h.01',
  control:'M3 6h18v12H3zM8 12h8',
  input:'M3 5h18v14H3zM7 9v6m3-3h6',
  navigation:'M3 4h18v16H3zM3 9h18M7 7h.01M11 7h.01M7 13h6m-6 4h10',
  list:'M5 6h.01M5 12h.01M5 18h.01M9 6h10m-10 6h10m-10 6h10',
  container:'M3 4h18v16H3zM3 9h18',
  element:'M4 4h16v16H4zM9 9h6v6H9z',
};
function elementKind(target){
  const t=target.tag,role=target.ancestry.at(-1)??'';
  // Only a declared component root (or real custom element) gets a component
  // symbol. Children merely under data-component retain their own DOM type.
  if(t.includes('-')||role.includes('[data-component=')||/\[data-component="[^"]+"\]$/.test(target.selector))return 'component';
  if(['img','picture','figure'].includes(t))return 'image';
  if(['input','textarea','select','option'].includes(t)||/role=(?:textbox|searchbox|combobox)/.test(role))return 'input';
  if(['button','a','summary'].includes(t)||/role=(?:button|link|switch|checkbox|radio|tab|menuitem)/.test(role))return 'control';
  if(['nav','header','footer'].includes(t)||/role=(?:navigation|banner|toolbar|menu)/.test(role))return 'navigation';
  if(['ul','ol','li','table','th'].includes(t)||/role=(?:list|listitem|table)/.test(role))return 'list';
  if(/^(?:h[1-6]|p|span|strong|em|label|legend|small|figcaption)$/.test(t)||/role=heading/.test(role))return 'text';
  if(['div','main','section','aside','article','form','fieldset'].includes(t)||/role=(?:region|group|main|dialog)/.test(role))return 'container';
  return 'element';
}
function ElementGlyph({target}){const kind=elementKind(target);return <svg className={'ul-element-glyph ul-element-glyph--'+kind} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={elementGlyphs[kind]}/></svg>}
export function ElementsTree({nodeId,revision,stageRef,selected,onSelect,onNote,onContext}){
  const scrollRef=useRef(null);
  const [tree,setTree]=useState(null),[error,setError]=useState(false),[collapsed,setCollapsed]=useState(new Set()),[refresh,setRefresh]=useState(0);
  useEffect(()=>{
    if(!nodeId)return;
    const controller=new AbortController();let timer,frame,attempts=0,loading=false;
    setTree(null);setError(false);setCollapsed(new Set());
    const find=()=>stageRef.current?.querySelector('[data-node-id="'+CSS.escape(nodeId)+'"] .ul-node-viewport iframe:not(.ul-measure-frame)');
    const run=async()=>{
      if(controller.signal.aborted||loading)return;
      loading=true;attempts++;
      const current=find();
      if(current!==frame){frame?.removeEventListener('load',loaded);frame=current;frame?.addEventListener('load',loaded)}
      const result=await readTree(frame,controller.signal);
      loading=false;if(controller.signal.aborted)return;
      if(result?.rows.length){setTree(result);setError(false);return}
      if(attempts<5){timer=setTimeout(run,200);return}
      if(result){setTree(result);setError(false)}else setError(true);
    };
    const loaded=()=>{clearTimeout(timer);attempts=0;run()};
    run();
    return()=>{clearTimeout(timer);controller.abort();frame?.removeEventListener('load',loaded)};
  },[nodeId,revision,stageRef,refresh]);
  const rows=useMemo(()=>{
    const base=tree?.rows??[];
    if(!tree||!selected?.rect||base.some(row=>row.target.selector===selected.selector))return base;
    // Inspection can select an exact decorative leaf the semantic tree omitted.
    // Surface that real target under the nearest provable ancestor, not a guessed layer.
    const parent=base.filter(row=>selected.selector.startsWith(row.target.selector+' > ')).sort((a,b)=>b.target.selector.length-a.target.selector.length)[0];
    const row={id:'selected-element',parent:parent?.id??null,label:selected.text||selected.component||selected.tag,target:selected};
    const index=parent?base.findIndex(item=>item.id===parent.id)+1:base.length;
    return [...base.slice(0,index),row,...base.slice(index)];
  },[tree,selected]);
  const {depths,children}=useMemo(()=>{
    const depths=new Map(),children=new Set();
    for(const row of rows){depths.set(row.id,row.parent===null?0:(depths.get(row.parent)??0)+1);if(row.parent)children.add(row.parent)}
    return {depths,children};
  },[rows]);
  const hidden=new Set();
  for(const row of rows)if(row.parent&&(collapsed.has(row.parent)||hidden.has(row.parent)))hidden.add(row.id);
  const current=rows.find(r=>r.target.selector===selected?.selector);
  useEffect(()=>{
    if(!current)return;
    const parents=new Set();
    for(let part=current;part?.parent;part=rows.find(row=>row.id===part.parent))parents.add(part.parent);
    setCollapsed(old=>{if(![...parents].some(id=>old.has(id)))return old;const next=new Set(old);parents.forEach(id=>next.delete(id));return next});
  },[current?.id,current?.target.selector,tree]);
  useLayoutEffect(()=>{
    if(!current)return;
    const scroll=scrollRef.current,choice=scroll?.querySelector('.ul-element-choice[aria-pressed=true]');
    if(!scroll||!choice)return;
    const area=scroll.getBoundingClientRect(),row=choice.getBoundingClientRect();
    if(row.top<area.top)scroll.scrollTop-=area.top-row.top+6;
    else if(row.bottom>area.bottom)scroll.scrollTop+=row.bottom-area.bottom+6;
  },[current?.id,current?.target.selector,tree,collapsed]);
  const toggle=id=>setCollapsed(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next});
  const actions=[{label:'Refresh elements',icon:'reload',onClick:()=>setRefresh(v=>v+1),disabled:!nodeId},{label:'Expand all elements',icon:'expandAll',onClick:()=>setCollapsed(new Set()),disabled:!rows.length},{label:'Collapse all elements',icon:'collapseAll',onClick:()=>setCollapsed(new Set(children)),disabled:!rows.length}];
  const context=e=>{e.stopPropagation();onContext?.(e,null,actions,'elements')};
  return <section className="ul-elements-tree" aria-label="Elements" onContextMenu={context} onKeyDown={e=>{if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')context(e)}}>
    <header className="ul-elements-heading" tabIndex={0} aria-label="Elements actions; right-click or Shift+F10 for menu"><h3>Elements</h3>{tree&&<small>{rows.length}{tree.truncated?'+':''}</small>}</header>
    <div className="ul-elements-scroll" ref={scrollRef}>
      {!nodeId?<p className="ul-muted">Select a placed screen to inspect its elements.</p>:error?<p role="status" className="ul-muted">No rendered screen available. Open or refresh its preview.</p>:tree===null?<p role="status" className="ul-muted">Reading selected screen…</p>:!rows.length?<p className="ul-muted">No visible semantic elements.</p>:<ul aria-label="Rendered UI element hierarchy">{rows.filter(row=>!hidden.has(row.id)).map(row=><li key={row.id} style={{'--element-depth':Math.min(depths.get(row.id),8)}}><div className="ul-elements-row">{children.has(row.id)?<button type="button" aria-label={(collapsed.has(row.id)?'Expand ':'Collapse ')+row.label} aria-expanded={!collapsed.has(row.id)} className="ul-element-toggle" onClick={()=>toggle(row.id)}><Chevron open={!collapsed.has(row.id)}/></button>:<span className="ul-element-indent"/>}<button type="button" className="ul-element-choice" aria-label={'Inspect '+row.label} aria-description={'Rendered '+row.target.tag+' element'} aria-pressed={current?.id===row.id} title={row.label+' · <'+row.target.tag+'> · '+row.target.selector} onClick={()=>onSelect(row.target)}><ElementGlyph target={row.target}/><span>{row.label}</span></button></div></li>)}</ul>}
    </div>
    {current&&onNote&&<button type="button" onClick={()=>onNote(current.target)}>Add note to element</button>}
    {tree?.truncated&&<small className="ul-elements-limited">First 80 visible semantic elements</small>}
  </section>;
}
