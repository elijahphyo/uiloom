import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const read=file=>readFile(path.join(root,file),'utf8');
test('npm package ships one workspace, two instruction guides and required licenses',async()=>{
 const pkg=JSON.parse(await read('package.json'));assert.equal(pkg.name,'uiloom');assert.equal(pkg.bin.uiloom,'src/cli.mjs');
 assert.deepEqual(pkg.publishConfig,{registry:'https://registry.npmjs.org/',access:'public',tag:'next'});
 assert.equal(pkg.license,'MIT');assert.equal(pkg.engines.node,'>=20');
 assert.deepEqual(pkg.files,['src/','instructions/','THIRD_PARTY_NOTICES.md','assets/']);
 assert.match(await read(pkg.bin.uiloom),/^#!\/usr\/bin\/env node/);
 for(const file of ['src/serve.mjs','src/init.mjs','src/uiloom-model.mjs','src/project.mjs','src/viewer/index.html','assets/uiloom-icon.svg','src/viewer/app.bundle.js','src/viewer/uiloom.css','src/react/compile.mjs','src/react/client.jsx','instructions/design.md','instructions/handoff.md','instructions/references/manifest.md','instructions/references/hosts.md','instructions/references/react.md','instructions/references/review.md','instructions/references/device-appearance.md'])assert.ok((await read(file)).length>0,file);
 assert.match(await read('instructions/design.md'),/uiloom instructions design/);assert.match(await read('instructions/handoff.md'),/uiloom instructions handoff/);
 assert.match(await read('README.md'),/npm install -g uiloom@next/);
 assert.match(await read('README.md'),/uiloom init\nuiloom start/);
 const lock=JSON.parse(await read('package-lock.json')),notices=await read('THIRD_PARTY_NOTICES.md');
 for(const name of ['react','react-dom','scheduler']){
  const version=lock.packages['node_modules/'+name].version;
  assert.ok(notices.includes(name+'@'+version));
  const license=await read('node_modules/'+name+'/LICENSE');
  assert.ok(notices.replaceAll('\r\n','\n').includes(license.replaceAll('\r\n','\n').trimEnd()));
 }
 for(const removed of ['skills','plugin.json','.agents/plugins/marketplace.json'])await assert.rejects(access(path.join(root,removed)),{code:'ENOENT'});
});
