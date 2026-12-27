import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from '../src/serve.mjs';
import { once } from 'node:events';

test('current workspace serves its own viewer, opens setup, and renders real registered screens', async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'uiloom-viewer-'));
  const server=createServer(root);server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const page=await(await fetch(base+'/')).text();
  assert.match(page,/uiloom\.css/);assert.match(page,/app\.bundle\.js/);
  for (const file of ['uiloom.css','app.bundle.js','uiloom-icon.svg'])assert.equal((await fetch(base+'/'+file)).status,200);
  assert.equal((await fetch(base+'/__uiloom/project')).status,404);
  await writeFile(path.join(root,'home.html'),'<h1>UILoom design</h1>');
  const doc={version:1,name:'Review',platform:'website',devices:[{id:'desktop',name:'Desktop',width:1440,height:900}],screens:[{id:'home',name:'Home',source:'home.html',renderer:'html',devices:['desktop'],variants:[{id:'default',name:'Default',kind:'default',status:'implemented'}],actions:[]}],nodes:[],edges:[],flows:[]};
  assert.equal((await fetch(base+'/__uiloom/project',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(doc)})).status,200);
  assert.match(await(await fetch(base+'/__uiloom/render?screen=home&variant=default&device=desktop')).text(),/UILoom design/);
  assert.equal((await fetch(base+'/__uiloom/render?screen=home&variant=default&device=phone')).status,404);
});
