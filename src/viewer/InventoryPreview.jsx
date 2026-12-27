import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import previewSurface from './preview-surface.css';

if(typeof document!=='undefined'&&!document.getElementById('uiloom-preview-surface-css')){
  const style=document.createElement('style');style.id='uiloom-preview-surface-css';style.textContent=previewSurface;document.head.appendChild(style);
}
const initialSize={width:420,height:320};
const maxSize=1600;
function ComponentPreview({src,name,large}){
  const host=useRef(null),frame=useRef(null);
  const [size,setSize]=useState(initialSize),[space,setSpace]=useState({width:0,height:0});
  useLayoutEffect(()=>{
    if(large||!host.current)return;
    const el=host.current,measure=()=>setSpace({width:el.clientWidth,height:el.clientHeight});
    measure();
    const observer=new ResizeObserver(measure);observer.observe(el);
    return()=>observer.disconnect();
  },[large]);
  useEffect(()=>{
    setSize(initialSize);
    if(large)return;
    const receive=e=>{
      if(e.source!==frame.current?.contentWindow||e.data?.type!=='uiloom:component-preview-size')return;
      const {width,height}=e.data;
      if(![width,height].every(v=>Number.isFinite(v)&&v>0))return;
      setSize(previous=>{
        // Only enlarge a thumbnail's logical viewport for genuine overflow.
        // Keep the iframe sandboxed, bound untrusted dimensions, and ignore tiny measurement noise.
        const nextWidth=width>previous.width+8?Math.min(maxSize,Math.ceil(width)):previous.width;
        const nextHeight=height>previous.height+8?Math.min(maxSize,Math.ceil(height)):previous.height;
        return nextWidth===previous.width&&nextHeight===previous.height?previous:{width:nextWidth,height:nextHeight};
      });
    };
    window.addEventListener('message',receive);
    return()=>window.removeEventListener('message',receive);
  },[src,large]);
  const scale=Math.min(1,(space.width||1)/size.width,(space.height||1)/size.height);
  const placement=large?{inset:0,width:'100%',height:'100%',transform:'none'}:{left:'50%',top:'50%',width:size.width,height:size.height,transform:'translate(-50%,-50%) scale('+scale+')',transformOrigin:'center'};
  return <div ref={host} className={'ul-component-preview'+(large?' ul-component-preview-large':'')}>
    <iframe ref={frame} style={placement} title={name+' component preview'} sandbox="allow-scripts" loading={large?'eager':'lazy'} src={src} tabIndex={large?0:-1}/>
  </div>;
}
export function InventoryPreview({item,kind,revision,large=false}){
  const component=kind==='components',prefix=component?'/__uiloom/component-preview?':'/__uiloom/inventory-preview?';
  if(typeof item.preview!=='string'||!item.preview.startsWith(prefix))return null;
  const src=item.preview+'&revision='+encodeURIComponent(revision);
  return component?<ComponentPreview src={src} name={item.name} large={large}/>:<img className={large?'ul-inventory-image-large':'ul-inventory-image'} src={src} alt={item.name} loading={large?'eager':'lazy'}/>;
}
