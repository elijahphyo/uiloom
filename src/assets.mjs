import { lstat, mkdir, realpath, writeFile, readFile, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { readInventory } from './inventory.mjs';
import { workspaceFile } from './workspace.mjs';

const formats = new Map([
  ['image/png', {ext:'png', valid:b=>b.length>=24&&b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&b.toString('ascii',12,16)==='IHDR'}],
  ['image/jpeg', {ext:'jpg', valid:b=>b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255&&b[b.length-2]===255&&b[b.length-1]===217}],
  ['image/gif', {ext:'gif', valid:b=>b.length>=13&&/^GIF8[79]a$/.test(b.toString('ascii',0,6))}],
  ['image/webp', {ext:'webp', valid:b=>b.length>=16&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'}],
]);
export const maxAssetBytes=10*1024*1024;
function validPart(part) {
  return /^[a-zA-Z0-9][a-zA-Z0-9 ._-]{0,79}$/.test(part)&&!/[. ]$/.test(part)&&
    !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part)&&
    !/^(node_modules|dist|build|coverage|__tests__|__mocks__|test|tests|stories)$/i.test(part);
}
async function safeFolder(root, folder) {
  if(typeof folder!=='string'||folder.length>500)throw new Error('Invalid asset folder.');
  const parts=folder.split('/');
  if(parts[0]!=='assets'||parts.length>8||!parts.every(validPart))throw new Error('Use a valid folder inside assets.');
  const actualRoot=await realpath(root);
  let directory=actualRoot;
  for(const part of parts) {
    directory=path.join(directory,part);
    try { await mkdir(directory); } catch(error) {if(error.code!=='EEXIST')throw error;}
    const info=await lstat(directory);
    const actual=await realpath(directory);
    if(!info.isDirectory()||info.isSymbolicLink()||actual!==directory)throw new Error('Asset folder must not be a linked path.');
  }
  return directory;
}
export async function createAssetFolder(root, folder) {
  await safeFolder(root, folder);
  return {path:folder};
}
export async function uploadAsset(root,{folder,name,type,data}={}) {
  const format=formats.get(type);
  if(!format)throw new Error('Use a PNG, JPEG, GIF or WebP image.');
  if(typeof data!=='string'||data.length>Math.ceil(maxAssetBytes/3)*4||!data.length||!/^[A-Za-z0-9+/]+={0,2}$/.test(data)||data.length%4!==0)throw new Error('Invalid or oversized image.');
  const bytes=Buffer.from(data,'base64');
  if(bytes.length>maxAssetBytes||!format.valid(bytes))throw new Error('Image does not match its format or exceeds 10 MB.');
  const directory=await safeFolder(root,folder);
  const candidate=typeof name==='string'&&name.length<=200?name.replace(/\.[^.]*$/,'').trim():'';
  const base=validPart(candidate)?candidate:'reference-'+randomUUID().slice(0,8);
  for(let i=0;i<1000;i++) {
    const filename=base+(i?'-'+i:'')+'.'+format.ext;
    try {
      await writeFile(path.join(directory,filename),bytes,{flag:'wx'});
      return {path:folder+'/'+filename};
    }catch(error){if(error.code!=='EEXIST')throw error;}
  }
  throw new Error('Could not find an unused asset filename.');
}

const boardFile='moodboard.json';
async function boardPath(root) {
  const file=path.join(await realpath(root),boardFile);
  try {
    const info=await lstat(file);
    if(!info.isFile()||info.isSymbolicLink()||info.size>512000)throw new Error('Invalid Moodboard file.');
  }catch(error){if(error.code!=='ENOENT')throw error;}
  return file;
}
function validBoard(input) {
  if(!input||!Array.isArray(input.cards)||input.cards.length>1000)throw new Error('Invalid Moodboard.');
  const seen=new Set();
  return {cards:input.cards.map(card=>{
    if(typeof card?.path!=='string'||card.path.length>1000||seen.has(card.path)||
      !/^(?:assets|src\/assets|public\/assets)\//.test(card.path)||
      card.path.split('/').some(p=>!p||p.startsWith('.')||p.includes('\\'))||
      ![card.x,card.y].every(v=>Number.isFinite(v)&&Math.abs(v)<=1000000))throw new Error('Invalid Moodboard card.');
    seen.add(card.path);
    return {path:card.path,x:Math.round(card.x),y:Math.round(card.y)};
  })};
}
export async function readMoodBoard(root) {
  const file=await boardPath(root);
  try {return validBoard(JSON.parse(await readFile(file,'utf8')));}
  catch(error){if(error.code==='ENOENT')return {cards:[]};throw error;}
}
export const moodBoardTag=board=>'"'+createHash('sha256').update(JSON.stringify(validBoard(board))).digest('hex')+'"';
function staleBoard(){
  const error=new Error('Moodboard changed elsewhere. Reload the current references and try again.');
  error.code='STALE_MOODBOARD';
  return error;
}
export async function writeMoodBoard(root,input,expected) {
  const board=validBoard(input);
  const file=await boardPath(root);
  const temp=file+'.'+randomUUID()+'.tmp';
  try {
    await writeFile(temp,JSON.stringify(board,null,2)+'\n',{flag:'wx'});
    if(expected!==undefined&&moodBoardTag(await readMoodBoard(root))!==expected)throw staleBoard();
    await rename(temp,file);
  }catch(error){await unlink(temp).catch(()=>{});throw error;}
  return board;
}

// The server serializes this operation with Moodboard saves and asset uploads.
// Never unlink a file if reference cleanup failed; restore the old board if deletion itself fails.
export async function deleteAsset(root,relative,{unlinkImpl=unlink}={}){
  if(typeof relative!=='string'||relative.length>1000||!relative.startsWith('assets/')||
    !(await readInventory(root)).assets.some(item=>item.path===relative))throw new Error('Only existing project-local assets can be deleted.');
  const absolute=await workspaceFile(root,relative).catch(()=>null);
  const info=absolute&&await lstat(absolute).catch(()=>null);
  if(!info?.isFile()||info.isSymbolicLink())throw new Error('Asset must be a regular project-local file.');
  const prior=await readMoodBoard(root);
  const next={cards:prior.cards.filter(card=>card.path!==relative)};
  const removedReference=next.cards.length!==prior.cards.length;
  if(removedReference)await writeMoodBoard(root,next,moodBoardTag(prior));
  try{
    // Recheck the actual path after the board write, immediately before unlinking.
    const confirmed=await workspaceFile(root,relative).catch(()=>null);
    const live=confirmed&&await lstat(confirmed).catch(()=>null);
    if(confirmed!==absolute||!live?.isFile()||live.isSymbolicLink())throw new Error('Asset changed before deletion.');
    await unlinkImpl(absolute);
  }catch(error){
    if(removedReference){
      try{await writeMoodBoard(root,prior,moodBoardTag(next))}
      catch{throw new Error('Asset was not deleted, but the Moodboard changed during cleanup. Reload before retrying.')}
    }
    throw new Error('Asset was not deleted. Check that the file is accessible and try again.');
  }
  return {path:relative,board:next,boardTag:moodBoardTag(next)};
}
