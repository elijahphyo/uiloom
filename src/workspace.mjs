import { lstat, realpath, stat } from 'node:fs/promises';
import path from 'node:path';

export const WORKSPACE = '.uiloom';

export async function fileInfo(file) {
  try { return await lstat(file); }
  catch(error){ if(error.code==='ENOENT')return null; throw error; }
}

// Existing projects are never moved or silently shadowed by a new workspace.
export async function defaultWorkspace(directory=process.cwd()) {
  const root=await realpath(directory);
  const selected=path.join(root,WORKSPACE);
  const info=await fileInfo(selected);
  if(info&&(!info.isDirectory()||await realpath(selected)!==selected))throw new Error('The default design workspace must be a real project-local directory, not a link.');
  return selected;
}

// Local design files only. Never serve private metadata, dependencies or linked paths.
export async function workspaceFile(root,relative) {
  if(typeof relative!=='string'||!relative||relative.includes('\\')||path.posix.isAbsolute(relative)||path.win32.isAbsolute(relative)
    ||relative.split('/').some(part=>!part||part.startsWith('.')||part.toLowerCase()==='node_modules'))return null;
  const actualRoot=await realpath(root);
  const requested=path.resolve(actualRoot,relative);
  const actual=await realpath(requested);
  const rel=path.relative(actualRoot,actual).split(path.sep).join('/');
  const expected=process.platform==='win32'?relative.toLowerCase():relative;
  const resolved=process.platform==='win32'?rel.toLowerCase():rel;
  if(resolved!==expected||path.isAbsolute(rel)||rel.startsWith('../')||rel==='..'||!(await stat(actual)).isFile())return null;
  return actual;
}
