import { existsSync } from 'node:fs';
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const viewer = path.resolve(here, '../src/viewer');
// Fieldnotes is also distributed and tested as a standalone copy, without src/.
const demo = path.resolve(here,'../examples/fieldnotes/shared');
const readCSS = async file => (await readFile(file,'utf8')).replace(/\r\n?/g,'\n');
async function syncCSS(target,css){
  if (process.argv.includes('--check')) {
    if (!existsSync(target) || await readCSS(target)!==css) throw Error('Stale '+target+'. Run npm run build:viewer.');
  } else await writeFile(target,css);
}
if (!process.argv.includes('--viewer-only') && existsSync(demo)) {
  const tokens=await readCSS(path.join(viewer,'design-tokens.css'));
  await syncCSS(path.join(demo,'design-tokens.css'),tokens);
  // The theme example can be copied entirely on its own.
  const foundations=await readCSS(path.join(demo,'foundations.css'));
  await syncCSS(path.resolve(demo,'../themes/foundations.css'),foundations.replace('@import "./design-tokens.css";',tokens));
}
// Keep the worker inside the distributed viewer so it cannot get out of sync.
const layout = await build({
  entryPoints: [path.join(viewer, 'layout.worker.mjs')],
  bundle: true, minify: true, platform: 'browser', format: 'iife',
  target: 'es2022', write: false,
});
const result = await build({
  entryPoints: [path.join(viewer, 'main.jsx')],
  bundle: true,
  minify: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  jsx: 'automatic',
  // CSS imported as text must produce identical bytes on Windows and Linux.
  plugins: [{
    name: 'normalize-css-line-endings',
    setup(build) {
      build.onLoad({filter: /\.css$/}, async ({path}) => ({
        contents: (await readFile(path,'utf8')).replace(/\r\n?/g,'\n'),
        loader: 'text',
      }));
    },
  }],
  define: {
    'process.env.NODE_ENV': '"production"',
    __UILOOM_LAYOUT_WORKER__: JSON.stringify(layout.outputFiles[0].text),
  },
  legalComments: 'inline',
  write: false,
});
const destination = path.join(viewer, 'app.bundle.js');
const next = result.outputFiles[0].contents;
if (process.argv.includes('--check')) {
  const current = await readFile(destination);
  if (!Buffer.from(next).equals(current)) throw new Error('Viewer bundle is stale; run npm run build:viewer.');
} else {
  await writeFile(destination, next);
}
console.log('Packaged React viewer: ' + next.length + ' bytes');
