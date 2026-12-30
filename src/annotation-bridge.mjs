// Installed only in passive review frames. The iframe remains sandboxed with an
// opaque origin. Do not grant allow-same-origin merely to inspect a design.
export function installAnnotationBridge(){
  if(window.parent===window)return;
  const clean=(v,max)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,max);
  const tag=el=>String(el.localName??'div').toLowerCase().slice(0,40);
  const safe=v=>typeof v==='string'&&/^[a-zA-Z0-9_.:-]{1,80}$/.test(v);
  const unique=selector=>{try{return document.querySelectorAll(selector).length===1}catch{return false}};
  function stable(el){
    if(safe(el.id)){const s='#'+CSS.escape(el.id);if(unique(s))return s}
    for(const attr of ['data-testid','data-test','data-ui','data-component']){
      const v=el.getAttribute(attr);if(safe(v)){const s='['+attr+'="'+CSS.escape(v)+'"]';if(unique(s))return s}
    }
    return null;
  }
  function segment(el){
    const t=tag(el),parent=el.parentElement;
    if(!parent)return t;
    let count=0,pos=0;
    for(const child of parent.children){if(tag(child)!==t)continue;count++;if(child===el)pos=count}
    return count>1?t+':nth-of-type('+pos+')':t;
  }
  function describe(el){
    const stableSelector=stable(el),role=clean(el.getAttribute('role'),32);
    return clean(stableSelector?tag(el)+stableSelector:segment(el)+(role?' [role='+role+']':''),160);
  }
  function selectorFor(el){
    const segments=[];
    for(let part=el;part&&segments.length<16;part=part.parentElement){
      const preferred=stable(part);
      segments.unshift(preferred??segment(part));
      if(preferred)break;
    }
    const selector=segments.join(' > ');
    return selector.length<=512?selector:segments.slice(-6).join(' > ').slice(0,512);
  }
  function identify(el){
    const ancestry=[];
    for(let part=el;part&&ancestry.length<8;part=part.parentElement)ancestry.unshift(describe(part));
    const type=tag(el),safeText=!['script','style','input','textarea','select','option','html','body'].includes(type);
    let text='';
    if(safeText){
      // Avoid reading a whole container or form; only the selected element's
      // direct text, label, or a bounded semantic text element is meaningful.
      text=clean(el.getAttribute('aria-label')||el.getAttribute('alt')||Array.from(el.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent).join(''),160);
      if(!text&&(/^(h[1-6]|button|a|label|p|span|strong|em)$/).test(type))text=clean(el.innerText,160);
    }
    const component=clean(el.closest('[data-component]')?.getAttribute('data-component'),120);
    const bounds=el.getBoundingClientRect(),unit=(v,extent)=>Math.round(Math.max(0,Math.min(1,v/Math.max(1,extent)))*10000)/10000;
    const x=unit(bounds.left,innerWidth),y=unit(bounds.top,innerHeight),width=Math.max(0,unit(bounds.right,innerWidth)-x),height=Math.max(0,unit(bounds.bottom,innerHeight)-y);
    const rect=width&&height?{x,y,width,height}:null;
    return {tag:type,selector:selectorFor(el),text,ancestry,...(component&&{component}),...(rect&&{rect})};
  }
  // Expose a compact, read-only semantic hierarchy of one selected artboard.
  // Ordinary decorative wrappers are flattened; class names remain actual DOM
  // labels, not inferred React component identities.
  const semanticTags=new Set(['header','nav','main','section','aside','footer','article','form','fieldset','legend','h1','h2','h3','h4','h5','h6','button','a','input','select','textarea','label','img','figure','figcaption','ul','ol','li','table','th','summary']);
  const semanticRoles=new Set(['banner','navigation','main','region','complementary','contentinfo','search','toolbar','form','dialog','alert','tablist','tab','tabpanel','button','link','textbox','searchbox','combobox','listbox','checkbox','radio','switch','heading','status','menu','menuitem','list','listitem','table']);
  const namedClass=el=>Array.from(el.classList??[]).slice(0,12).find(v=>/^(?:[a-z0-9]+[-_])*(?:header|nav|navigation|toolbar|topbar|brand|logo|search|card|panel|menu|sidebar|footer|banner|section|greeting|balance|actions|screen|intro|list|profile|content|main)(?:[-_][a-z0-9]+)*$/i.test(v)&&v.length<=80);
  function collectHierarchy(){
    const rows=[],stack=document.body?[{el:document.body,parent:null}]:[];
    let scans=0,limited=false;
    while(stack.length&&scans<1200&&rows.length<80){
      const {el,parent}=stack.pop(),t=tag(el);scans++;
      if(['script','style','noscript','template','svg','path','defs','symbol','canvas','iframe'].includes(t)||el.hidden||el.getAttribute('aria-hidden')==='true')continue;
      const style=getComputedStyle(el);
      if(style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse')continue;
      let nextParent=parent;
      const role=clean(el.getAttribute('role'),32),named=clean(el.getAttribute('data-component')||el.getAttribute('data-ui')||el.getAttribute('data-testid')||el.getAttribute('aria-label'),120),klass=namedClass(el),hasName=named||safe(el.id)||klass;
      // Framework mount containers carry no designer-facing meaning by themselves.
      // Flatten them only when they have no actual semantic role, label or named UI class.
      const genericMount=t==='div'&&/^(?:root|app|__next|app-root)$/i.test(el.id)&&!named&&!role&&!klass;
      if(t!=='body'&&!genericMount&&(semanticTags.has(t)||semanticRoles.has(role)||hasName)){
        const target=identify(el);
        if(target.rect){
          const label=clean(target.text||named||el.getAttribute('placeholder')||klass||(safe(el.id)?el.id:null)||role||t,160);
          const id='e'+(rows.length+1);rows.push({id,parent,label,target});nextParent=id;
        }
      }
      // Bounded traversal even for very large/deep/non-semantic documents.
      const children=el.children;
      const count=Math.min(children.length,Math.max(0,1200-scans-stack.length));
      if(count<children.length)limited=true;
      for(let i=count-1;i>=0;i--)stack.push({el:children[i],parent:nextParent});
    }
    return {rows,truncated:limited||stack.length>0};
  }
  function locate(saved){
    try{
      if(!saved||typeof saved.selector!=='string'||saved.selector.length>512)return null;
      const matches=document.querySelectorAll(saved.selector);
      if(matches.length!==1)return null;
      const el=matches[0],current=identify(el);
      if(!current.rect||current.tag!==saved.tag||current.component!==saved.component||current.text!==saved.text)return null;
      // A row number cannot distinguish two identical controls after a reorder.
      if(!stable(el)&&saved.selector.includes(':nth-of-type')){
        if(!saved.text)return null;
        let count=0;
        for(const candidate of document.getElementsByTagName(saved.tag)){
          const peer=identify(candidate);
          if(peer.text===saved.text&&peer.component===saved.component&&++count>1)return null;
        }
      }
      return current;
    }catch{return null}
  }
  window.addEventListener('message',event=>{
    const data=event.data;
    if(event.source!==window.parent||event.origin!==location.origin||typeof data?.requestId!=='string'||data.requestId.length>80)return;
    if(data.type==='uiloom:locate-agent-element'){
      let rect=null;
      try{
        if(safe(data.element)){
          const id=CSS.escape(data.element),matches=document.querySelectorAll('#'+id+', [data-ui="'+id+'"], [data-component="'+id+'"], [data-testid="'+id+'"], [data-test="'+id+'"]');
          if(matches.length===1)rect=identify(matches[0]).rect??null;
        }
      }catch{}
      window.parent.postMessage({type:'uiloom:agent-element-located',requestId:data.requestId,rect},event.origin);return;
    }
    if(data.type==='uiloom:locate-elements'){
      if(Array.isArray(data.targets)&&data.targets.length<=64)
        window.parent.postMessage({type:'uiloom:elements-located',requestId:data.requestId,targets:data.targets.map(locate)},event.origin);
      return;
    }
    if(data.type==='uiloom:inspect-elements'){
      let tree={rows:[],truncated:false};
      try{tree=collectHierarchy()}catch{}
      window.parent.postMessage({type:'uiloom:elements-inspected',requestId:data.requestId,tree},event.origin);return;
    }
    if(data.type!=='uiloom:inspect-element')return;
    if(![data.x,data.y].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return;
    const x=Math.min(innerWidth-1,Math.max(0,data.x*innerWidth)),y=Math.min(innerHeight-1,Math.max(0,data.y*innerHeight));
    const element=document.elementFromPoint(x,y);
    const choices=[];
    try{
      const control=element?.closest('button,a[href],input,select,textarea,label,summary,[role="button"],[role="link"],[role="tab"],[role="checkbox"],[role="switch"]');
      for(const el of new Set([control,element,(control??element)?.parentElement])){
        if(!el||el===document.body||el===document.documentElement||el.matches('div:is(#root,#app,#__next,#app-root)'))continue;
        const target=identify(el);
        if(target.rect)choices.push(target);
      }
    }catch{}
    window.parent.postMessage({type:'uiloom:element-inspected',requestId:data.requestId,target:choices[0]??null,choices},event.origin);
  });
}
