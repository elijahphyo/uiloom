import path from 'node:path';
import { mkdir,mkdtemp,readFile,rm,realpath } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { checkInstalledUpdate,compareVersions } from './updates.mjs';
import { detectGlobalInstall } from './update-relaunch.mjs';
import { assertNoOtherServers } from './project-registry.mjs';
import { npmStage,replaceAndRelaunch } from './relaunch-helper.mjs';

const run=promisify(execFile);
const metadata=async dir=>JSON.parse(await readFile(path.join(dir,'package.json'),'utf8'));
const cliPath=dir=>path.join(dir,'src','cli.mjs');
async function verifyVersion(config,expected){
  const {stdout}=await run(process.execPath,[cliPath(config.installed),'--version'],{cwd:config.installed,windowsHide:true,timeout:15000});
  if(stdout.trim()!==expected)throw new Error('The installed launcher did not return the expected version.');
}

// Use the same verified staging, lock and atomic replacement/rollback as Update & relaunch.
// The terminal does not terminate unrelated workspace servers.
export async function updateGlobal(verified,{detect=detectGlobalInstall,stagePackage=npmStage,verify=verifyVersion}={}){
  const install=await detect();
  if(!install)throw new Error('CLI update requires a global npm installation. Use your package manager to update a project-local or development installation.');
  if(install.version!==verified.installed||verified.status!=='update-available'||compareVersions(verified.latest,verified.installed)<=0)throw new Error('The installed or available version changed. Check again.');
  const globalRoot=await realpath(install.globalRoot);
  if(globalRoot!==install.globalRoot||install.installed!==path.join(globalRoot,'uiloom'))throw new Error('Unexpected global installation path.');
  const config={...install,target:verified.latest};
  const lock=path.join(globalRoot,'.uiloom-update-lock');
  try{await mkdir(lock)}catch(error){if(error.code==='EEXIST')throw new Error('Another UILoom update is in progress. Wait and retry.');throw error;}
  let stage,keepStage=false;
  try{
    stage=await mkdtemp(path.join(globalRoot,'.uiloom-stage-'));
    const candidate=await stagePackage(config,stage);
    if((await metadata(config.installed)).version!==config.version)throw new Error('Installed version changed during update.');
    const result=await replaceAndRelaunch(config,stage,candidate,{launch:verify});
    keepStage=!result.ok&&!result.recovered;
    if(!result.ok)throw new Error(result.recovered?'Update failed; the previous CLI was restored. Close running UILoom servers and retry.':'Update recovery could not be verified. The backup has been retained at '+stage+'.');
    return {installed:config.target,cli:cliPath(config.installed)};
  }finally{
    if(stage&&!keepStage)await rm(stage,{recursive:true,force:true}).catch(()=>{});
    await rm(lock,{recursive:true,force:true}).catch(()=>{});
  }
}

export async function runCliUpdate({info,log=console.log,check=checkInstalledUpdate,install=updateGlobal,refresh,beforeInstall=assertNoOtherServers,
  refreshWithNew=async cli=>{const {stdout}=await run(process.execPath,[cli,'--refresh-all'],{cwd:process.cwd(),windowsHide:true,timeout:60000});return stdout.trim();}
}={}){
  info??=await check();
  if(info.status==='update-available'){
    await beforeInstall();
    log('Updating UILoom '+info.installed+' to '+info.latest+'...');
    const updated=await install(info);
    try{const result=await refreshWithNew(updated.cli);if(result)log(result)}catch(error){throw new Error('CLI updated successfully, but managed guidance could not be refreshed: '+error.message+'. Run uiloom update.')}
    log('Installed UILoom '+updated.installed+'.');
    return {updated:true,cli:updated.cli};
  }
  log(info.status==='unavailable'?info.error:'UILoom '+info.installed+' is current.');
  await refresh();
  return {updated:false};
}
