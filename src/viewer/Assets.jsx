import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ExplorerSearch} from './ExplorerToolbar.jsx';
import {ChromeDialog,moveMenuFocus} from './WorkspaceControls.jsx';

const imageTypes='image/png,image/jpeg,image/gif,image/webp';
const assetDragType='application/x-uiloom-asset-path';
const previewUrl=(path,revision)=>'/__uiloom/inventory-preview?path='+encodeURIComponent(path)+'&v='+encodeURIComponent(revision);
const base=path=>path.split('/').at(-1);
const parent=path=>path.split('/').slice(0,-1).join('/');
const writable=path=>path==='assets'||path.startsWith('assets/');
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function Glyph({name}) {
  const paths={folder:'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',image:'M3 4h18v16H3zM3 17l5-5 4 4 4-6 5 7M8 8h.01',plus:'M12 5v14M5 12h14',up:'M9 6l-6 6 6 6M3 12h17',upload:'M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4',close:'M6 6l12 12M18 6 6 18',minus:'M5 12h14',fit:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',file:'M5 3h9l5 5v13H5zM14 3v6h5',expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',folderOpen:'M3 18V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v2M3 18l4-7h15l-4 7z',folderPlus:'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 11v6m-3-3h6',copy:'M8 8h12v12H8zM4 16V4h12',reveal:'M3 7h5l2 3h11v10H3zM13 3h8v8m-8 0 8-8',trash:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5',remove:'M4 5h16v14H4zM8 12h8'};
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]??paths.file}/></svg>;
}
async function api(endpoint,method,input){
  const response=await fetch('/__uiloom/'+endpoint,{method,...(input&&{headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error??'Request failed.');
  return data;
}
const deletedAssetEvent='uiloom:asset-deleted';
async function boardRequest(cards,tag){
  const response=await fetch('/__uiloom/moodboard',cards?{method:'PUT',headers:{'Content-Type':'application/json','If-Match':tag??''},body:JSON.stringify({cards})}:{cache:'no-store'});
  const board=await response.json();
  if(!response.ok){const error=new Error(board.error??'Moodboard request failed.');error.status=response.status;throw error}
  return {board,tag:response.headers.get('ETag')};
}
function DeleteAssetDialog({path,onClose,onDeleted}){
  const [working,setWorking]=useState(false),[error,setError]=useState('');
  async function confirm(){
    if(working)return;setWorking(true);setError('');
    try{
      const result=await api('delete-asset','POST',{path,confirm:true});
      window.dispatchEvent(new CustomEvent(deletedAssetEvent,{detail:result}));onDeleted?.(result);onClose();
    }catch(e){setError(e.message);setWorking(false)}
  }
  return createPortal(<div style={{display:'contents'}} onKeyDown={e=>e.stopPropagation()}>
    <ChromeDialog title="Delete asset file?" onClose={()=>{if(!working)onClose()}}>
      <div className="ul-delete-asset-confirm"><p> Permanently delete <strong>{path}</strong> from your workspace?</p><p>This removes all Moodboard references. Screens and components that use this asset may stop rendering. This cannot be undone in UILoom.</p>{error&&<p role="alert" className="ul-asset-error">{error}</p>}
      <div className="ul-row"><button type="button" autoFocus disabled={working} onClick={onClose}>Cancel</button><button type="button" className="ul-danger" disabled={working} onClick={confirm}>{working?'Deleting...':'Delete asset'}</button></div></div>
    </ChromeDialog>
  </div>,document.querySelector('.ul-workspace'));
}
function dataOf(file){
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Could not read image.'));reader.readAsDataURL(file)});
}
async function upload(files,folder){
  const uploaded=[];
  for(const file of files){
    if(!imageTypes.split(',').includes(file.type)||file.size>10*1024*1024)throw new Error('Use PNG, JPEG, GIF or WebP images up to 10 MB.');
    const result=await api('assets','POST',{action:'upload',folder,name:file.name,type:file.type,data:await dataOf(file)});
    uploaded.push(result.path);
  }
  return uploaded;
}
function useInventory(revision){
  const [data,setData]=useState(null),[error,setError]=useState('');
  useEffect(()=>{const controller=new AbortController();setError('');fetch('/__uiloom/inventory',{signal:controller.signal}).then(r=>{if(!r.ok)throw new Error('Assets are unavailable.');return r.json()}).then(setData).catch(e=>{if(e.name!=='AbortError')setError(e.message)});return()=>controller.abort()},[revision]);
  return {data,error};
}

export function AssetsPanel({readOnly=false,revision,onRefresh,onPreview,onUse,folder:controlledFolder,onFolderChange}){
  const [localFolder,setLocalFolder]=useState('assets'),folder=controlledFolder??localFolder,setFolder=onFolderChange??setLocalFolder;
  const {data,error}=useInventory(revision);
  const [query,setQuery]=useState(''),[folderName,setFolderName]=useState(null),[busy,setBusy]=useState(false),[failure,setFailure]=useState(''),[menu,setMenu]=useState(null),[deletePath,setDeletePath]=useState(null),[dragging,setDragging]=useState(null);
  const input=useRef(null),menuRef=useRef(null),dragGhost=useRef(null),assets=data?.assets??[],allFolders=data?.assetFolders??[];
  const folders=allFolders.some(f=>f.path==='assets')?allFolders:[{name:'assets',path:'assets'},...allFolders];
  const roots=new Set(['assets','src/assets','public/assets']);
  const needle=query.trim().toLowerCase();
  const matching=item=>item.path.toLowerCase().includes(needle);
  const visibleFolders=folders.filter(item=>needle?matching(item):folder?parent(item.path)===folder:roots.has(item.path));
  const visibleAssets=assets.filter(item=>needle?matching(item):folder?parent(item.path)===folder:false);
  const destination=writable(folder)?folder:'assets',canWrite=!readOnly&&(!folder||writable(folder));
  const change=next=>{setFolder(next);setQuery('');setFolderName(null);setFailure('');setMenu(null)};
  const rootPath=[...roots].find(path=>folder===path||folder.startsWith(path+'/'));
  const crumbs=rootPath?[{name:rootPath,path:rootPath},...folder.slice(rootPath.length).split('/').filter(Boolean).map((name,i,parts)=>({name,path:rootPath+'/'+parts.slice(0,i+1).join('/')}))]:[];
  async function perform(work){if(busy||readOnly)return;setBusy(true);setFailure('');try{await work()}catch(e){setFailure(e.message)}finally{setBusy(false);onRefresh()}}
  async function importFiles(files){await perform(async()=>{const paths=await upload(files,destination);if(!folder)change(destination);onUse?.(paths)})}
  function createFolder(e){e.preventDefault();const name=folderName?.trim();if(!name)return;perform(async()=>{if(name.includes('/')||name.includes('\\'))throw new Error('Enter one folder name.');const result=await api('assets','POST',{action:'folder',folder:destination+'/'+name});change(result.path)})}
  function showMenu(e,item,kind){
    e.preventDefault();e.stopPropagation();
    const box=e.currentTarget.getBoundingClientRect();
    const x=e.type==='contextmenu'?e.clientX:box.left+8,y=e.type==='contextmenu'?e.clientY:box.bottom;
    const origin=e.currentTarget.closest("button")??e.currentTarget.querySelector("button:enabled")??document.activeElement;
    setMenu({item,kind,origin,x:clamp(x,6,Math.max(6,innerWidth-256)),y:clamp(y,6,Math.max(6,innerHeight-224))});
  }
  const keyMenu=(e,item,kind)=>{if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')showMenu(e,item,kind)};
  useEffect(()=>{
    if(!menu)return;
    requestAnimationFrame(()=>menuRef.current?.querySelector('button:enabled')?.focus({preventScroll:true}));
    const outside=e=>{if(!menuRef.current?.contains(e.target))setMenu(null)};
    const escape=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setMenu(null);menu.origin?.focus({preventScroll:true})}};
    window.addEventListener('pointerdown',outside,true);window.addEventListener('keydown',escape,true);
    return()=>{window.removeEventListener('pointerdown',outside,true);window.removeEventListener('keydown',escape,true)};
  },[menu]);
  const act=fn=>{setMenu(null);fn()};
  const copyPath=path=>act(async()=>{try{await navigator.clipboard.writeText(path)}catch{setFailure('Could not copy the asset path.')}});
  const reveal=path=>act(async()=>{setFailure('');try{await api('reveal-asset','POST',{path})}catch(e){setFailure(e.message)}});
  function clearDrag(){
    dragGhost.current?.remove();dragGhost.current=null;setDragging(null);
  }
  useEffect(()=>()=>{dragGhost.current?.remove()},[]);
  function startAssetDrag(e,item){
    if(!onUse||!item.preview){e.preventDefault();return}
    const transfer=e.dataTransfer;transfer.setData(assetDragType,item.path);transfer.effectAllowed='copy';
    setDragging(item.path);dragGhost.current?.remove();
    const ghost=document.createElement('div');ghost.className='ul-asset-drag-ghost';
    const thumbnail=e.currentTarget.querySelector('img')?.cloneNode(true);
    if(thumbnail){thumbnail.removeAttribute('loading');ghost.appendChild(thumbnail)}
    const label=document.createElement('span');label.textContent=base(item.path);ghost.appendChild(label);
    document.body.appendChild(ghost);dragGhost.current=ghost;
    transfer.setDragImage(ghost,18,18);
  }

  const drop=e=>{const files=[...e.dataTransfer.files];if(files.length&&canWrite){e.preventDefault();e.stopPropagation();importFiles(files)}};
  return <div className="ul-assets" onPaste={e=>{if(deletePath||onUse||e.target.closest('input,textarea')||!canWrite)return;const files=[...e.clipboardData.files].filter(f=>f.type.startsWith('image/'));if(files.length){e.preventDefault();e.stopPropagation();importFiles(files)}}}
    onDragOver={e=>{if(canWrite&&[...e.dataTransfer.types].includes('Files')){e.preventDefault();e.stopPropagation()}}} onDrop={drop}
    onContextMenu={e=>{if(canWrite&&!e.target.closest('input,button'))showMenu(e,null,'background')}}>
    <div className="ul-assets-toolbar"><h3>Assets</h3><ExplorerSearch label="Search assets" value={query} onChange={setQuery}>
      <button type="button" title="New folder" aria-label="New asset folder" disabled={busy||!canWrite} onClick={()=>setFolderName('')}><Glyph name="folder"/><span className="ul-asset-folder-plus">+</span></button>
      <button type="button" title="Import images" aria-label="Import images" disabled={busy||!canWrite} onClick={()=>input.current?.click()}><Glyph name="upload"/></button>
      <input type="file" accept={imageTypes} multiple hidden ref={input} onChange={e=>{const files=[...e.target.files];e.target.value='';if(files.length)importFiles(files)}}/>
    </ExplorerSearch></div>
    <nav className="ul-assets-location" aria-label="Asset folder path">
      {folder&&<button aria-label="Parent asset folder" title="Parent folder" onClick={()=>change(roots.has(folder)?'':parent(folder))}><Glyph name="up"/></button>}
      <div className="ul-assets-breadcrumb">{!folder?<span>All folders</span>:crumbs.map((crumb,index)=><React.Fragment key={crumb.path}>{index>0&&<span className="ul-asset-path-divider" aria-hidden="true">/</span>}<button type="button" title={crumb.path} aria-current={index===crumbs.length-1?'page':undefined} onClick={()=>change(crumb.path)}>{crumb.name}</button></React.Fragment>)}</div>
    </nav>
    {folderName!==null&&<form className="ul-asset-folder-form" onSubmit={createFolder}><input placeholder="Folder name" aria-label="Folder name" value={folderName} autoFocus onChange={e=>setFolderName(e.target.value)} maxLength={80}/><button disabled={busy||!folderName.trim()}>Create</button><button type="button" aria-label="Cancel folder" onClick={()=>setFolderName(null)}><Glyph name="close"/></button></form>}
    {(error||failure)&&<p className="ul-asset-error" role="alert">{error||failure}</p>}
    {busy&&<p role="status" className="ul-muted">Saving assets...</p>}
    {!data?<p className="ul-muted">Loading assets...</p>:<div className="ul-asset-list">
      {visibleFolders.map(item=><button type="button" className="ul-asset-row ul-asset-folder" key={item.path} onClick={()=>change(item.path)} onContextMenu={e=>showMenu(e,item,'folder')} onKeyDown={e=>keyMenu(e,item,'folder')} title={item.path}><span className="ul-asset-thumb"><Glyph name="folder"/></span><span><strong>{roots.has(item.path)?item.path:item.name}</strong>{needle&&<small>{parent(item.path)}</small>}</span><span aria-hidden="true">&rsaquo;</span></button>)}
      {visibleAssets.map(item=><div className="ul-asset-entry" key={item.path} data-dragging={dragging===item.path||undefined} onContextMenu={e=>showMenu(e,item,'file')} onKeyDown={e=>keyMenu(e,item,'file')}><button type="button" className="ul-asset-row" aria-label={item.preview?'Preview '+item.name:item.name} title={onUse&&item.preview?item.path+' - Drag onto Moodboard':item.path} draggable={!!onUse&&!!item.preview} onDragStart={e=>startAssetDrag(e,item)} onDragEnd={clearDrag} onClick={e=>item.preview?onPreview(item):showMenu(e,item,'file')}><span className="ul-asset-thumb">{item.preview?<img alt="" draggable="false" loading="lazy" src={previewUrl(item.path,revision)}/>:<Glyph name="file"/>}</span><span><strong>{base(item.path)}</strong>{needle&&<small>{parent(item.path)}</small>}</span></button></div>)}
      {!visibleAssets.length&&!visibleFolders.length&&<p className="ul-muted">{needle?'No matching assets.':'This folder is empty.'}</p>}
    </div>}
    {deletePath&&<DeleteAssetDialog path={deletePath} onClose={()=>setDeletePath(null)} onDeleted={()=>onRefresh()}/>}
    {menu&&createPortal(<div ref={menuRef} className="ul-asset-context ul-menu" role="menu" aria-label="Asset actions" onKeyDown={moveMenuFocus} style={{left:menu.x,top:menu.y,right:'auto'}} onPointerDown={e=>e.stopPropagation()} onContextMenu={e=>{e.preventDefault();e.stopPropagation()}}>
      {menu.kind==='folder'&&<><button role="menuitem" onClick={()=>act(()=>change(menu.item.path))}><Glyph name="folderOpen"/><span>Open folder</span></button>{writable(menu.item.path)&&<button role="menuitem" onClick={()=>act(()=>{change(menu.item.path);setFolderName('')})}><Glyph name="folderPlus"/><span>New subfolder</span></button>}</>}
      {menu.kind==='file'&&menu.item.preview&&<><button role="menuitem" onClick={()=>act(()=>onPreview(menu.item))}><Glyph name="eye"/><span>Preview image</span></button>{onUse&&<button role="menuitem" onClick={()=>act(()=>onUse(menu.item.path))}><Glyph name="plus"/><span>Add to Moodboard</span></button>}</>}
      {menu.item&&<button role="menuitem" onClick={()=>copyPath(menu.item.path)}><Glyph name="copy"/><span>{menu.kind==='file'?'Copy asset path':'Copy folder path'}</span></button>}
      {menu.kind==='file'&&writable(menu.item.path)&&<button role="menuitem" onClick={()=>reveal(menu.item.path)}><Glyph name="reveal"/><span>Reveal in file manager</span></button>}
      {menu.kind==='file'&&writable(menu.item.path)&&<button role="menuitem" className="ul-asset-delete-action" onClick={()=>act(()=>setDeletePath(menu.item.path))}><Glyph name="trash"/><span>Delete asset</span></button>}
      {menu.kind==='background'&&<><button role="menuitem" onClick={()=>act(()=>setFolderName(''))}><Glyph name="folderPlus"/><span>New folder</span></button><button role="menuitem" onClick={()=>act(()=>input.current?.click())}><Glyph name="upload"/><span>Import images</span></button></>}
    </div>,document.querySelector('.ul-workspace'))}
  </div>
}

const cameraKey='uiloom:moodboard-camera:v1';
function storedMoodCamera(){
  try {
    const value=JSON.parse(localStorage.getItem(cameraKey));
    if(value&&[value.x,value.y,value.scale].every(Number.isFinite)&&Math.abs(value.x)<=1e9&&Math.abs(value.y)<=1e9&&value.scale>=.01&&value.scale<=4)return {x:value.x,y:value.y,scale:value.scale};
  }catch{}
  return null;
}
const missingSize={width:160,height:40,missing:true};
function naturalSize(image){
  const width=image.naturalWidth,height=image.naturalHeight;
  if(!width||!height)return missingSize;
  // Keep normal images at exactly one source pixel per CSS pixel at 100%.
  // Bound pathological layout dimensions without altering the asset file or its aspect ratio.
  const factor=Math.min(1,32768/Math.max(width,height));
  return {width:Math.max(1,width*factor),height:Math.max(1,height*factor)};
}
export function MoodBoard({readOnly=false,revision,onRefresh,onPreview,folder,onOpenAssets,assetsOpen=false,addRequest,activeModal}){
  const [restoredCamera]=useState(storedMoodCamera);
  const [cards,setCards]=useState([]),cardsRef=useRef([]),[ready,setReady]=useState(false),[camera,setCamera]=useState(()=>restoredCamera??{x:0,y:0,scale:1}),cameraRef=useRef(camera);
  const [selected,setSelected]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[sizes,setSizes]=useState({}),sizesRef=useRef({});
  const [menu,setMenu]=useState(null),[deletePath,setDeletePath]=useState(null),[dropHint,setDropHint]=useState(null),menuRef=useRef(null),menuOrigin=useRef(null),picker=useRef(null);
  const element=useRef(null),drag=useRef(null),saveQueue=useRef(Promise.resolve()),boardTag=useRef(null),saveGeneration=useRef(0),loaded=useRef(false),lastRequest=useRef(null),initialFit=useRef(!restoredCamera),fitted=useRef(false);
  const {data}=useInventory(revision);
  const assetItems=new Map((data?.assets??[]).map(item=>[item.path,item]));
  const sizeOf=path=>sizesRef.current[path]??missingSize;
  function remember(path,size){
    const previous=sizesRef.current[path];if(previous&&previous.width===size.width&&previous.height===size.height&&previous.missing===size.missing)return;
    sizesRef.current={...sizesRef.current,[path]:size};setSizes(sizesRef.current);
  }
  function measure(path){
    if(sizesRef.current[path]&&!sizesRef.current[path].missing)return Promise.resolve(sizeOf(path));
    return new Promise(resolve=>{const image=new Image();let done=false;const finish=size=>{if(done)return;done=true;clearTimeout(timer);remember(path,size);resolve(size)};const timer=setTimeout(()=>finish(missingSize),8000);image.onload=()=>finish(naturalSize(image));image.onerror=()=>finish(missingSize);image.src=previewUrl(path,revision)});
  }
  function setCameraNow(next,fitView=false){
    fitted.current=fitView;
    cameraRef.current=next;setCamera(next);
    try{localStorage.setItem(cameraKey,JSON.stringify(next))}catch{}
  }
  function setCardsNow(next){cardsRef.current=next;setCards(next)}
  function applyBoard(result){
    boardTag.current=result.tag;setCardsNow(result.board.cards);
  }
  function save(next){
    if(readOnly)return Promise.resolve();
    setCardsNow(next);setError('');
    const generation=saveGeneration.current;
    saveQueue.current=saveQueue.current.catch(()=>{}).then(async()=>{
      if(generation!==saveGeneration.current)return;
      try{
        const result=await boardRequest(next,boardTag.current);
        if(generation===saveGeneration.current)boardTag.current=result.tag;
      }catch(e){
        if(generation!==saveGeneration.current)return;
        if(e.status===400||e.status===412||e.status===428){
          const refreshed=++saveGeneration.current;
          try{const current=await boardRequest();if(refreshed===saveGeneration.current){applyBoard(current);setError(e.message+' Current references reloaded; try again.')}}catch(error){setError(error.message)}
        }else setError('Could not save Moodboard: '+e.message);
      }
    });
  }
  useEffect(()=>{let live=true;const generation=saveGeneration.current;boardRequest().then(result=>{if(live&&generation===saveGeneration.current){applyBoard(result);loaded.current=true;setReady(true)}}).catch(e=>{if(live&&generation===saveGeneration.current)setError(e.message)});return()=>{live=false}},[]);
  useEffect(()=>{
    const removed=e=>{
      const result=e.detail;if(!result?.board||!result.boardTag)return;
      ++saveGeneration.current;applyBoard({board:result.board,tag:result.boardTag});loaded.current=true;setReady(true);
      setSelected(value=>value===result.path?null:value);setError('');
    };
    window.addEventListener(deletedAssetEvent,removed);
    return()=>window.removeEventListener(deletedAssetEvent,removed);
  },[]);

  function zoomAt(factor,clientX,clientY){
    const rect=element.current?.getBoundingClientRect();if(!rect)return;
    initialFit.current=false;
    const x=clientX??(rect.left+rect.width/2),y=clientY??(rect.top+rect.height/2),c=cameraRef.current;
    const scale=clamp(c.scale*factor,.01,4),ratio=scale/c.scale;
    setCameraNow({x:(x-rect.left)-(x-rect.left-c.x)*ratio,y:(y-rect.top)-(y-rect.top-c.y)*ratio,scale});
  }
  useEffect(()=>{const el=element.current;const wheel=e=>{
    const modified=e.ctrlKey||e.metaKey,target=e.target;if(!target?.closest)return;
    if(target.closest('.ul-mood-tools')){
      if(modified){e.preventDefault();zoomAt(Math.exp(-e.deltaY*.004))}
      return;
    }
    e.preventDefault();initialFit.current=false;
    if(modified)zoomAt(Math.exp(-e.deltaY*.004),e.clientX,e.clientY);else{const c=cameraRef.current;setCameraNow({...c,x:c.x-e.deltaX,y:c.y-e.deltaY})}
  };el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel)},[readOnly]);
  async function add(paths,dropPoint=null){
    if(readOnly)return;
    if(!loaded.current)return;
    initialFit.current=false;
    await Promise.all(paths.map(measure));
    const rect=element.current?.getBoundingClientRect();if(!rect)return;
    const c=cameraRef.current,next=[...cardsRef.current];let last=null,changed=false,offset=0;
    for(const path of paths){
      const size=sizeOf(path),existing=next.find(v=>v.path===path);
      if(existing){last=existing;continue}
      let x,y;
      if(dropPoint){
        // The actual viewport pointer maps to the natural image's center in board coordinates.
        // An explicit drop is intentional: don't move the camera or auto-arrange around it.
        x=dropPoint.x-size.width/2+offset;y=dropPoint.y-size.height/2;offset+=size.width+32;
      }else{
        x=Math.round((rect.width/2-c.x)/c.scale-size.width/2);y=Math.round((rect.height/2-c.y)/c.scale-size.height/2);
        const overlaps=next.some(v=>{const other=sizeOf(v.path);return x<v.x+other.width+30&&x+size.width+30>v.x&&y<v.y+other.height+30&&y+size.height+30>v.y});
        if(overlaps)x=Math.max(...next.map(v=>v.x+sizeOf(v.path).width))+40;
        if(x+size.width>1000000){x=0;y=Math.max(0,...next.map(v=>v.y+sizeOf(v.path).height))+40}
      }
      last={path,x:clamp(Math.round(x),-1000000,1000000),y:clamp(Math.round(y),-1000000,1000000)};next.push(last);changed=true;
    }
    if(last){
      const size=sizeOf(last.path);setSelected(last.path);
      // Dragging an already-referenced image selects/reveals it without moving or duplicating it.
      if(!dropPoint||!changed)setCameraNow({...c,x:rect.width/2-(last.x+size.width/2)*c.scale,y:rect.height/2-(last.y+size.height/2)*c.scale});
    }
    if(changed)save(next);
  }
  useEffect(()=>{if(!ready||!addRequest||addRequest===lastRequest.current)return;lastRequest.current=addRequest;add(addRequest.paths).catch(e=>setError(e.message))},[ready,addRequest]);
  async function importFiles(files,dropPoint=null){
    if(readOnly)return;
    if(!loaded.current||busy||!files.length)return;
    setBusy(true);setError('');
    try{const paths=await upload(files,writable(folder)?folder:'assets/references');onRefresh();await add(paths,dropPoint)}catch(e){setError(e.message);onRefresh()}finally{setBusy(false)}
  }
  useEffect(()=>{const paste=e=>{if(activeModal||deletePath||document.querySelector('.ul-delete-asset-confirm')||e.target?.closest?.('input,textarea,[contenteditable]'))return;const files=[...e.clipboardData.files].filter(f=>f.type.startsWith('image/'));if(files.length){e.preventDefault();importFiles(files)}};window.addEventListener('paste',paste);return()=>window.removeEventListener('paste',paste)},[folder,busy,ready,activeModal,deletePath]);
  function dropKind(transfer){
    const types=[...transfer.types];
    return types.includes(assetDragType)?'reference':types.includes('Files')?'files':null;
  }
  function dragOver(e){
    const kind=dropKind(e.dataTransfer);if(!kind||!ready||deletePath||readOnly)return;
    e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='copy';
    const r=element.current.getBoundingClientRect();setDropHint({kind,x:e.clientX-r.left,y:e.clientY-r.top});
  }
  function dragLeave(e){
    const r=element.current.getBoundingClientRect();
    if(e.relatedTarget&&element.current.contains(e.relatedTarget))return;
    if((e.clientX||e.clientY)&&(e.clientX<=r.left||e.clientX>=r.right||e.clientY<=r.top||e.clientY>=r.bottom))setDropHint(null);
  }
  useEffect(()=>{const clear=()=>setDropHint(null),outside=e=>{if(!element.current?.contains(e.target))clear()};window.addEventListener('dragend',clear);window.addEventListener('dragover',outside);return()=>{window.removeEventListener('dragend',clear);window.removeEventListener('dragover',outside)}},[]);
  function drop(e){
    const kind=dropKind(e.dataTransfer);setDropHint(null);if(!kind||!ready||deletePath)return;
    e.preventDefault();e.stopPropagation();
    const r=element.current.getBoundingClientRect(),c=cameraRef.current,point={x:(e.clientX-r.left-c.x)/c.scale,y:(e.clientY-r.top-c.y)/c.scale};
    if(kind==='reference'){
      const path=e.dataTransfer.getData(assetDragType);
      if(!assetItems.get(path)?.preview){setError('Only indexed project images can be placed.');return}
      add([path],point).catch(e=>setError(e.message));
    }else{
      const files=[...e.dataTransfer.files];if(files.length)importFiles(files,point);
    }
  }
  function begin(e,path){
    if(e.button!==0&&e.button!==1||e.target.closest('button'))return;
    e.preventDefault();e.stopPropagation();initialFit.current=false;const c=cameraRef.current,card=cardsRef.current.find(v=>v.path===path);
    if(card&&e.button===0&&!readOnly){setSelected(path);e.currentTarget.focus({preventScroll:true});drag.current={card,clientX:e.clientX,clientY:e.clientY,scale:c.scale,moved:false}}
    else{setSelected(null);element.current?.focus({preventScroll:true});drag.current={camera:c,clientX:e.clientX,clientY:e.clientY}}
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e){
    const d=drag.current;if(!d)return;const dx=e.clientX-d.clientX,dy=e.clientY-d.clientY;
    if(d.card){if(Math.abs(dx)+Math.abs(dy)>3)d.moved=true;if(d.moved)setCardsNow(cardsRef.current.map(card=>card.path===d.card.path?{...card,x:clamp(Math.round(d.card.x+dx/d.scale),-1000000,1000000),y:clamp(Math.round(d.card.y+dy/d.scale),-1000000,1000000)}:card))}
    else setCameraNow({...d.camera,x:d.camera.x+dx,y:d.camera.y+dy});
  }
  function finish(){const d=drag.current;drag.current=null;if(d?.card&&d.moved)save(cardsRef.current)}
  function fit(){
    initialFit.current=false;const rect=element.current?.getBoundingClientRect(),items=cardsRef.current;
    if(!rect||!items.length){setCameraNow({x:0,y:0,scale:1});return}
    const left=Math.min(...items.map(c=>c.x)),top=Math.min(...items.map(c=>c.y)),right=Math.max(...items.map(c=>c.x+sizeOf(c.path).width)),bottom=Math.max(...items.map(c=>c.y+sizeOf(c.path).height));
    const scale=clamp(Math.min(Math.max(1,rect.width-64)/(right-left),Math.max(1,rect.height-72)/(bottom-top)),.01,2);
    setCameraNow({scale,x:rect.width/2-(left+right)/2*scale,y:rect.height/2-(top+bottom)/2*scale},true);
  }
  useEffect(()=>{if(ready&&initialFit.current&&cards.every(c=>sizes[c.path]))fit()},[ready,cards,sizes]);
  useEffect(()=>{
    const stage=element.current;
    let previous=stage.getBoundingClientRect();
    const observer=new ResizeObserver(()=>{
      const rect=stage.getBoundingClientRect(),dx=rect.width-previous.width,dy=rect.height-previous.height;
      previous=rect;
      if(!dx&&!dy)return;
      if(fitted.current){fit();return}
      const c=cameraRef.current;
      setCameraNow({...c,x:c.x+dx/2,y:c.y+dy/2});
    });
    observer.observe(stage);return()=>observer.disconnect();
  },[]);
  function preview(path){const item=assetItems.get(path)??{path,name:base(path),type:'image',preview:previewUrl(path,revision)};onPreview(item)}
  function remove(path){if(readOnly)return;save(cardsRef.current.filter(c=>c.path!==path));setSelected(null)}
  function showMenu(e,path=null){
    e.preventDefault();e.stopPropagation();
    const bounds=e.currentTarget.getBoundingClientRect();
    const x=e.type==='contextmenu'?e.clientX:(path?bounds.left+8:bounds.left+bounds.width/2);
    const y=e.type==='contextmenu'?e.clientY:(path?bounds.top+8:bounds.top+bounds.height/2);
    menuOrigin.current=e.currentTarget;setSelected(path);
    setMenu({path,x:clamp(x,6,Math.max(6,innerWidth-274)),y:clamp(y,6,Math.max(6,innerHeight-224))});
  }
  function dismissMenu(restore=false){
    setMenu(null);if(restore)requestAnimationFrame(()=>menuOrigin.current?.focus?.({preventScroll:true}));
  }
  function action(run){dismissMenu();run()}
  function copyAssetPath(path){action(async()=>{try{await navigator.clipboard.writeText(path)}catch{setError('Could not copy the asset path.')}})}
  function revealAssetPath(path){action(async()=>{setError('');try{await api('reveal-asset','POST',{path})}catch(e){setError(e.message)}})}

  useEffect(()=>{
    if(!menu)return;
    requestAnimationFrame(()=>menuRef.current?.querySelector('button:not(:disabled)')?.focus({preventScroll:true}));
    const outside=e=>{if(!menuRef.current?.contains(e.target))dismissMenu()};
    const escape=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismissMenu(true)}};
    window.addEventListener('pointerdown',outside,true);window.addEventListener('keydown',escape,true);
    return()=>{window.removeEventListener('pointerdown',outside,true);window.removeEventListener('keydown',escape,true)};
  },[menu]);
  return <section className="ul-mood-stage" aria-label="Moodboard" ref={element} tabIndex={0} onContextMenu={e=>{if(e.target.closest('.ul-mood-tools')){e.preventDefault();e.stopPropagation();return}showMenu(e,null)}} onKeyDown={e=>{if(e.target===e.currentTarget&&(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'))showMenu(e,null)}} onPointerDown={e=>begin(e,null)} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} data-asset-drop-active={!!dropHint||undefined} onDragOver={dragOver} onDragLeave={dragLeave} onDrop={drop}>
    <div className="ul-mood-world" style={{transform:'translate('+camera.x+'px,'+camera.y+'px) scale('+camera.scale+')','--mood-scale':camera.scale}}>
      {cards.map(card=>{const size=sizes[card.path];return <article key={card.path} className={'ul-mood-card'+(selected===card.path?' selected':'')} tabIndex={0} aria-label={base(card.path)} style={{left:card.x,top:card.y,...(size&&{width:size.width,height:size.height}),zIndex:selected===card.path?2:1}} onPointerDown={e=>begin(e,card.path)} onContextMenu={e=>showMenu(e,card.path)} onDoubleClick={e=>{e.stopPropagation();preview(card.path)}} onFocus={()=>setSelected(card.path)} onKeyDown={e=>{if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'){showMenu(e,card.path)}else if(e.key==='Enter'){e.preventDefault();e.stopPropagation();preview(card.path)}else if(e.key==='Delete'){e.preventDefault();e.stopPropagation();remove(card.path)}else if(e.key==='Escape'){e.stopPropagation();setSelected(null)}}}>
        <img src={previewUrl(card.path,revision)} alt={base(card.path)} draggable="false" onLoad={e=>remember(card.path,naturalSize(e.currentTarget))} onError={()=>remember(card.path,missingSize)} style={size?{width:size.width,height:size.height}:undefined}/>
      </article>})}
    </div>
    {dropHint&&<div className="ul-mood-drop-marker" style={{left:dropHint.x,top:dropHint.y}} aria-hidden="true"><span>{dropHint.kind==='reference'?'Place reference':'Import images'}</span></div>}
    {ready&&!cards.length&&<div className="ul-mood-empty"><p>Paste or drop reference images</p><small>Or import from the Assets Explorer.</small></div>}
    <input ref={picker} type="file" accept={imageTypes} multiple hidden onChange={e=>{const files=[...e.target.files];e.target.value='';importFiles(files)}}/>
    {deletePath&&<DeleteAssetDialog path={deletePath} onClose={()=>setDeletePath(null)} onDeleted={()=>onRefresh()}/>}
    {menu&&createPortal(<div ref={menuRef} className="ul-mood-context ul-menu" role="menu" aria-label={menu.path?'Reference actions':'Moodboard actions'} style={{left:menu.x,top:menu.y,right:'auto'}} onPointerDown={e=>e.stopPropagation()} onContextMenu={e=>{e.preventDefault();e.stopPropagation()}} onKeyDown={moveMenuFocus}>
      {menu.path?<><button role="menuitem" onClick={()=>action(()=>preview(menu.path))}><Glyph name="eye"/><span>Preview image</span></button><button role="menuitem" onClick={()=>copyAssetPath(menu.path)}><Glyph name="copy"/><span>Copy asset path</span></button>{writable(menu.path)&&<button role="menuitem" onClick={()=>revealAssetPath(menu.path)}><Glyph name="reveal"/><span>Reveal in file manager</span></button>}<button role="menuitem" title="Keeps the original asset file" onClick={()=>action(()=>remove(menu.path))}><Glyph name="remove"/><span>Remove from board (keeps file)</span></button>{writable(menu.path)&&<button role="menuitem" className="ul-asset-delete-action" onClick={()=>action(()=>setDeletePath(menu.path))}><Glyph name="trash"/><span>Delete asset</span></button>}</>:<button role="menuitem" disabled={busy||!ready} onClick={()=>action(()=>picker.current?.click())}><Glyph name="plus"/><span>Add reference image...</span></button>}
    </div>,document.querySelector('.ul-workspace'))}
    <div className="ul-mood-tools" inert={readOnly} aria-hidden={readOnly} onPointerDown={e=>e.stopPropagation()}><button title="Zoom out" aria-label="Moodboard zoom out" onClick={()=>zoomAt(.8)}><Glyph name="minus"/></button><span>{Math.round(camera.scale*100)}%</span><button title="Zoom in" aria-label="Moodboard zoom in" onClick={()=>zoomAt(1.25)}><Glyph name="plus"/></button><button title="Fit references" aria-label="Fit Moodboard" onClick={fit}><Glyph name="fit"/></button></div>
    <small className="ul-mood-hint">Drag to pan &middot; Ctrl + scroll to zoom &middot; Ctrl + V to paste</small>
    {busy&&<div className="ul-mood-status" role="status">Importing images...</div>}{error&&<div className="ul-mood-status ul-asset-error" role="alert">{error}</div>}
  </section>
}
