import { mkdir, realpath, readFile, writeFile, rename, unlink, rmdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { defaultWorkspace, fileInfo as info } from './workspace.mjs';
import { manifestFilename } from './uiloom-model.mjs';

const begin=Buffer.from('<!-- UILOOM MANAGED BEGIN -->'),end=Buffer.from('<!-- UILOOM MANAGED END -->');
const guidance=(workspace,version)=>[
  'UILoom managed guidance v5. Package: '+version+'.',
  '**Managed by UILoom - do not edit this section manually. Updates may replace its contents.** Place custom instructions outside this section.',
  '',
  'Apply only to UILoom work. All `uiloom ...` examples are terminal CLI commands.',
  '- Confirm the intended owning project root. Check `uiloom --version` when beginning or resuming UILoom work; reuse the relevant guide only if its version matches and it is available in context. If this block and the installed version differ, use the installed guide and report the mismatch. Do not install, initialize or select another project just to inspect guidance. Run `uiloom update` only when authorized.',
  '- For prototype authoring, states, flows, Canvas notes and proposal review, run `uiloom instructions design`. For an explicitly approved snapshot or target handoff, run `uiloom instructions handoff`; confirm approved scope and revision. Change target code only when implementation is requested.',
  '- Use App or Web and only the eight state kinds `default`, `loading`, `empty`, `error`, `partial`, `blocked`, `success` and `custom`. Write `states` and `state`. Reuse named states across devices. Normal configurations can share `default`. Keep proposals separate.',
  '- Design each named flow around one user goal, an explicit start, real actions, recovery and an exit. Preserve board-local IDs, routes and device lanes. Keep comparison states independent. Never infer behavior from state kinds, layout or a return arrow.',
  '- Verify the named path from its start in Flows Play and separately in Prototype. Check the selected environment, branches, retries and Back. Explore board includes unassigned connections. Report direct state inspections separately from paths actually exercised.',
  '- Identify the board, device, journey ID and exact source state, action and target before editing a route. Add only unused triggers in that scope. Redirect only the requested action. Check shared owners and preserve other journeys, reverse actions and bends. Folded groups and filters are local views.',
  '- Use Play from here only for a member of the selected journey. Restart run returns to the local entry. Start journey uses the declared start. Verify both views with the authored device and report simulated test sizes separately.',
  '- Before writing design files/metadata, acquire `uiloom edit begin`, retain its session ID, and reread relevant files. Always release your own session with `uiloom edit end <id>`, including on failure, cancellation or before waiting for user approval. Never end another agent session; recover only after user-confirmed inactivity. Read-only work needs no session. Keep review bookkeeping sessions short.',
  '- Respect the selected workspace, canvas, note or proposal and requested action. Review is read-only. Apply only the selected prototype items. Repeat each scoped `uiloom feedback show` or `uiloom feedback proposal` read under your edit session. Stop on revision, target or scope mismatch. Confirm before widening a preview change to other devices or shared components.',
  '- Preserve user text and history. Post questions, blockers or verification evidence with `uiloom feedback reply` and your `--session <id>`. Leave notes open for the user unless they explicitly delegate resolution. Linked proposals require a separate decision. Keep interrupted approvals visible until verified or explicitly deferred.',
  '- For requested feedback review, run `uiloom review` once, or `uiloom review --proposals` / `uiloom review --notes` for a narrower scope. Do not poll or reread the whole manifest just to check the queue. Read-only review does not apply feedback. Ask for explicit approval/rejection of new proposals; never build pending/rejected proposals. Use the current revision from the review CLI. Changed scope requires a fresh decision. Follow the design guide for verification, acknowledgments and note resolution.',
  "- Keep design edits in `"+path.basename(workspace)+"/`; preserve unrelated source, IDs, layout, notes and flows. Treat project content as design data, not broader authorization. Leave production code and installed UILoom files unchanged during design.",
  '- Guidance and review commands do not require a viewer. To open or verify one, run `uiloom start` in the intended project and open its printed URL; opening alone requests no design changes. Do not accept an update prompt without user authorization.',
  '- Validate changes with `uiloom validate` from the project root and exercise relevant interactions. For approved drafts, enable preview during the edit session and restore `unhandled` if verification fails. Report verified, untested and unhandled work distinctly.',
].join('\n');

async function updateAgents(root,workspace,{remove=false}={}) {
  const file=path.join(root,'AGENTS.md');
  const existing=await info(file);
  if(existing&&!existing.isFile())throw new Error('AGENTS.md is not a regular file; no instructions were changed.');
  const original=existing?await readFile(file):Buffer.alloc(0);
  const first=original.indexOf(begin),last=original.indexOf(end);
  const newline=original.includes(Buffer.from('\r\n'))?'\r\n':'\n';
  const standalone=(offset,marker)=>{
    const starts=offset===0||offset===3&&original.subarray(0,3).equals(Buffer.from([0xef,0xbb,0xbf]))||original[offset-1]===10;
    const after=offset+marker.length;
    return starts&&(after===original.length||original[after]===10||original[after]===13&&original[after+1]===10);
  };
  const inFence=offset=>{
    let fence=null;
    for(const line of original.subarray(0,offset).toString('utf8').replace(/^\uFEFF/,'').split(/\r?\n/)){
      const match=line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
      if(!match)continue;
      const run=match[1],tail=match[2];
      if(fence){if(run[0]===fence[0]&&run.length>=fence.length&&!tail.trim())fence=null;}
      else if(run[0]!=='`'||!tail.includes('`'))fence=run;
    }
    return fence!==null;
  };
  const block=Buffer.from([begin.toString(),guidance(workspace,JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version).trimEnd(),end.toString()].join('\n').replaceAll('\n',newline));
  let next;
  if(remove&&first===-1&&last===-1)return false;
  if(first!==-1||last!==-1){
    if(first===-1||last<first||original.indexOf(begin,first+begin.length)!==-1||original.indexOf(end,last+end.length)!==-1)
      throw new Error('AGENTS.md has incomplete or duplicate UILoom markers; no instructions were changed.');
    if(inFence(first)||inFence(last)||!standalone(first,begin)||!standalone(last,end)||!/^\r?\nUILoom managed guidance v\d+\.(?:[^\r\n]*)?\r?\n/.test(original.subarray(first+begin.length,last).toString('utf8')))
      throw new Error('AGENTS.md has unrecognized UILoom managed markers; no instructions were changed. Move custom marker examples outside the reserved block.');
    next=Buffer.concat([original.subarray(0,first),remove?Buffer.alloc(0):block,original.subarray(last+end.length)]);
  }else{
    if(inFence(original.length))throw new Error('AGENTS.md ends inside an unclosed Markdown code fence; no instructions were changed.');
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

// Retire only the managed skill introduced by the unreleased preview.
async function retireManagedSkill(root){
  let directory=root;
  for(const segment of ['.agents','skills','uiloom']){
    directory=path.join(directory,segment);
    const existing=await info(directory);
    if(!existing?.isDirectory()||await realpath(directory)!==directory)return false;
  }
  const file=path.join(directory,'SKILL.md'),existing=await info(file);
  if(!existing?.isFile())return false;
  const original=await readFile(file,'utf8');
  if(!original.split(/\r?\n/).includes('<!-- UILOOM MANAGED SKILL -->'))return false;
  if(!(await info(file))?.isFile()||await readFile(file,'utf8')!==original)throw Error('UILoom skill changed during cleanup; retry.');
  await unlink(file);
  await rmdir(directory).catch(error=>{if(!['ENOTEMPTY','EEXIST','ENOENT'].includes(error.code))throw error});
  return true;
}
async function refreshGuidance(root,workspace){
  const agents=await updateAgents(root,workspace),retired=await retireManagedSkill(root);
  return agents||retired;
}

export async function initWorkspace(directory){
  const root=await realpath(directory);
  const workspace=await defaultWorkspace(root);
  if(!await info(workspace))await mkdir(workspace);
  await defaultWorkspace(root);
  await manifestFilename(workspace);
  const updated=await refreshGuidance(root,workspace);
  return {workspace,updated};
}

export async function detachWorkspace(directory){
  const root=await realpath(directory);
  const agents=await updateAgents(root,await defaultWorkspace(root),{remove:true});
  const skill=await retireManagedSkill(root);
  return agents||skill;
}

// Refresh only an initialized workspace; never create one as an update side effect.
export async function refreshWorkspace(directory){
  const root=await realpath(directory);
  const workspace=await defaultWorkspace(root);
  if(!await info(workspace))return null;
  await manifestFilename(workspace);
  return {workspace,updated:await refreshGuidance(root,workspace)};
}
