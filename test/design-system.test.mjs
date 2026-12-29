import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir, readFile} from 'node:fs/promises';
import postcss from 'postcss';

const read=async path=>(await readFile(new URL('../'+path,import.meta.url),'utf8')).replace(/\r\n?/g,'\n');
const canonical=await read('src/viewer/design-tokens.css');
const tokens=new Map();
postcss.parse(canonical).walkDecls(d=>{
  if(d.prop.startsWith('--space-'))tokens.set(d.prop,d.value);
});

test('one four-pixel scale reaches the workspace and both standalone demo entry points',async()=>{
  assert.equal(tokens.get('--space-1'),'4px');
  for(const [name,value] of tokens){
    const steps=Number(name.slice('--space-'.length));
    assert.equal(value,4*steps+'px',name);
  }
  assert.equal(await read('examples/fieldnotes/shared/design-tokens.css'),canonical);
  assert.ok((await read('examples/fieldnotes/themes/foundations.css')).includes(canonical));
});

test('workspace and example layout spacing uses the shared tokens',async()=>{
  const issues=[];
  for(const dir of ['src/viewer','examples/fieldnotes/shared','examples/fieldnotes/themes']){
    const files=await readdir(new URL('../'+dir+'/',import.meta.url));
    for(const file of files.filter(name=>name.endsWith('.css'))){
      const css=postcss.parse(await read(dir+'/'+file));
      css.walkDecls(d=>{
        for(const [,name] of d.value.matchAll(/var\((--space-\d+)\b/g)){
          if(!tokens.has(name))issues.push(file+' uses unknown '+name);
        }
        if(!/^(?:(?:scroll-)?(?:margin|padding)(?:-|$)|(?:row-|column-)?gap$)/.test(d.prop))return;
        // These values describe the simulated hardware/browser, the offscreen
        // accessibility helper, or the maximum width of a centered reading column.
        if(/(?:\.sr-only|\.ul-(?:safari-|browser-|device-status|chrome-ios))/.test(d.parent.selector))return;
        const layout=d.value.replaceAll('100% - 660px','100% - measure');
        if(/\b[1-9]\d*(?:\.\d+)?px\b/.test(layout))issues.push(file+':'+d.source.start.line+' '+d.toString());
      });
    }
  }
  assert.deepEqual(issues,[]);
});
