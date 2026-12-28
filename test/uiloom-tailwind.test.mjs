import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { mkdir,mkdtemp,writeFile,symlink,rm } from 'node:fs/promises';
import { compile,compileComponentPreview } from '../src/react/compile.mjs';

test('optional Tailwind v4 compiles design and component preview utilities using project dependencies',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'uiloom-tailwind-'));
 t.after(()=>rm(root,{recursive:true,force:true,maxRetries:4,retryDelay:100}));
 await symlink(path.resolve('node_modules'),path.join(root,'node_modules'),'junction');
 await mkdir(path.join(root,'components'));
 await writeFile(path.join(root,'uiloom.config.json'),JSON.stringify({tailwind:true}));
 await writeFile(path.join(root,'style.css'),'@import "tailwindcss";\n@theme inline{--color-primary:var(--primary)}\n:root{--primary:#173f33}');
 await writeFile(path.join(root,'components','Button.jsx'),'export default function Button(){return <button className="inline-flex rounded-md bg-primary px-4 py-2 text-white hover:bg-primary/90">Continue</button>}');
 await writeFile(path.join(root,'screen.jsx'),'import "./style.css";import Button from "./components/Button";export default function Screen(){return <Button/>}');
 await writeFile(path.join(root,'component-preview.jsx'),'import "./style.css";export default function Wrapper({children}){return children}');
 const result=await compile(root,['screen.jsx'],'/modules/');
 const css=[...result.assets].filter(([url])=>url.endsWith('.css')).map(([,bytes])=>Buffer.from(bytes).toString()).join('\n');
 assert.match(css,/\.bg-primary\s*\{/);assert.match(css,/\.inline-flex\s*\{/);assert.match(css,/173f33/);assert.doesNotMatch(css,/@source\b/);
 const preview=await compileComponentPreview(root,'components/Button.jsx');
 assert.match(preview,/\.bg-primary\s*\{/);assert.match(preview,/Continue/);
 await writeFile(path.join(root,'style.css'),'button{background:#123456}');
 const plain=await compile(root,['screen.jsx'],'/modules/');
 assert.match([...plain.assets].filter(([name])=>name.endsWith('.css')).map(([,bytes])=>Buffer.from(bytes).toString()).join(''),/#123456/);
});
test('Tailwind CSS resolves from an explicitly selected sibling application',async t=>{
 const base=await mkdtemp(path.join(tmpdir(),'uiloom-tailwind-monorepo-'));
 t.after(()=>rm(base,{recursive:true,force:true,maxRetries:4,retryDelay:100}));
 const root=path.join(base,'design'),app=path.join(base,'app');
 await mkdir(root);await mkdir(app);
 await symlink(path.resolve('node_modules'),path.join(app,'node_modules'),'junction');
 await writeFile(path.join(root,'uiloom.config.json'),JSON.stringify({tailwind:true,resolveFrom:'../app'}));
 await writeFile(path.join(root,'style.css'),'@import "tailwindcss";');
 await writeFile(path.join(root,'screen.jsx'),'import "./style.css";export default function Screen(){return <div className="flex">Test</div>}');
 const result=await compile(root,['screen.jsx'],'/modules/');
 const css=[...result.assets].filter(([url])=>url.endsWith('.css')).map(([,bytes])=>Buffer.from(bytes).toString()).join('\n');
 assert.match(css,/\.flex\s*\{/);
});
