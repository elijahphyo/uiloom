import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, writeFile, symlink, readFile, readdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run=promisify(execFile);
const source=fileURLToPath(new URL('../src',import.meta.url));
const instructions=fileURLToPath(new URL('../instructions',import.meta.url));
const cli=path.join(source,'cli.mjs');
const packageVersion=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
const serverPath='/__uiloom/server';
process.env.UILOOM_HOME=await mkdtemp(path.join(tmpdir(),'uiloom-test-registry-'));
const runCli=async(script,cwd,...args)=>(await run(process.execPath,[script,'start',...args],{cwd,timeout:20000})).stdout.trim();

test('standalone launcher starts fresh design workspaces and reuses canonical roots across package locations',async context=>{
  const temp=await mkdtemp(path.join(tmpdir(),'uiloom-launcher-'));
  const a=path.join(temp,'project A'),b=path.join(temp,'project B'),localPackage=path.join(b,'installed-uiloom','src');
  await mkdir(a,{recursive:true});await mkdir(b,{recursive:true});
  await cp(source,localPackage,{recursive:true,filter:file=>path.basename(file)!=='node_modules'});
  await cp(path.resolve(source,'..','assets'),path.resolve(localPackage,'..','assets'),{recursive:true});
  const urls=new Set();
  context.after(async()=>{
    for(const url of urls){
      const endpoint=new URL(serverPath,url);
      const status=await fetch(endpoint).then(r=>r.json()).catch(()=>null);
      if(status?.workspace)await fetch(endpoint,{method:'POST',headers:{'x-uiloom-restart':status.workspace}}).catch(()=>{});
    }
  });
  await cp(path.resolve(source,'..','package.json'),path.resolve(localPackage,'..','package.json'));
  await run(process.execPath,[cli,'init','Project A'],{cwd:a});
  await run(process.execPath,[cli,'init','Project B'],{cwd:b});
  const first=await runCli(cli,a);urls.add(first);
  const second=await runCli(path.join(localPackage,'cli.mjs'),b);urls.add(second);
  assert.notEqual(first,second);
  for(const project of [a,b])assert.match(await readFile(path.join(project,'AGENTS.md'),'utf8'),/uiloom instructions design/);
  assert.equal((await fetch(first)).status,200);
  assert.equal((await fetch(second)).status,200);
  await writeFile(path.join(a,'.uiloom','alpha.html'),'<p>Alpha review</p>');
  await writeFile(path.join(b,'.uiloom','beta.html'),'<p>Beta review</p>');
  assert.match(await (await fetch(new URL('/alpha.html',first))).text(),/Alpha review/);
  assert.equal((await fetch(new URL('/alpha.html',second))).status,404);
  assert.match(await (await fetch(new URL('/beta.html',second))).text(),/Beta review/);
  assert.equal((await fetch(new URL('/beta.html',first))).status,404);
  assert.equal(await runCli(path.join(localPackage,'cli.mjs'),a),first);
  assert.equal(await runCli(cli,b),second);
  const alias=path.join(temp,'alias');
  await symlink(path.join(a,'.uiloom'),alias,'junction');
  assert.equal(await runCli(cli,temp,'--project',alias),first);
  assert.equal(await runCli(cli,temp,'--project',path.join(b,'.uiloom')),second);
  await assert.rejects(run(process.execPath,[cli,'unknown'],{cwd:temp}),/Run uiloom help/);
});

test('init creates an empty project-local workspace and always creates or appends AGENTS guidance',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'uiloom-init-'));
  const agents=path.join(root,'AGENTS.md');
  const call=(...args)=>run(process.execPath,[cli,...args],{cwd:root});
  const first=await call('init','Test Project');
  assert.match(first.stdout,/Added or updated managed AGENTS.md guidance/);
  assert.match(await readFile(agents,'utf8'),/uiloom review/);
  assert.deepEqual((await readdir(root)).sort(),['.uiloom','AGENTS.md']);
  assert.match(await readFile(agents,'utf8'),/uiloom instructions design/);
  assert.deepEqual(await readdir(path.join(root,'.uiloom')),['.project.json']);
  const previous=Buffer.from([0xef,0xbb,0xbf,...Buffer.from('# Existing instructions\r\nDo not touch production.\r\n')]);
  await writeFile(agents,previous);
  await call('init','Test Project');
  const managed=await readFile(agents);
  assert.deepEqual(managed.subarray(0,previous.length),previous);
  assert.match(managed.toString(),/UILOOM MANAGED BEGIN/);
  assert.match(managed.toString(),/uiloom instructions design/);
  assert.match(managed.toString(),/uiloom instructions handoff/);
  assert.ok(managed.toString().includes('UILoom managed guidance v5. Package: '+packageVersion+'.'));
  assert.match(managed.toString(),/Canvas notes/);
  assert.match(managed.toString(),/uiloom feedback reply/);
  assert.match(managed.toString(),/explicitly delegate resolution/);
  assert.match(managed.toString(),/uiloom validate/);
  assert.match(managed.toString(),/only when implementation is requested/);
  assert.match(managed.toString(),/uiloom --version/);
  assert.match(managed.toString(),/uiloom edit begin/);
  assert.match(managed.toString(),/uiloom edit end <id>/);
  assert.match(managed.toString(),/Write `states` and `state`/);
  assert.match(managed.toString(),/restore `unhandled` if verification fails/);
  assert.match(managed.toString(),/current revision from the review CLI/);
  assert.match(managed.toString(),/before waiting for user approval/);
  assert.match(managed.toString(),/never build pending\/rejected proposals/);
  assert.match(managed.toString(),/Do not accept an update prompt without user authorization/);
  assert.match(managed.toString(),/Do not poll or reread the whole manifest/);
  const mtime=(await stat(agents)).mtimeMs;
  await call('init','Test Project');
  assert.deepEqual(await readFile(agents),managed);
  assert.equal((await stat(agents)).mtimeMs,mtime);
  // Existing suffix outside managed text, including line endings, survives an upgrade.
  const withSuffix=Buffer.concat([Buffer.from(managed.toString().replace(/UILoom managed guidance v5\. Package: [^\r\n]+\./,'UILoom managed guidance v1.')),Buffer.from('\r\n# Existing tail\r\n')]);
  await writeFile(agents,withSuffix);
  await call('init','Test Project');
  assert.deepEqual(await readFile(agents),Buffer.concat([managed,Buffer.from('\r\n# Existing tail\r\n')]));
  await call('init','Test Project');
  assert.deepEqual(await readFile(agents),Buffer.concat([managed,Buffer.from('\r\n# Existing tail\r\n')]));
  assert.deepEqual((await readdir(root)).sort(),['.uiloom','AGENTS.md']);
});

test('init refuses linked workspace and malformed or linked instruction targets',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'uiloom-init-links-'));
  const outside=await mkdtemp(path.join(tmpdir(),'uiloom-init-outside-'));
  const a=path.join(root,'a'),b=path.join(root,'b'),c=path.join(root,'c');
  for(const dir of [a,b,c])await mkdir(dir);
  await symlink(outside,path.join(a,'.uiloom'),'junction');
  await assert.rejects(run(process.execPath,[cli,'init','Linked A'],{cwd:a}),/real project-local directory/);
  assert.deepEqual(await readdir(outside),[]);
  await writeFile(path.join(b,'AGENTS.md'),'<!-- UILOOM MANAGED BEGIN -->\nUser text');
  await assert.rejects(run(process.execPath,[cli,'init','Linked B'],{cwd:b}),/incomplete or duplicate/);
  assert.equal(await readFile(path.join(b,'AGENTS.md'),'utf8'),'<!-- UILOOM MANAGED BEGIN -->\nUser text');
  const d=path.join(root,'d');await mkdir(d);
  const inline='User instructions: `<!-- UILOOM MANAGED BEGIN -->` is a literal example, keep this. `<!-- UILOOM MANAGED END -->`\n';
  await writeFile(path.join(d,'AGENTS.md'),inline);
  await assert.rejects(run(process.execPath,[cli,'init','Inline example'],{cwd:d}),/unrecognized UILoom managed markers/);
  assert.equal(await readFile(path.join(d,'AGENTS.md'),'utf8'),inline);
  const foreign='<!-- UILOOM MANAGED BEGIN -->\nThese are personal instructions, not generated guidance.\n<!-- UILOOM MANAGED END -->\n';
  await writeFile(path.join(d,'AGENTS.md'),foreign);
  await assert.rejects(run(process.execPath,[cli,'init','Foreign block'],{cwd:d}),/unrecognized UILoom managed markers/);
  assert.equal(await readFile(path.join(d,'AGENTS.md'),'utf8'),foreign);
  const fenced='```md\n<!-- UILOOM MANAGED BEGIN -->\nUILoom managed guidance v1.\nExample instructions.\n<!-- UILOOM MANAGED END -->\n```\n';
  await writeFile(path.join(d,'AGENTS.md'),fenced);
  await assert.rejects(run(process.execPath,[cli,'init','Fenced example'],{cwd:d}),/unrecognized UILoom managed markers/);
  assert.equal(await readFile(path.join(d,'AGENTS.md'),'utf8'),fenced);
  const unfinished='```md\nThere is no closing fence.\n';
  await writeFile(path.join(d,'AGENTS.md'),unfinished);
  await assert.rejects(run(process.execPath,[cli,'init','Unclosed example'],{cwd:d}),/unclosed Markdown code fence/);
  assert.equal(await readFile(path.join(d,'AGENTS.md'),'utf8'),unfinished);
  await symlink(outside,path.join(c,'AGENTS.md'),'junction');
  await assert.rejects(run(process.execPath,[cli,'init','Linked C'],{cwd:c}),/not a regular file/);
  assert.deepEqual(await readdir(outside),[]);
});

test('instructions prints bundled canonical documents and absolute reference base without project writes',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'uiloom-instructions-'));
  for(const kind of ['design','handoff']){
    const base=instructions;
    const original=await readFile(path.join(base,kind+'.md'),'utf8');
    const output=(await run(process.execPath,[cli,'instructions',kind],{cwd:root})).stdout;
    assert.equal(output.split(/\r?\n/)[0],'UILoom instructions v'+packageVersion);
    assert.ok(output.includes('Resolve relative references from: '+base));
    assert.ok(output.includes(original));
  }
  assert.deepEqual(await readdir(root),[]);
});
