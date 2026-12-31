import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import http from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdtemp,readFile,writeFile,readdir} from 'node:fs/promises';
import {createServer} from '../src/serve.mjs';
import {validateManifest,readManifest,resolveRender} from '../src/uiloom-model.mjs';
import {graphWarnings} from '../src/validate.mjs';
import {SURFACES,KINDS,STATE_TYPES} from '../src/screen-types.mjs';
import {changeConnection,compatibleFlows,disconnect,removePreview} from '../src/viewer/flowEdits.mjs';

const doc=()=>({
  version:1,name:'Review',platform:'mobile',product:'mixed',
  devices:[{id:'phone',name:'Phone',width:393,height:852}],
  screens:['app','web'].map(surface=>({
    id:surface,name:surface,source:'main.html',surface,renderer:'html',devices:['phone'],
    variants:[{id:'default',kind:'default',name:'Default',status:'implemented'},
      {id:'open',kind:'custom',name:'Menu open',status:'implemented'}],
    actions:[{id:'go',name:'Go'}],
  })),
  nodes:['home','site','menu'].map((id,i)=>({id,screen:i===1?'web':'app',device:'phone',variant:i===2?'open':'default',x:i*500,y:0})),
  edges:[{id:'a',from:'home',action:'go',to:'site',waypoint:{x:0,y:400}},{id:'b',from:'home',action:'go',to:'menu'}],
  flows:[{id:'first',name:'First',start:'home',edges:['a']},{id:'second',name:'Second',start:'home',edges:['b']}],
  annotations:[{id:'note',node:'home',text:'Review',x:0,y:0}]
});

test('v1 taxonomy, named variants and documentation agree',async()=>{
  assert.deepEqual(SURFACES,['app','web']);
  assert.deepEqual(KINDS,['default','loading','empty','error','partial','blocked','success','custom']);
  assert.deepEqual(STATE_TYPES.map(t=>t.name),['Default','Loading','Empty','Error','Partial','Blocked','Success','Custom']);
  const guide=await readFile(new URL('../instructions/references/manifest.md',import.meta.url),'utf8');
  const code=await readFile(new URL('../instructions/references/react.md',import.meta.url),'utf8');
  assert.doesNotMatch(code,/variant\.kind/);
  const m=doc();
  for(const kind of KINDS){
    assert.ok(guide.includes('| `'+kind+'` |'));
    m.screens[0].variants.push({id:'case-'+kind,kind,name:'Case '+kind,status:'implemented'});
  }
  const validated=validateManifest(m);
  assert.equal(resolveRender(validated,'app','case-empty','phone').context.variant,'case-empty');
  m.screens[0].variants[1].kind='offline';
  assert.throws(()=>validateManifest(m),/screens\[app\].*states\[open\].*state kind/);
});

test('selected action keeps its identity, scope, and layout across unrelated edits',()=>{
  const graph=doc();
  const edit={from:'home',action:'go',to:'menu',edgeId:'b'};
  assert.equal(changeConnection(graph,edit,'second','new'),graph);
  const changed=changeConnection(graph,{...edit,to:'site'},'second','new');
  assert.deepEqual(changed.edges[0],graph.edges[0]);
  assert.equal(changed.edges[1].to,'site');
  assert.deepEqual(changed.flows,graph.flows);
  assert.throws(()=>changeConnection(graph,edit,'first','new'),/exact action/);
  assert.throws(()=>changeConnection(graph,{...edit,edgeId:undefined},'first','new'),/exact action/);
  assert.throws(()=>changeConnection(graph,{...edit,edgeId:undefined},'deleted','new'),/existing journey/);
  const rewired=changeConnection(graph,{...edit,edgeId:'a'},'first','new');
  assert.equal(rewired.edges[0].waypoint,undefined);
  assert.equal(rewired.edges[1],graph.edges[1]);
  assert.throws(()=>changeConnection(graph,{...edit,edgeId:undefined},undefined,'new'),/exact action/);
  assert.deepEqual(compatibleFlows(graph,graph.nodes[1]).map(f=>f.id),['first']);
});

test('an edge shared between flows changes only for the requested scope',()=>{
  const graph=doc();
  graph.flows[1].edges=['a'];
  graph.edges.pop();
  const edit={from:'home',action:'go',to:'menu',edgeId:'a'};
  assert.throws(()=>disconnect(graph,'a'),/which flow/);
  const split=disconnect(graph,'a','second');
  assert.deepEqual(split.flows.map(f=>f.edges),[['a'],[]]);
  assert.deepEqual(split.edges,graph.edges);
  assert.deepEqual(disconnect(graph,'a','*').edges,[]);
  const changed=changeConnection(graph,edit,'second','new');
  assert.deepEqual(changed.flows.map(f=>f.edges),[['a'],['new']]);
  assert.equal(changed.edges[0].to,'site');
  assert.equal(changed.edges[1].to,'menu');
  assert.deepEqual(graphWarnings(validateManifest(changed)),[]);
  const all=changeConnection(graph,{...edit,scope:'*'},'second','unused');
  assert.deepEqual(all.flows,graph.flows);
  assert.equal(all.edges[0].to,'menu');
  assert.equal(all.edges.length,1);
});

test('each affected flow requires an explicit replacement or removal',()=>{
  const graph=doc();
  assert.throws(()=>removePreview(graph,'home',new Map()),/new start/);
  const changed=removePreview(graph,'home',new Map([['first','site'],['second','']]));
  assert.deepEqual(changed.flows,[{id:'first',name:'First',start:'site',edges:[]}]);
  assert.deepEqual(changed.edges,[]);
  assert.deepEqual(changed.annotations,[]);
  assert.equal(graph.flows.length,2);
  assert.deepEqual(graph,doc());
  validateManifest(changed);
});

async function setup(t) {
  const root=await mkdtemp(path.join(tmpdir(),'uiloom-edits-'));
  const server=createServer(root);
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port, url=base+'/__uiloom/project';
  const put=(data,headers={})=>fetch(url,{method:'PUT',headers:{origin:base,'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
  return {root,base,url,put};
}

test('concurrent tabs, stale direct edits, and initial creation cannot overwrite newer versions',async t=>{
  const {root,url,put}=await setup(t);
  const first=await put(doc(),{'If-None-Match':'*'});
  const tag=first.headers.get('etag');
  assert.ok(tag);
  assert.equal((await fetch(url)).headers.get('etag'),tag);
  assert.equal((await put(doc(),{'If-None-Match':'*'})).status,412);
  assert.equal((await put(doc())).status,428);
  const results=await Promise.all(['Tab A','Tab B'].map(name=>put({...doc(),name},{'If-Match':tag})));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,412]);
  const updated=results.find(r=>r.ok).headers.get('etag');
  assert.notEqual(updated,tag);
  const file=path.join(root,'uiloom.json'), bytes=JSON.stringify({...doc(),name:'Agent edit'});
  await writeFile(file,bytes);
  assert.equal((await put(doc(),{'If-Match':updated})).status,412);
  assert.equal(await readFile(file,'utf8'),bytes);
  assert.equal((await put(doc(),{'If-Match':(await fetch(url)).headers.get('etag')})).status,200);
});

test('split UTF-8 characters survive JSON saves and HTML gets navigation before author code',async t=>{
  const {root,base,url}=await setup(t);
  const data=Buffer.from(JSON.stringify({...doc(),name:'Révision 一'})), split=data.indexOf('é')+1;
  const request=http.request(url,{method:'PUT',headers:{'Content-Type':'application/json','If-None-Match':'*'}});
  const done=once(request,'response');
  request.write(data.subarray(0,split));
  await new Promise(resolve=>setTimeout(resolve,30));
  request.end(data.subarray(split));
  const [response]=await done;response.resume();
  assert.equal(response.statusCode,200);
  assert.equal((await readManifest(root)).name,'Révision 一');
  await writeFile(path.join(root,'main.html'),'<head><script>window.uiloomNavigate("go")</script></head>');
  const html=await (await fetch(base+'/__uiloom/render?screen=app&variant=default&device=phone')).text();
  assert.ok(html.indexOf('window.uiloomNavigate=')>=0);
  assert.ok(html.indexOf('window.uiloomNavigate=')<html.indexOf('window.uiloomNavigate("go")'));
});

test('validate is read-only, reports board-local warnings, and fails on missing source',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'uiloom-check-'));
  const cli=fileURLToPath(new URL('../src/cli.mjs',import.meta.url));
  const run=(...args)=>promisify(execFile)(process.execPath,[cli,'validate',...args],{cwd:root});
  await assert.rejects(run(),/No uiloom.json/);
  assert.deepEqual(await readdir(root),[]);
  const m=doc();
  m.screens[1].variants[0].status='unhandled';
  m.nodes.push({...m.nodes[0],id:'duplicate'});
  m.flows=[{...m.flows[0],start:'menu'}];
  m.boards=[{id:'review',name:'Review',nodes:m.nodes,edges:m.edges,flows:m.flows,annotations:m.annotations}];
  m.nodes=[];m.edges=[];m.flows=[];m.annotations=[];
  await writeFile(path.join(root,'uiloom.json'),JSON.stringify(m));
  await assert.rejects(run('--project','.'),/missing or invalid source/);
  await writeFile(path.join(root,'main.html'),'<main>Hello</main>');
  const {stdout,stderr}=await run('--project','.');
  for(const text of ['both place','unreachable','unhandled','ambiguous'])assert.ok(stderr.includes(text),stderr);
  assert.match(stderr,/review \/ flow first/);
  assert.match(stdout,/Playback not tested/);
  assert.deepEqual((await readdir(root)).sort(),['main.html','uiloom.json']);
});
