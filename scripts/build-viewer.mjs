import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const viewer = path.resolve(here, '../src/viewer');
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
  define: { 'process.env.NODE_ENV': '"production"' },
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
