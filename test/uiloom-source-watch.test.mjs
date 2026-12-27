import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdir,mkdtemp,rename,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {createServer} from '../src/serve.mjs';
import {readManifest} from '../src/uiloom-model.mjs';

const installed=existsSync(new URL('../node_modules/esbuild',import.meta.url));
const source=(id,renderer)=>({id,name:id,source:id+(renderer==='react'?'.jsx':'.html'),renderer,devices:['phone'],variants:[{id:'default',name:'Default',kind:'default',status:'implemented'}],actions:[]});
const manifest={version:1,name:'Watch fixture',platform:'mobile',devices:[{id:'phone',name:'Phone',width:393,height:852}],screens:[source('a','react'),source('b','react'),source('html','html')],nodes:[{id:'a-node',screen:'a',variant:'default',device:'phone',x:240,y:160}],edges:[],flows:[]};

test('graph source revisions track local and imported external dependencies, recover from errors and preserve layout', {skip:!installed}, async t=>{
  const parent=await mkdtemp(path.join(tmpdir(),'uiloom-watch-')),root=path.join(parent,'project'),shared=path.join(parent,'shared');
  await mkdir(root);await mkdir(shared);
  const manifestPath=path.join(root,'uiloom.json'),sharedPath=path.join(shared,'component.jsx');
  await writeFile(manifestPath,JSON.stringify(manifest));
  await writeFile(sharedPath,'export default function Shared(){return <p>Shared original</p>}');
  await writeFile(path.join(root,'a.jsx'),'import Shared from "../shared/component.jsx";export default function A(){return <Shared/>}');
  await writeFile(path.join(root,'b.jsx'),'export default function B(){return <p>Independent</p>}');
  await writeFile(path.join(root,'html.html'),'<html><head><link rel="stylesheet" href="style.css"></head><body>HTML</body></html>');
  await writeFile(path.join(root,'style.css'),'body{color:red}');
  const server=createServer(root);server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const updates=async since=>(await fetch(origin+'/__uiloom/updates?since='+since)).json();
  const wait=async(since,predicate)=>{for(let i=0;i<120;i++){const u=await updates(since);if(u.revision>since&&predicate(u))return u;await delay(50);}assert.fail('Expected source revision');};
  const render=async screen=>(await fetch(origin+`/__uiloom/render?screen=${screen}&variant=default&device=phone`)).text();
  const initialA=await render('a'),initialB=await render('b'),layoutBefore=await readFile(manifestPath,'utf8');
  assert.match(initialA,/board-entry/);assert.match(initialB,/board-entry/);
  let revision=(await updates(0)).revision;
  await writeFile(path.join(root,'b.jsx'),'export default function B(){return <p>Independent updated</p>}');
  const direct=await wait(revision,u=>u.sources.includes('b.jsx'));assert.ok(!direct.sources.includes('a.jsx'));assert.ok(!direct.sources.includes('html.html'));assert.equal(await render('a'),initialA);assert.notEqual(await render('b'),initialB);revision=direct.revision;
  // Atomic replacement is common in editors; watch the imported file's containing directory, not the inode.
  const replacement=path.join(shared,'component.next.jsx');await writeFile(replacement,'export default function Shared(){return <p>Shared edited</p>}');await rename(replacement,sharedPath);
  const external=await wait(revision,u=>u.sources.includes('a.jsx'));assert.ok(!external.sources.includes('b.jsx'));assert.ok(!external.sources.includes('html.html'));revision=external.revision;
  const good=await render('a');assert.notEqual(good,initialA);
  await writeFile(sharedPath,'export const broken = ;');const failed=await wait(revision,u=>Boolean(u.error));assert.deepEqual(failed.sources,[]);assert.equal(await render('a'),good);revision=failed.revision;
  await writeFile(sharedPath,'export default function Shared(){return <p>Shared recovered</p>}');const recovered=await wait(revision,u=>!u.error&&u.sources.includes('a.jsx'));assert.notEqual(await render('a'),good);revision=recovered.revision;
  await writeFile(path.join(root,'style.css'),'body{color:blue}');const htmlAsset=await wait(revision,u=>u.sources.includes('html.html'));assert.ok(!htmlAsset.sources.includes('a.jsx'));assert.ok(!htmlAsset.sources.includes('b.jsx'));revision=htmlAsset.revision;
  assert.equal(await readFile(manifestPath,'utf8'),layoutBefore);
  const positioned=structuredClone(manifest);positioned.nodes[0].x=444;assert.equal((await fetch(origin+'/__uiloom/project',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(positioned)})).status,200);
  const metadata=await wait(revision,u=>u.files.includes('uiloom.json'));assert.deepEqual(metadata.sources,[]);assert.equal((await readManifest(root)).nodes[0].x,444);revision=metadata.revision;
  positioned.screens[0].variants[0].fixture={label:'Updated data'};await writeFile(manifestPath,JSON.stringify(positioned));const context=await wait(revision,u=>u.sources.includes('a.jsx'));assert.ok(!context.sources.includes('b.jsx'));assert.ok(!context.sources.includes('html.html'));revision=context.revision;
  const reload=await (await fetch(origin+'/__uiloom/reload',{method:'POST'})).json();assert.ok(reload.revision>revision);assert.deepEqual(new Set(reload.sources),new Set(['a.jsx','b.jsx','html.html']));assert.equal(reload.error,null);
});
