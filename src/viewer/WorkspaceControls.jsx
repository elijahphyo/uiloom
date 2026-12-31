import React, { Children, cloneElement, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import controlsCss from './workspace-controls.css';

// The workspace ships one prebuilt JavaScript bundle; keep chrome CSS in its own source file.
if (typeof document !== 'undefined' && !document.getElementById('uiloom-chrome-controls')) {
  const style = document.createElement('style');
  style.id = 'uiloom-chrome-controls';
  style.textContent = controlsCss;
  document.head.appendChild(style);
}

const chain = (first, second) => event => { first?.(event); second(event); };
const bounded = (value, min, max) => Math.max(min, Math.min(max, value));
const portal = children => createPortal(children, document.body);

export function ChromeTooltip({ label, children, placement = 'top', delay = 450 }) {
  const child = Children.only(children);
  const id = useId();
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState(null);
  const anchor = useRef(null), timer = useRef(null), hovered = useRef(false), focused = useRef(false), tip = useRef(null);
  const close = () => { clearTimeout(timer.current); timer.current = null; setVisible(false); setPosition(null); };
  const open = (target, wait) => {
    if (!label || !target) return;
    anchor.current = target;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setVisible(true), wait);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useLayoutEffect(() => {
    if (!visible || !anchor.current || !tip.current) return;
    const update = () => {
      if (!anchor.current?.isConnected) { close(); return; }
      const rect = anchor.current.getBoundingClientRect(), box = tip.current.getBoundingClientRect();
      const gap = 8, margin = 8;
      let top = placement === 'bottom' ? rect.bottom + gap : rect.top - box.height - gap;
      if (top < margin) top = rect.bottom + gap;
      if (top + box.height > window.innerHeight - margin) top = rect.top - box.height - gap;
      setPosition({left:bounded(rect.left + rect.width / 2 - box.width / 2, margin, Math.max(margin, window.innerWidth - box.width - margin)),top:bounded(top,margin,Math.max(margin,window.innerHeight-box.height-margin))});
    };
    update();
    window.addEventListener('resize', update);
    document.addEventListener('scroll', update, true);
    window.addEventListener('blur', close);
    const onEscape = event => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', onEscape);
    return () => { window.removeEventListener('resize',update);document.removeEventListener('scroll',update,true);window.removeEventListener('blur',close);document.removeEventListener('keydown',onEscape); };
  }, [visible, placement, label]);
  if (!label) return child;
  const describedBy = [child.props['aria-describedby'], visible ? id : null].filter(Boolean).join(' ') || undefined;
  return <>{cloneElement(child, {
    title: undefined,
    'aria-describedby': describedBy,
    onPointerEnter: chain(child.props.onPointerEnter, event => { if (event.pointerType === 'touch') return; hovered.current = true; open(event.currentTarget, delay); }),
    onPointerLeave: chain(child.props.onPointerLeave, () => { hovered.current = false; if (!focused.current) close(); }),
    onFocus: chain(child.props.onFocus, event => { if (!event.currentTarget.matches(':focus-visible')) return; focused.current = true; open(event.currentTarget, 0); }),
    onBlur: chain(child.props.onBlur, () => { focused.current = false; if (!hovered.current) close(); }),
    onPointerDown: chain(child.props.onPointerDown, close),
  })}{visible && portal(<div ref={tip} id={id} role="tooltip" className="ul-chrome-tooltip" style={position ?? {visibility:'hidden',left:0,top:0}}>{label}</div>)}</>;
}

function Check() { return <svg aria-hidden="true" viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m4 10 4 4 8-9"/></svg>; }
function Chevron() { return <svg aria-hidden="true" viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m5 8 5 5 5-5"/></svg>; }

export function ChromeSelect({ value, onChange, onReselect, children, disabled = false, ariaLabel, name, id, className = '', leadingIcon, ...props }) {
  const generated = useId(), listId = generated + '-list';
  const option=(child,group=null)=>({value:String(child.props.value??child.props.children),label:child.props.children,disabled:Boolean(child.props.disabled),group});
  const options=Children.toArray(children).flatMap(child=>child.type==='option'?[option(child)]:child.type==='optgroup'?Children.toArray(child.props.children).filter(c=>c.type==='option').map(c=>option(c,child.props.label)):[]);
  const sections=options.reduce((groups,o,index)=>{const last=groups.at(-1);if(last&&last.label===o.group)last.items.push({o,index});else groups.push({label:o.group,items:[{o,index}]});return groups;},[]);
  const selected = options.findIndex(option => option.value === String(value));
  const first = options.findIndex(option => !option.disabled);
  const [open, setOpen] = useState(false), [active, setActive] = useState(-1), [position, setPosition] = useState(null);
  const trigger = useRef(null), list = useRef(null), search = useRef({text:'',at:0});
  const close = () => { setOpen(false); setPosition(null); search.current = {text:'',at:0}; };
  const launch = () => { if (!disabled && first >= 0) { setActive(selected >= 0 && !options[selected].disabled ? selected : first); setOpen(true); } };
  const select = index => {
    const option = options[index];
    if (!option || option.disabled) return;
    if (String(value) !== option.value) onChange?.({target:{value:option.value},currentTarget:{value:option.value}});
    else onReselect?.(option.value);
    close();
  };
  const next = (from, offset) => {
    let i = from;
    for (let count = 0; count < options.length; count++) { i = (i + offset + options.length) % options.length; if (!options[i].disabled) return i; }
    return -1;
  };
  useLayoutEffect(() => {
    if (!open || !trigger.current) return;
    const update = () => {
      const r=trigger.current.getBoundingClientRect(), margin=8, gap=4;
      const below=window.innerHeight-r.bottom-margin, above=r.top-margin, flip=below<Math.min(200,above);
      const width=Math.min(window.innerWidth-2*margin,Math.max(r.width,className.includes('ul-journey-picker')?420:className.includes('ul-device-picker')?240:150));
      setPosition({left:bounded(r.left,margin,Math.max(margin,window.innerWidth-width-margin)),width,maxHeight:Math.max(72,Math.min(className.includes('ul-device-picker')?640:280,(flip?above:below)-gap)),...(flip?{bottom:window.innerHeight-r.top+gap}:{top:r.bottom+gap})});
    };
    update();
    const outside = e => { if (!trigger.current?.contains(e.target) && !list.current?.contains(e.target)) close(); };
    document.addEventListener('pointerdown',outside,true);window.addEventListener('resize',update);document.addEventListener('scroll',update,true);
    return () => { document.removeEventListener('pointerdown',outside,true);window.removeEventListener('resize',update);document.removeEventListener('scroll',update,true); };
  },[open]);
  useLayoutEffect(()=>{if(open&&active>=0)list.current?.querySelector(`[data-option-index="${active}"]`)?.scrollIntoView({block:'nearest'});},[open,active]);
  useEffect(()=>{if(disabled&&open)close();},[disabled,open]);
  const handleKey = event => {
    if(disabled) return;
    const key=event.key;
    if (key==='Escape'&&open) { event.preventDefault();event.stopPropagation();close();return; }
    if (key==='Tab') { if(open&&active>=0) select(active);return; }
    if (['Enter',' '].includes(key)) { event.preventDefault();event.stopPropagation();if(open)select(active);else launch();return; }
    if (['ArrowDown','ArrowUp','Home','End'].includes(key)) { event.preventDefault();event.stopPropagation();if(!open)launch();let current=open?active:selected; if(key==='Home')current=first;else if(key==='End')current=next(0,-1);else current=next(current>=0?current:(key==='ArrowDown'?-1:0),key==='ArrowDown'?1:-1);setActive(current);return; }
    if (key.length===1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();event.stopPropagation();const now=Date.now();const text=(now-search.current.at>700?'':search.current.text)+key.toLowerCase();search.current={text,at:now};
      const match=options.findIndex(o=>!o.disabled&&String(o.label).toLowerCase().startsWith(text));if(match>=0){if(!open)launch();setActive(match);}
    }
  };
  return <><button {...props} ref={trigger} type="button" id={id??generated} role="combobox" title={props.title??(typeof options[selected]?.label==='string'?options[selected].label:undefined)} aria-label={ariaLabel??props['aria-label']} aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-activedescendant={open&&active>=0?`${generated}-option-${active}`:undefined} disabled={disabled||first<0} className={`ul-chrome-select ${className}`} onPointerDown={e=>e.stopPropagation()} onKeyDown={handleKey} onClick={()=>open?close():launch()} onBlur={e=>{
    if(e.relatedTarget){if(!list.current?.contains(e.relatedTarget))close();return}
    // A passive preview can briefly steal focus while measuring a web page.
    // Allow the workspace to restore the trigger before dismissing its menu.
    requestAnimationFrame(()=>{
      if(trigger.current&&document.activeElement!==trigger.current&&!list.current?.contains(document.activeElement))close();
    });
  }}>{leadingIcon&&<span className="ul-select-leading-icon" aria-hidden="true">{leadingIcon}</span>}<span className="ul-chrome-select-value">{options[selected]?.label??'Select…'}</span><Chevron/></button>{name&&<input type="hidden" name={name} value={options[selected]?.value??''}/>}{open&&portal(<div ref={list} id={listId} role="listbox" aria-label={ariaLabel??props['aria-label']??'Options'} className={"ul-chrome-popover "+className} style={position??{visibility:'hidden',left:0,top:0}} onPointerDown={e=>{e.preventDefault();e.stopPropagation()}}>{sections.map((group,i)=><div key={i} role={group.label?'group':'presentation'} aria-label={group.label||undefined} className="ul-chrome-option-section">{group.label&&<div className="ul-chrome-option-group" aria-hidden="true">{group.label}</div>}{group.items.map(({o:option,index})=><div key={option.value+":"+index} id={`${generated}-option-${index}`} role="option" aria-selected={index===selected} aria-disabled={option.disabled||undefined} data-option-index={index} className={`ul-chrome-option${index===active?' is-active':''}${option.disabled?' is-disabled':''}`} onPointerMove={()=>!option.disabled&&setActive(index)} onClick={()=>select(index)}><span>{option.label}</span>{selected===index&&<Check/>}</div>)}</div>)}</div>)}</>;
}

const focusable = root => [...root.querySelectorAll('button:not(:disabled),input:not(:disabled):not([type="hidden"]),select:not(:disabled),textarea:not(:disabled),[href],[tabindex]:not([tabindex="-1"])')].filter(el=>el.getClientRects().length && el.getAttribute('aria-hidden')!=='true');
export function moveMenuFocus(event) {
  if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
  event.preventDefault();event.stopPropagation();
  const items=[...event.currentTarget.querySelectorAll('button:enabled:not([aria-disabled=true])')];
  if(!items.length)return;
  const i=items.indexOf(document.activeElement);
  const next=event.key==='Home'?0:event.key==='End'?items.length-1:
    (i+(event.key==='ArrowUp'?-1:1)+items.length)%items.length;
  items[next].focus();
}

export function ChromeDialog({title,onClose,children}) {
  const id=useId(), panel=useRef(null), prior=useRef(document.activeElement);
  useLayoutEffect(()=>{
    const root=panel.current;
    if (!root.contains(document.activeElement)) (root.querySelector('[autofocus]')??focusable(root)[0]??root).focus();
    return ()=>{ if(prior.current?.isConnected)prior.current.focus(); };
  },[]);
  const keydown=e=>{
    if(e.defaultPrevented)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose?.();return;}
    if(e.key!=='Tab')return;
    const items=focusable(panel.current);if(!items.length){e.preventDefault();panel.current.focus();return;}
    const first=items[0], last=items.at(-1), current=document.activeElement;
    if(e.shiftKey&&(current===first||!panel.current.contains(current))){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&(current===last||!panel.current.contains(current))){e.preventDefault();first.focus();}
  };
  return <div className="ul-modal ul-chrome-modal" onPointerDown={e=>e.stopPropagation()}><section ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} onKeyDown={keydown}><header><h2 id={id}>{title}</h2><ChromeTooltip label="Close"><button type="button" aria-label="Close" className="ul-chrome-close" onClick={onClose}><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button></ChromeTooltip></header>{children}</section></div>;
}
