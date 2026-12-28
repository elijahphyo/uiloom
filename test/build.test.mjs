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
 assert.equal(pkg.license,'AGPL-3.0-only');assert.equal(pkg.engines.node,'>=20');
 assert.deepEqual(pkg.files,['src/','scripts/build-viewer.mjs','instructions/','THIRD_PARTY_NOTICES.md','CHANGELOG.md','assets/']);
 assert.match(await read(pkg.bin.uiloom),/^#!\/usr\/bin\/env node/);
 for(const file of ['CHANGELOG.md','src/update-relaunch.mjs','src/relaunch-helper.mjs','src/cli-update.mjs','src/viewer/ReleaseNotes.jsx','src/serve.mjs','src/variant-bridge.mjs','src/init.mjs','src/validate.mjs','src/screen-types.mjs','src/viewer/flowEdits.mjs','src/viewer/FlowControls.jsx','src/viewer/ProjectSync.jsx','src/uiloom-model.mjs','src/project.mjs','src/viewer/index.html','assets/uiloom-icon.svg','src/viewer/app.bundle.js','src/viewer/uiloom.css','src/react/compile.mjs','src/react/client.jsx','instructions/design.md','instructions/handoff.md','instructions/references/manifest.md','instructions/references/hosts.md','instructions/references/react.md','instructions/references/review.md','instructions/references/device-appearance.md'])assert.ok((await read(file)).length>0,file);
 assert.match(await read('instructions/design.md'),/uiloom instructions design/);assert.match(await read('instructions/handoff.md'),/uiloom instructions handoff/);
 assert.match(await read('README.md'),/npm install -g uiloom@next/);
 assert.match(await read('README.md'),/uiloom init "My Project"\r?\nuiloom start/);
 const lock=JSON.parse(await read('package-lock.json')),notices=await read('THIRD_PARTY_NOTICES.md');
 assert.equal(lock.packages[''].license,pkg.license);
 assert.match(await read('LICENSE'),/GNU AFFERO GENERAL PUBLIC LICENSE/);
 assert.match(await read('LICENSE'),/Remote Network Interaction/);
 assert.match(notices,/Copyright \(c\) 2026 Prototype Board contributors/);
 assert.match(await read('README.md'),/AGPL-3.0-only/);
 for(const name of ['react','react-dom','scheduler']){
  const version=lock.packages['node_modules/'+name].version;
  assert.ok(notices.includes(name+'@'+version));
  const license=await read('node_modules/'+name+'/LICENSE');
  assert.ok(notices.replaceAll('\r\n','\n').includes(license.replaceAll('\r\n','\n').trimEnd()));
 }
 for(const removed of ['skills','plugin.json','.agents/plugins/marketplace.json'])await assert.rejects(access(path.join(root,removed)),{code:'ENOENT'});
});
