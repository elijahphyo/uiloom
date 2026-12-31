import { mkdirSync, watch } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { workspaceFile } from './workspace.mjs';
import { readManifest, manifestFilename, MANIFEST, BOARD_BACKUP, renderSources, surfaceFor } from './uiloom-model.mjs';

export const isReact = file => /\.[jt]sx$/.test(file);
const eligible = file => !/(^|\/)(node_modules|\.git|\.cache)(\/|$)/.test(file) && ![BOARD_BACKUP,'moodboard.json'].includes(file) && /\.(html|[jt]sx?|mjs|css|json|svg|webp|png|jpe?g|gif|woff2?)$/i.test(file);
const fileKey = file => process.platform === 'win32' ? file.toLowerCase() : file;
const relative = (root,file) => path.relative(root,file).split(path.sep).join('/');

function renderSignatures(manifest) {
  const entries=new Map();
  if(!manifest)return entries;
  for(const screen of manifest.screens){
    for(const variant of screen.variants.filter(v=>v.status==='implemented')){
      const source=variant.source??screen.source;
      if(!entries.has(source))entries.set(source,[]);
      entries.get(source).push(JSON.stringify({screen:screen.id,variant:variant.id,fixture:variant.fixture??{},renderer:screen.renderer,liveVariants:screen.liveVariants??(screen.renderer==='react'),liveGroup:screen.liveGroup??null,themes:screen.themes??[],surface:surfaceFor(manifest,screen),
        devices:manifest.devices.filter(d=>screen.devices.includes(d.id)).map(d=>({id:d.id,width:d.width,height:d.height})).sort((a,b)=>a.id.localeCompare(b.id)),
        tweaks:manifest.tweaks??[]}));
    }
  }
  return new Map([...entries].map(([source,contexts])=>[source,JSON.stringify(contexts.sort())]));
}
export function createProject(root) {
  root=path.resolve(root);
  const prefix = '/__uiloom/modules/' + randomUUID() + '/';
  let current = { pages: new Map(), assets: new Map(), dependencies: new Set() };
  let previousAssets = new Map();
  let initialized = false, closed = false;
  let structure, registeredSources = [], graphFilename=MANIFEST;
  let sourceSignature, contextSignatures=new Map();
  const retry = new Set();
  let work = Promise.resolve();
  let watcher, timer, error;
  let revision = 0;
  const changes = [];
  const pending = new Set();
  const externalWatchers = new Map();

  function record(files, sources = []) {
    changes.push({revision:++revision,files:[...files],sources:[...sources]});
    if(changes.length>32)changes.shift();
  }
  function queueChange(file) {
    if(closed || !eligible(file))return;
    pending.add(file);
    clearTimeout(timer);
    timer=setTimeout(()=>{const paths=[...pending];pending.clear();enqueue(paths);},120);
  }
  function updateExternalWatchers(dependencies) {
    if(closed)return;
    const directories=new Map();
    for(const file of dependencies){
      const rel=relative(root,file);
      if(!rel.startsWith('../')&&!path.isAbsolute(rel))continue;
      const dir=path.dirname(file);if(!directories.has(dir))directories.set(dir,new Map());
      directories.get(dir).set(fileKey(file),rel);
    }
    for(const [dir,entry] of externalWatchers){if(!directories.has(dir)){entry.watcher.close();externalWatchers.delete(dir);}}
    for(const [dir,files] of directories){
      const existing=externalWatchers.get(dir);if(existing){existing.files=files;continue;}
      const entry={files,watcher:null};
      try{
        entry.watcher=watch(dir,{persistent:false},(_,name)=>{
          if(name){const rel=entry.files.get(fileKey(path.resolve(dir,String(name))));if(rel)queueChange(rel);}
          else for(const rel of entry.files.values())queueChange(rel);
        });
        entry.watcher.on('error',()=>{entry.watcher.close();if(externalWatchers.get(dir)===entry)externalWatchers.delete(dir);});
        externalWatchers.set(dir,entry);
      }catch{ /* Explicit Reload remains available if an external directory cannot be watched. */ }
    }
  }

  async function rebuild(paths,force=false) {
    for (const file of paths) retry.add(file);
    try {
      const manifest = await readManifest(root);
      const filename = await manifestFilename(root);
      const layout = manifest;
      const sourceFiles = [...new Set(manifest ? renderSources(manifest) : [])];
      const files = sourceFiles.filter(isReact);
      let next = { pages: new Map(), assets: new Map(), dependencies:new Set() };
      const nextSourceSignature = JSON.stringify(files);
      const metadataOnly = !force && manifest && !error && nextSourceSignature === sourceSignature && paths.every(file => [MANIFEST].includes(file));
      if (metadataOnly) next = current;
      else if (files.length) {
        const runtime = await import('./react/compile.mjs').catch(cause => {
          if (cause.code !== 'ERR_MODULE_NOT_FOUND') throw cause;
          throw new Error('React tooling is missing. Install UILoom through npm, or run npm ci at the source repository root.');
        });
        for(const file of files)if(!await workspaceFile(root,file))throw new Error('React entry must be a regular project-local file: '+file);
        next = await runtime.compile(root, files, prefix);
      }
      const changed = new Set([...retry].filter(file => !isReact(file)||/^(?:src\/)?components\//.test(file)||/^component-preview\.[jt]sx$/.test(file)));
      const changedSources = new Set();
      const nextContexts=renderSignatures(manifest);
      for(const [file,signature] of nextContexts){if(contextSignatures.get(file)!==signature)changedSources.add(file);}
      contextSignatures=nextContexts;
      const signature = JSON.stringify(layout);
      if (signature !== structure) changed.add(filename);
      structure = signature;
      sourceSignature = nextSourceSignature;
      for(const [file,html] of next.pages){
        if(current.pages.get(file)!==html||error||force){changed.add(file);changedSources.add(file);}
      }
      // HTML has no esbuild dependency graph. Project-local scripts, CSS and assets may affect any HTML entry.
      const htmlAssetChange=[...retry].some(file=>!file.startsWith('../')&&!isReact(file)&&![MANIFEST].includes(file)&&!/\.html$/i.test(file));
      for(const file of sourceFiles.filter(file=>!isReact(file))){if(force||retry.has(file)||htmlAssetChange)changedSources.add(file);}
      retry.clear();
      registeredSources=sourceFiles;
      graphFilename=filename;
      if(next!==current){previousAssets=current.assets;current=next;updateExternalWatchers(next.dependencies??new Set());}
      error = null;
      if(initialized)record(changed,changedSources);
    }catch(cause){
      error=cause.message;
      record([],[]);
    }
    initialized=true;
  }
  function enqueue(paths,force=false){work=work.then(()=>rebuild(paths,force));return work;}
  function stateSince(since){
    const missed=since<revision-changes.length||since>revision;
    const recent=changes.filter(item=>item.revision>since);
    const files=missed?[graphFilename,...registeredSources]:[...new Set(recent.flatMap(item=>item.files))];
    const sources=missed?[...registeredSources]:[...new Set(recent.flatMap(item=>item.sources))];
    return {revision,files,sources,error};
  }
  return {
    start(){
      mkdirSync(root,{recursive:true});
      watcher=watch(root,{recursive:true,persistent:false},(_,name)=>queueChange(name?.replaceAll('\\','/')??MANIFEST));
      watcher.on('error',cause=>{error=cause.message;record([],[]);});
      enqueue([]);
    },
    close(){closed=true;clearTimeout(timer);watcher?.close();for(const e of externalWatchers.values())e.watcher.close();externalWatchers.clear();},
    async page(file){await work;return current.pages.get(file)??(error&&'<pre>'+error.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre>');},
    async refreshManifest(){await enqueue([await manifestFilename(root)]);},
    async refreshSources(){const since=revision;await enqueue([],true);return stateSince(since);},
    asset(url){return current.assets.get(url)??previousAssets.get(url);},
    async updates(since){await work;return stateSince(since);},
  };
}
