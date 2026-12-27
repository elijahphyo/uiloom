import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { compareVersions,versionInfo,installedVersion,createUpdateTracker } from '../src/updates.mjs';
import { createServer } from '../src/serve.mjs';
const run=promisify(execFile);
const registryVersion=version=>new Response(JSON.stringify({name:'uiloom',version}),{headers:{'content-type':'application/json'}});

test('SemVer compares numeric prerequisites and stable releases, selecting the matching installed channel',()=>{
  const chain=['0.1.0-dev.0','0.1.0-dev.1','0.1.0-dev.10','0.1.0-rc.1','0.1.0','0.1.1-alpha','1.0.0'];
  for(let i=1;i<chain.length;i++){
    assert.equal(compareVersions(chain[i],chain[i-1]),1);
    assert.equal(compareVersions(chain[i-1],chain[i]),-1);
  }
  assert.equal(compareVersions('1.2.3+local','1.2.3+build.2'),0);
  assert.equal(compareVersions('1.2.3-alpha.1','1.2.3-alpha.beta'),-1);
  assert.equal(compareVersions('1.2.3-alpha','1.2.3-alpha.1'),-1);
  for(const invalid of ['1.2','v1.2.3','01.2.3','1.2.3-alpha.01','garbage'])assert.throws(()=>compareVersions('1.0.0',invalid));
  assert.deepEqual(versionInfo('0.1.0-alpha.1'),{installed:'0.1.0-alpha.1',channel:'next',command:'npm install -g uiloom@next'});
  assert.equal(versionInfo('1.0.0').channel,'latest');
});

test('explicit update checks request only the fixed npm package/channel and reuse recent results',async()=>{
  let calls=0,time=0;
  const tracker=createUpdateTracker('0.1.0-dev.1',{
    now:()=>time,
    fetchImpl:async(url,options)=>{
      calls++;
      assert.equal(url,'https://registry.npmjs.org/uiloom/next');
      assert.deepEqual(options.headers,{Accept:'application/json'});
      assert.equal(options.redirect,'error');
      assert.ok(options.signal);
      return registryVersion('0.1.0-dev.10');
    }
  });
  assert.equal(calls,0);
  const [a,b]=await Promise.all([tracker.check(),tracker.check()]);
  assert.equal(a.status,'update-available');assert.equal(a.latest,'0.1.0-dev.10');assert.deepEqual(b,a);
  assert.equal(calls,1);assert.deepEqual(await tracker.check(),a);assert.equal(calls,1);
  time=120001;await tracker.check();assert.equal(calls,2);
  const stable=createUpdateTracker('1.0.0',{fetchImpl:async(url)=>{assert.equal(url,'https://registry.npmjs.org/uiloom/latest');return registryVersion('1.0.0')}});
  assert.equal((await stable.check()).status,'up-to-date');
  const ahead=createUpdateTracker('1.1.0-dev.1',{fetchImpl:async()=>registryVersion('1.0.0')});
  assert.equal((await ahead.check()).status,'ahead');
});

test('offline, invalid or oversized registry results are never claimed to be up to date',async()=>{
  const failures=[
    async()=>{throw new Error('offline')},
    async()=>new Response('Not found',{status:404}),
    async()=>new Response(JSON.stringify({name:'other',version:'99.0.0'})),
    async()=>registryVersion('invalid'),
    async()=>new Response('x'.repeat(129*1024)),
    async()=>new Response('{}',{headers:{'content-length':String(129*1024)}})
  ];
  for(const fetchImpl of failures){
    const result=await createUpdateTracker('1.0.0',{fetchImpl}).check();
    assert.equal(result.status,'unavailable');assert.equal(result.latest,undefined);assert.match(result.error,/Could not check npm/);
  }
});

test('installed CLI and local version endpoint do not contact npm until a valid explicit check',async context=>{
  const info=await installedVersion();
  const {stdout}=await run(process.execPath,['src/cli.mjs','--version']);
  assert.equal(stdout.trim(),info.installed);
  const root=await mkdtemp(path.join(tmpdir(),'uiloom-updates-'));
  const server=createServer(root);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  context.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin='http://127.0.0.1:'+server.address().port;
  const originalFetch=globalThis.fetch;let calls=0;
  globalThis.fetch=async(url,options)=>{
    assert.equal(url,'https://registry.npmjs.org/uiloom/'+info.channel);calls++;return registryVersion('999.0.0');
  };
  try{
    const current=await originalFetch(origin+'/__uiloom/version');
    assert.equal(current.status,200);assert.deepEqual(await current.json(),info);assert.equal(calls,0);
    const denied=await originalFetch(origin+'/__uiloom/check-update',{method:'POST',headers:{Origin:'https://foreign.example','Content-Type':'application/json'},body:'{}'});
    assert.equal(denied.status,403);
    const bad=await originalFetch(origin+'/__uiloom/check-update',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({registry:'https://evil.example'})});
    assert.equal(bad.status,400);assert.equal(calls,0);
    const response=await originalFetch(origin+'/__uiloom/check-update',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:'{}'});
    assert.equal(response.status,200);
    const result=await response.json();assert.equal(result.status,'update-available');assert.equal(result.latest,'999.0.0');assert.equal(calls,1);
  }finally{globalThis.fetch=originalFetch}
});
