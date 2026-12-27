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
