import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import { promisify } from 'node:util';
import { cp, mkdir, mkdtemp, readFile, writeFile, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, portFor } from '../src/serve.mjs';

const example = fileURLToPath(new URL('../examples/fieldnotes', import.meta.url));
const script = fileURLToPath(new URL('../src/serve.mjs', import.meta.url));
const run = promisify(execFile);

test('an existing workspace server can be reused when reopening the panel', async (context) => {
  const parent = await mkdtemp(path.join(tmpdir(), 'uiloom-reopen-'));
  const workspace = path.join(parent, '.uiloom');
  const server = createServer(workspace);
  const port = portFor(workspace);
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  context.after(() => new Promise((resolve) => server.close(resolve)));
  const { stdout } = await run(process.execPath, [script], { cwd: parent });
  assert.equal(stdout.trim(), `http://127.0.0.1:${port}/index.html`);
  assert.equal((await fetch(stdout.trim())).headers.get('cache-control'), 'no-store');
  await assert.rejects(run(process.execPath, [script, example], { cwd: parent }), /Usage: node serve.mjs/);
});

test('reopening replaces an older runtime at the same URL and preserves board files', async (context) => {
  const parent = await mkdtemp(path.join(tmpdir(), 'uiloom-upgrade-'));
  const workspace = path.join(parent, '.uiloom');
  const installed = path.join(parent, 'updated-package', 'src');
  const source = '<p id="demo">Original</p>';
  const saved = JSON.stringify({version:1,name:'Saved project',platform:'website',devices:[{id:'desktop',name:'Desktop',width:1440,height:900}],screens:[],nodes:[],edges:[],flows:[]});
  await mkdir(workspace);
  await writeFile(path.join(workspace, 'demo.html'), source);
  await writeFile(path.join(workspace, 'uiloom.json'), saved);
  await writeFile(path.join(workspace, 'index.html'), 'Old viewer');
  await cp(path.dirname(script), installed, { recursive: true, filter: file => path.basename(file) !== 'node_modules' });
  await cp(path.resolve(path.dirname(script),'..','assets'),path.resolve(installed,'..','assets'),{recursive:true});
  const style = path.join(installed, 'viewer', 'uiloom.css');
  await writeFile(style, (await readFile(style, 'utf8')) + '\n/* New runtime */\n');

  const server = createServer(workspace);
  const port = portFor(workspace);
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  context.after(() => server.close());
  const url = `http://127.0.0.1:${port}`;
  const serverUrl = url + '/__uiloom/server';
  const old = await (await fetch(serverUrl)).json();
  const rejected = await fetch(serverUrl, {
    method: 'POST',
    headers: { Origin: url, 'x-uiloom-restart': old.workspace },
  });
  assert.equal(rejected.status, 403);

  const child = spawn(process.execPath, [path.join(installed, 'serve.mjs')], { cwd: parent });
  context.after(() => child.kill());
  const [ready] = await Promise.race([
    once(child.stdout, 'data', { signal: AbortSignal.timeout(8000) }),
    once(child, 'exit').then((code) => { throw new Error(`Upgrade server exited: ${code}`); }),
  ]);
  assert.equal(String(ready).trim(), url + '/index.html');
  assert.notEqual((await (await fetch(serverUrl)).json()).runtime, old.runtime);
  assert.match(await (await fetch(url + '/')).text(), /UILoom/);
  assert.match(await (await fetch(url + '/uiloom.css')).text(), /New runtime/);
  assert.equal(await readFile(path.join(workspace, 'demo.html'), 'utf8'), source);
  assert.equal(await readFile(path.join(workspace, 'uiloom.json'), 'utf8'), saved);
});

test('reopening does not reuse or stop an unidentified server on the board port', async (context) => {
  const parent = await mkdtemp(path.join(tmpdir(), 'uiloom-unrelated-'));
  const server = http.createServer((_, response) => response.writeHead(404).end());
  const port = portFor(path.join(parent, '.uiloom'));
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  context.after(() => server.close());
  await assert.rejects(run(process.execPath, [script], { cwd: parent }), /older or unrelated server/);
  assert.equal(server.listening, true);
});

test('all HTTP paths require a loopback Host and static files cannot escape the workspace',async t=>{
 const parent=await mkdtemp(path.join(tmpdir(),'uiloom-static-boundary-')),root=path.join(parent,'design'),outside=path.join(parent,'outside');
 await mkdir(root);await mkdir(outside);await mkdir(path.join(root,'assets'));
 await writeFile(path.join(root,'assets','style.css'),'body{color:green}');
 await writeFile(path.join(root,'.env'),'synthetic only');
 await writeFile(path.join(root,'uiloom.before-boards.json'),'{}');
 await writeFile(path.join(outside,'probe.css'),'outside workspace');
 await symlink(outside,path.join(root,'linked'),'junction');
 const server=createServer(root);server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
 const origin='http://127.0.0.1:'+server.address().port;
 assert.equal((await fetch(origin+'/assets/style.css')).status,200);
 for(const file of ['/.env','/uiloom.before-boards.json','/linked/probe.css'])assert.ok([403,404].includes((await fetch(origin+file)).status),file);
 const status=await new Promise((resolve,reject)=>{const request=http.get(origin+'/assets/style.css',{headers:{Host:'unrelated.example'}},response=>{response.resume();resolve(response.statusCode)});request.on('error',reject)});
 assert.equal(status,403);
});
