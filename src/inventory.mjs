import { readdir, realpath, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const assetTypes = new Map(Object.entries({
  png:'image', jpg:'image', jpeg:'image', gif:'image', webp:'image', avif:'image', svg:'image', ico:'image',
  woff:'font', woff2:'font', ttf:'font', otf:'font',
  mp3:'audio', wav:'audio', ogg:'audio', m4a:'audio', mp4:'video', webm:'video', mov:'video'
}));
const confined = (root, file) => {
  const rel = path.relative(root, file);
  return rel !== '..' && !rel.startsWith('..'+path.sep) && !path.isAbsolute(rel);
};
const rasterTypes = new Map(Object.entries({svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',avif:'image/avif',ico:'image/x-icon'}));
const ignored = name => name.startsWith('.') || /^(node_modules|dist|build|coverage|__tests__|__mocks__|test|tests|stories)$/i.test(name);

export async function readInventory(directory) {
  const root = await realpath(directory).catch(() => null);
  const result = {components:[], assets:[], assetFolders:[]};
  if (!root) return result;
  let scanned = 0;
  const seen = new Set();
  const fixtures = new Map();
  async function walk(relative, group, depth=0) {
    if (depth>8 || scanned>=5000 || result[group].length>=1000) return;
    const folder = await realpath(path.join(root,relative)).catch(()=>null);
    if (!folder || !confined(root,folder)) return;
    // Reject aliases (including directory junctions) rather than indexing files outside the declared path.
    if (path.relative(root,folder).split(path.sep).join('/').toLowerCase()!==relative.toLowerCase()) return;
    if(group==='assets')result.assetFolders.push({name:path.posix.basename(relative),path:relative});
    const entries = await readdir(folder,{withFileTypes:true}).catch(()=>[]);
    for (const entry of entries.sort((a,b)=>a.name.localeCompare(b.name))) {
      if (++scanned>5000 || result[group].length>=1000) break;
      if (ignored(entry.name) || entry.isSymbolicLink()) continue;
      const file = relative+'/'+entry.name;
      if (entry.isDirectory()) { await walk(file,group,depth+1); continue; }
      if (!entry.isFile() || seen.has(file)) continue;
      const ext = path.extname(entry.name).slice(1).toLowerCase();
      let type;
      if (group==='assets') type=assetTypes.get(ext);
      else if (/^(jsx|tsx)$/.test(ext) && !/\.(test|spec|stories|story|fixture)\./i.test(entry.name)) {
        const absolute = await realpath(path.join(root,file)).catch(()=>null);
        if (!absolute || !confined(root,absolute) || path.relative(root,absolute).split(path.sep).join('/').toLowerCase()!==file.toLowerCase()) continue;
        // Catalog identifies exported React source modules, not every internal function.
        // Avoid enormous/generated files and don't execute or expose their contents.
        const info = await stat(absolute).catch(()=>null);
        if (!info?.isFile() || info.size>256*1024) continue;
        const code = await readFile(absolute,'utf8').catch(()=>null);
        if (/\.preview\.(jsx|tsx)$/i.test(entry.name)) {
          // A standalone default-exported preview references an existing library;
          // a matching sibling component instead uses it as its local fixture.
          if (code && /\bexport\s+(?:default\s+|\{[^}]*\bas\s+default\b)/.test(code)) fixtures.set(file.replace(/\.preview\.(jsx|tsx)$/i,'.$1'),file);
          continue;
        }
        if (code && /\bexport\s+(?:default\s+|(?:async\s+)?(?:function|class)\s+[A-Z]|(?:const|let|var)\s+[A-Z]|\{)/.test(code)) type='react';
      }
      if (!type) continue;
      const preview = group==='components' ? '/__uiloom/component-preview?path='+encodeURIComponent(file) : rasterTypes.has(ext) ? '/__uiloom/inventory-preview?path='+encodeURIComponent(file) : null;
      result[group].push({name:path.basename(entry.name,path.extname(entry.name)),path:file,type,...(group==='components'&&{origin:'local'}),...(preview&&{preview})});
      seen.add(file);
    }
  }
  for (const relative of ['components','src/components']) await walk(relative,'components');
  const componentsByPath=new Map(result.components.map(item=>[item.path,item]));
  for (const [module,fixture] of fixtures) {
    const component=componentsByPath.get(module);
    if (component) component.fixture=fixture;
    else if (result.components.length<1000) result.components.push({name:path.basename(module,path.extname(module)),path:fixture,type:'react',origin:'referenced',fixture,preview:'/__uiloom/component-preview?path='+encodeURIComponent(fixture)});
  }
  result.components.sort((a,b)=>a.path.localeCompare(b.path));
  for (const relative of ['assets','src/assets','public/assets']) await walk(relative,'assets');
  return result;
}

export async function readInventoryPreview(directory, file) {
  if (typeof file!=='string' || !file || file.length>1000) return null;
  const asset=(await readInventory(directory)).assets.find(item=>item.path===file&&item.preview);
  if (!asset) return null;
  const root = await realpath(directory).catch(()=>null);
  if (!root) return null;
  const absolute = await realpath(path.join(root,file)).catch(()=>null);
  if (!absolute || !confined(root,absolute) || path.relative(root,absolute).split(path.sep).join('/')!==file) return null;
  const info=await stat(absolute).catch(()=>null);
  if (!info?.isFile() || info.size>10*1024*1024) return null;
  const data=await readFile(absolute).catch(()=>null);
  if (!data || data.length>10*1024*1024) return null;
  return {data,type:rasterTypes.get(path.extname(file).slice(1).toLowerCase())};
}