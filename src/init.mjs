import { mkdir, realpath, readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { defaultWorkspace, fileInfo as info } from './workspace.mjs';
import { manifestFilename } from './uiloom-model.mjs';

const begin=Buffer.from('<!-- UILOOM MANAGED BEGIN -->'),end=Buffer.from('<!-- UILOOM MANAGED END -->');
const guidance=(workspace,version)=>[
  'UILoom managed guidance v3. Package: '+version+'.',
  '**Managed by UILoom — do not edit this section manually. Updates may replace its contents.** Place custom instructions outside this section.',
  '',
  '- Before UILoom work, check `uiloom --version`. Reuse the guidance already read in this context if its version still matches; reread relevant guides and references if the version changed or the guidance is unavailable.',
  '- For a standalone prototype or work on a UILoom design, including screen and state changes, flows, Canvas notes and review, follow `uiloom instructions design`.',
  '- Preview themes are optional. Add multiple themes only when the user requests them; register each screen and state once and follow the design instructions for authored themes.',
  '- To open or reopen the workspace, run `uiloom start` from the owning project and open the printed URL. Opening alone requests no design changes.',
  '- To refresh this initialized project’s managed guidance after installing a newer CLI, run `uiloom update`. This does not rewrite design files.',
  "- Keep design edits in `"+path.basename(workspace)+"/` or the explicitly selected workspace. Preserve unrelated IDs, layouts, notes and flows. Leave production code and installed UILoom files unchanged during design.",
  '- Validate design edits with `uiloom validate` (add `--project <directory>` for an explicit workspace) and verify affected interactions in the viewer.',
  '- For an explicitly approved UILoom snapshot, handoff or implementation, read `uiloom instructions handoff`. Confirm the approved revision and scope. Change target code only when implementation is requested.',
].join('\n');

async function updateAgents(root,workspace,{remove=false}={}) {
  const file=path.join(root,'AGENTS.md');
  const existing=await info(file);
  if(existing&&!existing.isFile())throw new Error('AGENTS.md is not a regular file; no instructions were changed.');
  const original=existing?await readFile(file):Buffer.alloc(0);
  const first=original.indexOf(begin),last=original.indexOf(end);
  const newline=original.includes(Buffer.from('\r\n'))?'\r\n':'\n';
  const block=Buffer.from([begin.toString(),guidance(workspace,JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version).trimEnd(),end.toString()].join('\n').replaceAll('\n',newline));
  let next;
  if(remove&&first===-1&&last===-1)return false;
  if(first!==-1||last!==-1){
    if(first===-1||last<first||original.indexOf(begin,first+begin.length)!==-1||original.indexOf(end,last+end.length)!==-1)
      throw new Error('AGENTS.md has incomplete or duplicate UILoom markers; no instructions were changed.');
    next=Buffer.concat([original.subarray(0,first),remove?Buffer.alloc(0):block,original.subarray(last+end.length)]);
  }else{
    next=Buffer.concat([original,original.length?Buffer.from(newline+(original[original.length-1]===10?'':newline)):Buffer.alloc(0),block,Buffer.from(newline)]);
  }
  if(next.equals(original))return false;
  if(!existing)await writeFile(file,next,{flag:'wx'});
  else{
    const temporary=path.join(root,'.uiloom-agents-'+randomUUID()+'.tmp');
    try{
      await writeFile(temporary,next,{flag:'wx',mode:existing.mode});
      const current=await info(file);
      if(!current?.isFile()||!(await readFile(file)).equals(original))throw new Error('AGENTS.md changed during setup; rerun init.');
      await rename(temporary,file);
    }finally{await unlink(temporary).catch(error=>{if(error.code!=='ENOENT')throw error;});}
  }
  return true;
}

export async function initWorkspace(directory){
  const root=await realpath(directory);
  const workspace=await defaultWorkspace(root);
  if(!await info(workspace))await mkdir(workspace);
  await defaultWorkspace(root);
  await manifestFilename(workspace);
  const updated=await updateAgents(root,workspace);
  return {workspace,updated};
}

export async function detachWorkspace(directory){
  const root=await realpath(directory);
  return updateAgents(root,await defaultWorkspace(root),{remove:true});
}

// Refresh only an initialized workspace; never create one as an update side effect.
export async function refreshWorkspace(directory){
  const root=await realpath(directory);
  const workspace=await defaultWorkspace(root);
  if(!await info(workspace))return null;
  await manifestFilename(workspace);
  return {workspace,updated:await updateAgents(root,workspace)};
}
