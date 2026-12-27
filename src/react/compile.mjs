import { build } from 'esbuild';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const react = path.dirname(require.resolve('react/package.json'));
const reactDom = path.dirname(require.resolve('react-dom/package.json'));
const modules = [...new Set([path.dirname(react), path.dirname(reactDom)])];

export async function compile(root, files, prefix) {
  const entries = { client: path.join(here, 'client.jsx') };
  files.forEach((file, i) => { entries['screen' + i] = path.join(root, file); });
  const result = await build({
    absWorkingDir: root, entryPoints: entries, outdir: 'board-output',
    entryNames: '[name]-[hash]', chunkNames: 'shared-[hash]',
    bundle: true, splitting: true, format: 'esm', platform: 'browser',
    jsx: 'automatic', target: 'es2022', minify: true, write: false, metafile: true,
    define: { 'process.env.NODE_ENV': '"production"' },
    alias: { react, 'react-dom': reactDom },
    nodePaths: modules, logLevel: 'silent',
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
  const dependencies = new Set(Object.keys(result.metafile.inputs).map(file => path.resolve(root,file)).filter(file => {
    const rel = path.relative(here,file);
    const runtime = rel === '' || (!rel.startsWith('..'+path.sep) && rel !== '..' && !path.isAbsolute(rel));
    return !runtime && !/(^|[\\/])node_modules([\\/]|$)/.test(file);
  }));
  return { assets, pages, dependencies };
}

// A module can provide a sibling .preview.jsx/.tsx for representative props and styles.
export async function compileComponentPreview(root, file, fixture) {
  const modulePath = './' + (fixture ?? file);
  const entry = `import React from 'react'; import {createRoot} from 'react-dom/client';
import * as source from ${JSON.stringify(modulePath)};
class Boundary extends React.Component {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?React.createElement('p',{className:'uiloom-preview-empty'},'Provide a component preview with representative props.'):this.props.children}
}
const isComponent=value=>typeof value==='function'||(value&&typeof value==='object'&&['Symbol(react.memo)','Symbol(react.forward_ref)'].includes(String(value.$$typeof)));
const entries=${fixture?'[["Preview",source.default]]':'Object.entries(source).filter(([key,value])=>(key==="default"||/^[A-Z]/.test(key))&&isComponent(value))'};
const container=document.getElementById('root');
createRoot(container).render(entries.length?React.createElement(React.Fragment,null,...entries.map(([name,Component])=>React.createElement('section',{key:name,className:'uiloom-preview-sample'},entries.length>1&&React.createElement('small',null,name),React.createElement(Boundary,null,React.createElement(Component))))):React.createElement('p',{className:'uiloom-preview-empty'},'No renderable component export. Add a preview file.'));
`;
  const result=await build({
    stdin:{contents:entry,resolveDir:root,loader:'jsx'},
    absWorkingDir:root,outfile:'component-preview.js',bundle:true,format:'iife',
    platform:'browser',jsx:'automatic',target:'es2022',minify:true,write:false,
    define:{'process.env.NODE_ENV':'"production"'},alias:{react,'react-dom':reactDom},nodePaths:modules,logLevel:'silent',
    loader:Object.fromEntries(['.svg','.webp','.png','.jpg','.jpeg','.gif','.avif','.woff','.woff2','.ttf','.otf'].map(ext=>[ext,'dataurl']))
  });
  const js=result.outputFiles.find(f=>f.path.endsWith('.js')).text;
  const css=result.outputFiles.find(f=>f.path.endsWith('.css'))?.text??'';
  const base='/'+file.split('/').slice(0,-1).map(encodeURIComponent).join('/')+'/';
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><base href="'+base+'"><style>html{color-scheme:light}body{margin:0;padding:16px;box-sizing:border-box;background:#fff;color:#20242c;font:14px system-ui,sans-serif}.uiloom-preview-sample{padding:10px 0;min-width:0}.uiloom-preview-sample>small{display:block;margin-bottom:8px;color:#69717c;font:11px system-ui,sans-serif}.uiloom-preview-empty{font:12px system-ui;color:#69717c}</style><style>'+css.replace(/<\/style/gi,'<\\/style')+'</style></head><body><div id="root"></div><script>'+js.replace(/<\/script/gi,'<\\/script')+'</script></body></html>';
}
