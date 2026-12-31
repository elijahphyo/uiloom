import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtemp,mkdir,readFile,writeFile,realpath,rm,rmdir,access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { initWorkspace } from '../src/init.mjs';
import { runCliUpdate,updateGlobal } from '../src/cli-update.mjs';

const run=promisify(execFile);
const cli=fileURLToPath(new URL('../src/cli.mjs',import.meta.url));
const verified={installed:'0.2.0-alpha.2',latest:'0.2.0-alpha.3',status:'update-available'};
const log=()=>{};
async function temporary(t){
  const dir=await mkdtemp(path.join(tmpdir(),'uiloom-cli-update-'));
  t.after(()=>rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100}));
  return realpath(dir);
}
async function project(t){
  const dir=await temporary(t);await mkdir(path.join(dir,'.uiloom'));
  const original='before\r\n<!-- UILOOM MANAGED BEGIN -->\r\nUILoom managed guidance v1.\r\nold\r\n<!-- UILOOM MANAGED END -->\r\nafter\n';
  await writeFile(path.join(dir,'AGENTS.md'),original);
  const file=path.join(dir,'.uiloom','uiloom.json'),data='{"name":"untouched design fixture"}\n';
  await writeFile(file,data);
  return {dir,file,data,original};
}

test('initialization adds scoped flow guidance once and leaves project instructions intact',async t=>{
  const dir=await temporary(t),file=path.join(dir,'AGENTS.md');
  const original='Keep these workspace instructions.\n';
  await writeFile(file,original);
  await initWorkspace(dir);
  const first=await readFile(file,'utf8');
  assert.ok(first.startsWith(original));
  assert.match(first,/journey ID and exact source state/);
  assert.match(first,/Restart run returns to the local entry/);
  await initWorkspace(dir);
  assert.equal(await readFile(file,'utf8'),first);
});

test('actual project-only CLI refreshes guidance and preserves project bytes; missing project is not initialized',async t=>{
  const {dir,file,data}=await project(t);
  const {stdout}=await run(process.execPath,[cli,'--refresh-guidance'],{cwd:dir});
  assert.match(stdout,/Refreshed managed AGENTS/);
  const instructions=await readFile(path.join(dir,'AGENTS.md'),'utf8');
  assert.match(instructions,/before\r\n<!-- UILOOM MANAGED BEGIN -->/);
  assert.match(instructions,/<!-- UILOOM MANAGED END -->\r\nafter\n$/);
  assert.match(instructions,/uiloom update/);
  assert.match(instructions,/Flows Play/);
  assert.match(instructions,/Explore board includes unassigned connections/);
  assert.equal(await readFile(file,'utf8'),data);
  const next=await run(process.execPath,[cli,'--refresh-guidance'],{cwd:dir});
  assert.match(next.stdout,/already up to date/);
  assert.equal(await readFile(path.join(dir,'AGENTS.md'),'utf8'),instructions);
  const fresh=await temporary(t);
  await assert.rejects(run(process.execPath,[cli,'--refresh-guidance'],{cwd:fresh}),/No initialized UILoom project/);
  await assert.rejects(access(path.join(fresh,'.uiloom')),{code:'ENOENT'});
  await assert.rejects(access(path.join(fresh,'AGENTS.md')),{code:'ENOENT'});
});

test('one update engine installs then refreshes using the new launcher; current/offline refresh without installation',async t=>{
 const {file,data}=await project(t);
 let checks=0,installs=0,refreshes=0;
 const opts={log,beforeInstall:async()=>{},check:async()=>{checks++;return verified},install:async()=>{installs++;return {installed:verified.latest,cli:'new-cli'}},refresh:async()=>{refreshes++},refreshWithNew:async entry=>{assert.equal(entry,'new-cli');refreshes++;return 'done'}};
 await runCliUpdate(opts);
 assert.equal(checks,1);assert.equal(installs,1);assert.equal(refreshes,1);
 await runCliUpdate({...opts,info:{installed:verified.latest,status:'up-to-date'}});
 await runCliUpdate({...opts,info:{installed:verified.latest,status:'unavailable',error:'offline'}});
 assert.equal(installs,1);assert.equal(refreshes,3);assert.equal(await readFile(file,'utf8'),data);
});

async function installFixture(t){
  const globalRoot=await temporary(t),installed=path.join(globalRoot,'uiloom');
  await mkdir(installed);
  await writeFile(path.join(installed,'package.json'),JSON.stringify({name:'uiloom',version:verified.installed}));
  const detect=async()=>({globalRoot,installed,version:verified.installed,npm:'fixture'});
  const stagePackage=async(config,stage)=>{
    const dir=path.join(stage,'node_modules','uiloom');await mkdir(dir,{recursive:true});
    await writeFile(path.join(dir,'package.json'),JSON.stringify({name:'uiloom',version:config.target}));return dir;
  };
  const version=async()=>JSON.parse(await readFile(path.join(installed,'package.json'),'utf8')).version;
  return {globalRoot,installed,detect,stagePackage,version};
}
test('terminal replacement verifies target and restores the old install on failed verification',async t=>{
  const f=await installFixture(t);
  await assert.rejects(updateGlobal(verified,{detect:async()=>null}),/global npm installation/);
  await assert.rejects(updateGlobal(verified,{...f,stagePackage:async()=>{throw new Error('stage failure')}}),/stage failure/);
  assert.equal(await f.version(),verified.installed);
  await assert.rejects(updateGlobal(verified,{...f,verify:async(config,v)=>{assert.equal(await f.version(),v);if(v===verified.latest)throw Error('broken candidate')}}),/previous CLI was restored/);
  assert.equal(await f.version(),verified.installed);
  const lock=path.join(f.globalRoot,'.uiloom-update-lock');await mkdir(lock);
  await assert.rejects(updateGlobal(verified,{...f,verify:async()=>{}}),/Another UILoom update/);
  await rmdir(lock);
  const result=await updateGlobal(verified,{...f,verify:async(config,v)=>assert.equal(await f.version(),v)});
  assert.equal(result.installed,verified.latest);assert.equal(await f.version(),verified.latest);
  await assert.rejects(access(lock),{code:'ENOENT'});
});
