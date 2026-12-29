import { build } from 'esbuild';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFile, realpath, stat } from 'node:fs/promises';
import { fileInfo, workspaceFile } from '../workspace.mjs';
import { tailwindPlugin } from './tailwind.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const react = path.dirname(require.resolve('react/package.json'));
const reactDom = path.dirname(require.resolve('react-dom/package.json'));
const modules = [...new Set([path.dirname(react), path.dirname(reactDom)])];

async function previewSettings(root,dependencies=new Set()) {
  const configName='uiloom.config.json';
  const info=await fileInfo(path.join(root,configName));
  let config={};
  if(info){
    const file=await workspaceFile(root,configName);
    if(!file||info.size>65536) throw new Error('uiloom.config.json must be a regular workspace-local file.');
    config=JSON.parse(await readFile(file,'utf8'));
    if(!config||typeof config!=='object'||Array.isArray(config))throw new Error('Invalid UILoom preview configuration.');
  }
  function relativePath(value,name){
    if(typeof value!=='string'||!value.trim()||value.length>1000||path.posix.isAbsolute(value)||path.win32.isAbsolute(value)||/[\x00-\x1f:\\]/.test(value))throw new Error(name+' must be a relative path.');
    return value;
  }
  let resolutionRoot=root;
  const nodePaths=[];
  if(config.resolveFrom!==undefined){
    resolutionRoot=await realpath(path.resolve(root,relativePath(config.resolveFrom,'resolveFrom')));
    if(!(await stat(resolutionRoot)).isDirectory())throw new Error('resolveFrom must identify a directory.');
    // The explicit app/package may have pnpm links or hoisted dependencies.
    // Do not enumerate or serve that directory; only esbuild import resolution uses it.
    let dir=resolutionRoot;
    while(true){nodePaths.push(path.join(dir,'node_modules'));const parent=path.dirname(dir);if(parent===dir)break;dir=parent;}
  }
  let tsconfig;
  if(config.tsconfig!==undefined){
    tsconfig=await realpath(path.resolve(resolutionRoot,relativePath(config.tsconfig,'tsconfig')));
    if(path.extname(tsconfig).toLowerCase()!=='.json'||!(await stat(tsconfig)).isFile())throw new Error('tsconfig must identify a JSON file.');
  }
  if(config.tailwind!==undefined&&typeof config.tailwind!=='boolean')throw new Error('tailwind must be true or false.');
  return {nodePaths:[...new Set([...nodePaths,...modules])],...(tsconfig&&{tsconfig}),...(config.tailwind&&{plugins:[tailwindPlugin(root,resolutionRoot,dependencies)]})};
}

async function sharedPreview(root){
  const names=['component-preview.jsx','component-preview.tsx'];
  const found=[];
  for(const name of names){
    if(!await fileInfo(path.join(root,name)))continue;
    if(!await workspaceFile(root,name))throw new Error('The shared component preview wrapper must be workspace-local.');
    found.push(name);
  }
  if(found.length>1)throw new Error('Keep only one shared component-preview.jsx or .tsx wrapper.');
  return found[0];
}

export async function compile(root, files, prefix) {
  const cssDependencies=new Set(),settings=await previewSettings(root,cssDependencies);
  const entries = { client: path.join(here, 'client.jsx') };
  files.forEach((file, i) => { entries['screen' + i] = path.join(root, file); });
  const result = await build({
    absWorkingDir: root, entryPoints: entries, outdir: 'board-output',
    entryNames: '[name]-[hash]', chunkNames: 'shared-[hash]',
    bundle: true, splitting: true, format: 'esm', platform: 'browser',
    jsx: 'automatic', target: 'es2022', minify: true, write: false, metafile: true,
    define: { 'process.env.NODE_ENV': '"production"' },
    alias: { react, 'react-dom': reactDom },
    ...settings, logLevel: 'silent',
    loader: Object.fromEntries(['.svg', '.webp', '.png', '.jpg', '.jpeg', '.gif', '.woff', '.woff2'].map(ext => [ext, 'dataurl'])),
  });
  const assets = new Map(result.outputFiles.map(item => [prefix + path.basename(item.path), item.contents]));
  const outputs = new Map();
  for (const [name, info] of Object.entries(result.metafile.outputs)) {
    if (!info.entryPoint || !name.endsWith('.js')) continue;
    outputs.set(path.basename(name).split('-')[0], {
      js: prefix + path.basename(name),
      css: info.cssBundle && prefix + path.basename(info.cssBundle),
    });
  }
  const pages = new Map(files.map((file, i) => {
    const entry = outputs.get('screen' + i);
    const css = entry.css ? '<link rel="stylesheet" href="' + entry.css + '">' : '';
    const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
      '<meta name="board-entry" content="' + entry.js + '">' +
      '<style>body{margin:0}</style>' + css + '</head><body><div id="root"></div>' +
      '<script type="module" src="' + outputs.get('client').js + '"></script></body></html>';
    return [file, html];
  }));
  const dependencies = new Set([...Object.keys(result.metafile.inputs).map(file => path.resolve(root,file)),...cssDependencies].filter(file => {
    const rel = path.relative(here,file);
    const runtime = rel === '' || (!rel.startsWith('..'+path.sep) && rel !== '..' && !path.isAbsolute(rel));
    return !runtime && !/(^|[\\/])node_modules([\\/]|$)/.test(file);
  }));
  if(settings.tsconfig)dependencies.add(settings.tsconfig);
  return { assets, pages, dependencies };
}

// A module can provide a sibling .preview.jsx/.tsx for representative props and styles.
export async function compileComponentPreview(root, file, fixture) {
  const settings=await previewSettings(root), wrapper=await sharedPreview(root);
  const modulePath = './' + (fixture ?? file);
  const entry = `import React from 'react'; import {createRoot} from 'react-dom/client';
import * as source from ${JSON.stringify(modulePath)};
${wrapper?'import PreviewProvider from '+JSON.stringify('./'+wrapper)+';':'const PreviewProvider=React.Fragment;'}
class Boundary extends React.Component {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?React.createElement('p',{className:'uiloom-preview-empty'},'Provide a component preview with representative props.'):this.props.children}
}
const isComponent=value=>typeof value==='function'||(value&&typeof value==='object'&&['Symbol(react.memo)','Symbol(react.forward_ref)'].includes(String(value.$$typeof)));
const entries=${fixture?'[["Preview",source.default]]':'Object.entries(source).filter(([key,value])=>(key==="default"||/^[A-Z]/.test(key))&&isComponent(value))'};
const container=document.getElementById('root');
createRoot(container).render(entries.length?React.createElement(React.Fragment,null,...entries.map(([name,Component])=>React.createElement('section',{key:name,className:'uiloom-preview-sample'},entries.length>1&&React.createElement('small',null,name),React.createElement(Boundary,null,React.createElement(PreviewProvider,null,React.createElement(Component)))))):React.createElement('p',{className:'uiloom-preview-empty'},'No renderable component export. Add a preview file.'));
`;
  const result=await build({
    stdin:{contents:entry,resolveDir:root,loader:'jsx'},
    absWorkingDir:root,outfile:'component-preview.js',bundle:true,format:'iife',
    platform:'browser',jsx:'automatic',target:'es2022',minify:true,write:false,
    define:{'process.env.NODE_ENV':'"production"'},alias:{react,'react-dom':reactDom},...settings,logLevel:'silent',
    loader:Object.fromEntries(['.svg','.webp','.png','.jpg','.jpeg','.gif','.avif','.woff','.woff2','.ttf','.otf'].map(ext=>[ext,'dataurl']))
  });
  const js=result.outputFiles.find(f=>f.path.endsWith('.js')).text;
  const css=result.outputFiles.find(f=>f.path.endsWith('.css'))?.text??'';
  const base='/'+file.split('/').slice(0,-1).map(encodeURIComponent).join('/')+'/';
  // Report only layout overflow to the thumbnail host. The preview iframe remains
  // opaque-origin sandboxed; the host validates source and caps all dimensions.
  const measureScript=`(()=>{if(window.parent===window)return;
    document.addEventListener('contextmenu',event=>event.preventDefault(),{capture:true});
    const root=document.getElementById('root');let queued=false;
    const report=()=>{queued=false;const doc=document.documentElement,body=document.body;
      parent.postMessage({type:'uiloom:component-preview-size',width:Math.max(innerWidth,doc.scrollWidth,body.scrollWidth),height:Math.max(innerHeight,doc.scrollHeight,body.scrollHeight)},'*');
    };
    const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(report)}};
    new ResizeObserver(schedule).observe(root);
    new MutationObserver(schedule).observe(root,{childList:true,subtree:true});
    window.addEventListener('resize',schedule);
    window.addEventListener('load',schedule);
    document.fonts?.ready.then(schedule).catch(()=>{});
    schedule();
  })();`;

  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><base href="'+base+'"><style>html{color-scheme:light;min-height:100%;background:#181c22 radial-gradient(#68717e55 .7px,transparent .9px) center/16px 16px}body{margin:0;padding:16px;box-sizing:border-box;min-height:100vh;display:grid;align-content:safe center;justify-content:stretch;background:transparent;color:#e8edf5;font:.875rem/1.4 system-ui,sans-serif}#root{min-width:0;display:grid;align-content:safe center;gap:12px}.uiloom-preview-sample{padding:12px 0;min-width:0;display:grid;justify-items:safe center;align-items:center}.uiloom-preview-sample>small{display:block;margin-bottom:8px;color:#afb9c8;font:.75rem/1.4 system-ui,sans-serif}.uiloom-preview-empty{font:.75rem/1.4 system-ui;color:#afb9c8;text-align:center}</style><style>'+css.replace(/<\/style/gi,'<\\/style')+'</style></head><body><div id="root"></div><script>'+js.replace(/<\/script/gi,'<\\/script')+'</script><script>'+measureScript+'</script></body></html>';
}
