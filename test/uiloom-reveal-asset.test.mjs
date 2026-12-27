import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdir,mkdtemp,writeFile,symlink,realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { revealAsset } from '../src/reveal-asset.mjs';
import { createServer } from '../src/serve.mjs';

async function fixture(){
  const root=await mkdtemp(path.join(tmpdir(),'uiloom-reveal-'));
  const outside=await mkdtemp(path.join(tmpdir(),'uiloom-reveal-outside-'));
  await mkdir(path.join(root,'assets','folder'),{recursive:true});
  await mkdir(path.join(root,'src','assets'),{recursive:true});
  await writeFile(path.join(root,'assets','folder','sample & photo.png'),'asset');
  await writeFile(path.join(root,'assets','danger.exe'),'not an asset');
  await writeFile(path.join(root,'src','assets','other.png'),'other');
  await writeFile(path.join(outside,'private.png'),'private');
  await symlink(outside,path.join(root,'assets','linked'),'junction');
  return {root,relative:'assets/folder/sample & photo.png'};
}
test('Reveal uses exact platform executables and separate arguments for confined assets',async()=>{
  const {root,relative}=await fixture();
  const absolute=await realpath(path.join(root,relative));
  let calls=[];
  const spawnImpl=(executable,args,options)=>{
    calls.push({executable,args,options});const child=new EventEmitter();child.unref=()=>{};queueMicrotask(()=>child.emit('spawn'));return child;
  };
  const expectedOptions={shell:false,detached:true,stdio:'ignore',windowsHide:false};
  assert.deepEqual(await revealAsset(root,relative,{platform:'win32',environment:{SystemRoot:'C:\\Windows'},spawnImpl}),{requested:true,mode:'file'});
  assert.deepEqual(calls.pop(),{executable:'C:\\Windows\\explorer.exe',args:['/select,',absolute],options:expectedOptions});
  assert.deepEqual(await revealAsset(root,relative,{platform:'darwin',environment:{},spawnImpl}),{requested:true,mode:'file'});
  assert.deepEqual(calls.pop(),{executable:'/usr/bin/open',args:['-R',absolute],options:expectedOptions});
  assert.deepEqual(await revealAsset(root,relative,{platform:'linux',environment:{DISPLAY:':0'},spawnImpl}),{requested:true,mode:'folder'});
  assert.deepEqual(calls.pop(),{executable:'/usr/bin/xdg-open',args:[path.dirname(absolute)],options:expectedOptions});
  for(const bad of ['assets/linked/private.png','assets/../src/assets/other.png','src/assets/other.png','assets/danger.exe','assets/missing.png',absolute,'assets','https://evil.example/a.png']){
    await assert.rejects(revealAsset(root,bad,{platform:'win32',spawnImpl}),/project assets|regular project-local/);
  }
  await assert.rejects(revealAsset(root,relative,{platform:'linux',environment:{},spawnImpl}),/No supported graphical file manager/);
  assert.equal(calls.length,0);
  const failing=()=>{const child=new EventEmitter();queueMicrotask(()=>child.emit('error',new Error('not installed')));return child};
  await assert.rejects(revealAsset(root,relative,{platform:'darwin',spawnImpl:failing}),/Could not launch the file manager/);
});
test('Reveal API rejects cross-origin, missing origin, arbitrary payloads and linked files',async t=>{
  const {root,relative}=await fixture();
  const server=createServer(root);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin='http://127.0.0.1:'+server.address().port,url=origin+'/__uiloom/reveal-asset';
  const post=(payload,headers={})=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(payload)});
  assert.equal((await fetch(url)).status,405);
  assert.equal((await post({path:relative})).status,403);
  assert.equal((await post({path:relative},{Origin:'https://foreign.example'})).status,403);
  assert.equal((await post({path:relative},{Origin:origin,'Sec-Fetch-Site':'cross-site'})).status,403);
  assert.equal((await post({path:relative,command:'bad'},{Origin:origin})).status,400);
  assert.equal((await post({path:'assets/linked/private.png'},{Origin:origin})).status,400);
  assert.equal((await post({path:'assets/danger.exe'},{Origin:origin})).status,400);
  // Valid reveal is unit-tested with mock spawn; no system file manager is opened here.
});
