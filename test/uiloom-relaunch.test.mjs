import test from 'node:test';
import assert from 'node:assert/strict';
import { cp,mkdir,mkdtemp,readFile,writeFile,realpath,rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { createServer,portFor } from '../src/serve.mjs';
import { createRelaunchController,detectGlobalInstall } from '../src/update-relaunch.mjs';
import { replaceAndRelaunch } from '../src/relaunch-helper.mjs';

test('developer server explicitly disables relaunch and rejects missing origin and arbitrary request parameters',async t=>{
  const directory=await mkdtemp(path.join(tmpdir(),'uiloom-relaunch-api-'));
  const server=createServer(directory);server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await rm(directory,{recursive:true,force:true})});
  const origin='http://127.0.0.1:'+server.address().port;
  const post=(payload,header)=>fetch(origin+'/__uiloom/update-relaunch',{method:'POST',headers:{'Content-Type':'application/json',...header},body:JSON.stringify(payload)});
  const info=await (await fetch(origin+'/__uiloom/update-status')).json();assert.equal(info.available,false);assert.match(info.reason,/global npm installation/);
  assert.equal((await post({confirm:true,token:'fake'},{})).status,403);
  assert.equal((await post({confirm:true,token:'fake'},{Origin:'https://other.example'})).status,403);
  assert.equal((await post({confirm:true,token:'fake'},{Origin:origin})).status,409);
  assert.equal(await detectGlobalInstall(),null); // The test executes from the checkout, never from a published installation.
});

test('relaunch uses only a server-issued one-use confirmation and verified release; failure leaves retry possible',async()=>{
  const verified={installed:'0.1.0-dev.1',latest:'0.1.0-dev.2',status:'update-available'};
  let failure,received,closed=false;
  const controller=createRelaunchController({guard:async()=>{},detect:async()=>({globalRoot:'trusted',installed:'trusted/uiloom',npm:'trusted/npm-cli.js',version:verified.installed}),check:async()=>verified,launch:(config,close,fail)=>{received=config;failure=fail;}});
  const result=await controller.authorize(verified);
  assert.match(result.relaunchToken,/^[a-f0-9]{64}$/);
  const context={directory:'project',port:49999,close:()=>{closed=true}};
  await assert.rejects(controller.begin({confirm:true,token:result.relaunchToken,version:'999.9.9'},context),/confirm/);
  await assert.rejects(controller.begin({confirm:true,token:'wrong'},context),/confirm/);
  await assert.rejects(controller.begin({confirm:false,token:result.relaunchToken},context),/confirm/);
  const [accepted,rejected]=await Promise.allSettled([controller.begin({confirm:true,token:result.relaunchToken},context),controller.begin({confirm:true,token:result.relaunchToken},context)]);
  assert.equal(accepted.status,'fulfilled');assert.equal(rejected.status,'rejected');assert.equal(received.target,verified.latest);
  assert.equal(received.directory,context.directory);assert.equal(received.port,context.port);assert.equal(closed,false);
  failure('Staging failed.');
  assert.equal((await controller.status()).phase,'failed');assert.equal(controller.busy,false);
  const next=await controller.authorize(verified);assert.notEqual(next.relaunchToken,result.relaunchToken);
  verified.latest='0.1.0-dev.3';
  await assert.rejects(controller.begin({confirm:true,token:next.relaunchToken},context),/changed/);
  assert.equal(controller.busy,false);
});

async function fixture(initialized=false){
  const temp=await mkdtemp(path.join(tmpdir(),'uiloom-relaunch-fixture-'));
  const globalRoot=await realpath(temp),installed=path.join(globalRoot,'uiloom'),stage=path.join(globalRoot,'stage'),candidate=path.join(stage,'candidate'),directory=initialized?path.join(globalRoot,'project','.uiloom'):path.join(globalRoot,'project');
  await mkdir(installed);await mkdir(candidate,{recursive:true});await mkdir(directory,{recursive:true});
  const metadata={name:'uiloom',type:'module',version:'0.1.0-dev.1',bin:{uiloom:'src/cli.mjs'}};
  for(const [dest,version] of [[installed,'0.1.0-dev.1'],[candidate,'0.1.0-dev.2']]){
    await cp('src',path.join(dest,'src'),{recursive:true});
    await cp('assets',path.join(dest,'assets'),{recursive:true});
    await writeFile(path.join(dest,'package.json'),JSON.stringify({...metadata,version}));
  }
  const file=path.join(directory,'preserved.txt');await writeFile(file,'unchanged project');
  return {globalRoot,installed,stage,candidate,directory,port:portFor(await realpath(directory)),version:metadata.version,target:'0.1.0-dev.2',file};
}
async function cleanup(config){
  const endpoint='http://127.0.0.1:'+config.port+'/__uiloom/server';
  const status=await fetch(endpoint).then(r=>r.json()).catch(()=>null);
  if(status?.workspace)await fetch(endpoint,{method:'POST',headers:{'x-uiloom-restart':status.workspace}}).catch(()=>{});
  // On Windows the owning worker can still be releasing package handles.
  await rm(config.globalRoot,{recursive:true,force:true,maxRetries:8,retryDelay:150});
}

test('isolated replacement launches real worker at same port and reports previous version',async t=>{
  const config=await fixture();
  const temporary=createServer(config.directory);temporary.listen(0,'127.0.0.1');await once(temporary,'listening');config.port=temporary.address().port;await new Promise(resolve=>temporary.close(resolve));
  t.after(()=>cleanup(config));
  assert.deepEqual(await replaceAndRelaunch(config,config.stage,config.candidate),{ok:true});
  const origin='http://127.0.0.1:'+config.port;
  const info=await(await fetch(origin+'/__uiloom/version')).json();
  assert.equal(info.installed,config.target);assert.equal(info.previousVersion,config.version);
  assert.equal((await(await fetch(origin+'/__uiloom/update-status')).json()).phase,'complete');
  assert.equal(await readFile(config.file,'utf8'),'unchanged project');
  assert.equal((await fetch(origin+'/index.html')).status,200);
});

test('successful relaunch refreshes only initialized project guidance after server opens',async t=>{
  const config=await fixture(true);t.after(()=>cleanup(config));
  const agents=path.join(config.directory,'..','AGENTS.md');
  const original='User-owned instructions\r\n';await writeFile(agents,original);
  assert.deepEqual(await replaceAndRelaunch(config,config.stage,config.candidate),{ok:true});
  const result=await(await fetch('http://127.0.0.1:'+config.port+'/__uiloom/update-status')).json();
  assert.equal(result.phase,'complete');assert.equal(result.projectGuidance,'updated');
  const guidance=await readFile(agents,'utf8');assert.ok(guidance.startsWith(original));assert.match(guidance,/managed guidance v5/);
  assert.equal(await readFile(config.file,'utf8'),'unchanged project');
});

test('failed replacement worker restores prior package and relaunches same workspace',async t=>{
  const config=await fixture();t.after(()=>cleanup(config));
  await writeFile(path.join(config.candidate,'src','cli.mjs'),'process.exit(1);');
  assert.deepEqual(await replaceAndRelaunch(config,config.stage,config.candidate),{ok:false,recovered:true});
  const origin='http://127.0.0.1:'+config.port;
  const info=await(await fetch(origin+'/__uiloom/version')).json();
  assert.equal(info.installed,config.version);assert.equal(info.previousVersion,undefined);
  assert.equal((await(await fetch(origin+'/__uiloom/update-status')).json()).phase,'failed');
  assert.equal(await readFile(config.file,'utf8'),'unchanged project');
  assert.equal((await fetch(origin+'/index.html')).status,200);
});

test('HTTP update request authorizes only same-origin confirmed tokens and forwards fixed context',async t=>{
  const directory=await mkdtemp(path.join(tmpdir(),'uiloom-relaunch-http-'));
  let received;
  const verified={...(await import('../src/updates.mjs').then(m=>m.installedVersion())),latest:'999.0.0',status:'update-available'};
  const controller=createRelaunchController({guard:async()=>{},detect:async()=>({globalRoot:'trusted',installed:'trusted/uiloom',npm:'trusted/npm-cli.js',version:verified.installed}),check:async()=>verified,launch:config=>{received=config}});
  const token=(await controller.authorize(verified)).relaunchToken;
  const server=createServer(directory,{relaunch:controller});server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await rm(directory,{recursive:true,force:true})});
  const origin='http://127.0.0.1:'+server.address().port;
  const post=(payload,headers)=>fetch(origin+'/__uiloom/update-relaunch',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(payload)});
  assert.equal((await post({token,confirm:true},{})).status,403);
  assert.equal((await post({token,confirm:true},{Origin:origin,'Sec-Fetch-Site':'cross-site'})).status,403);
  assert.equal((await post({token,confirm:true,package:'evil'},{Origin:origin})).status,400);
  assert.equal(received,undefined);
  const accepted=await post({token,confirm:true},{Origin:origin});assert.equal(accepted.status,202);
  assert.equal((await accepted.json()).phase,'installing');
  assert.equal(received.target,verified.latest);assert.equal(received.port,server.address().port);assert.equal(received.directory,path.resolve(directory));
  assert.equal((await post({token,confirm:true},{Origin:origin})).status,400);
  assert.equal((await fetch(origin+'/__uiloom/server',{method:'POST',headers:{'x-uiloom-restart':(await(await fetch(origin+'/__uiloom/server')).json()).workspace}})).status,409);
});
