import { readFile } from 'node:fs/promises';
import { parseVersion,compareVersions } from './version-order.mjs';
export { compareVersions } from './version-order.mjs';

const packageFile=new URL('../package.json',import.meta.url);
const registry='https://registry.npmjs.org/uiloom/';
const maxResponse=128*1024;
const successTtl=2*60*1000;

export function versionInfo(version){
  const parsed=parseVersion(version);
  if(!parsed)throw new Error('Installed UILoom version is invalid.');
  const channel=parsed.pre.length?'next':'latest';
  return {installed:version,channel,command:'npm install -g uiloom@'+channel};
}
export async function installedVersion(){
  const metadata=JSON.parse(await readFile(packageFile,'utf8'));
  if(metadata.name!=='uiloom')throw new Error('UILoom package metadata is missing.');
  return versionInfo(metadata.version);
}
async function boundedJson(response){
  const length=Number(response.headers.get('content-length'));
  if(length>maxResponse||!response.body){await response.body?.cancel();throw new Error('Registry response is invalid.');}
  const reader=response.body.getReader(),chunks=[];
  let count=0;
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>maxResponse){await reader.cancel();throw new Error('Registry response exceeded its limit.')}chunks.push(Buffer.from(value));}
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }finally{reader.releaseLock()}
}
export function createUpdateTracker(version,{fetchImpl=fetch,now=Date.now}={}){
  const info=versionInfo(version);
  let cache,pending;
  return {
    info,
    async check(){
      if(cache&&now()-cache.time<successTtl)return cache.result;
      if(pending)return pending;
      pending=(async()=>{
        try{
          const response=await fetchImpl(registry+info.channel,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(4000)});
          if(!response.ok){await response.body?.cancel();throw new Error('Registry unavailable.');}
          const metadata=await boundedJson(response);
          if(metadata?.name!=='uiloom'||!parseVersion(metadata.version))throw new Error('Registry version invalid.');
          const latest=metadata.version,order=compareVersions(latest,info.installed);
          const result={...info,latest,status:order>0?'update-available':order===0?'up-to-date':'ahead',checkedAt:new Date(now()).toISOString()};
          cache={time:now(),result};return result;
        }catch{
          // Never claim an unavailable registry means that the current version is latest.
          return {...info,status:'unavailable',checkedAt:new Date(now()).toISOString(),error:'Could not check npm. Check your connection and try again.'};
        }
      })();
      try{return await pending}finally{pending=undefined}
    }
  };
}
let tracker;
export async function checkInstalledUpdate(){
  const info=await installedVersion();
  if(!tracker||tracker.info.installed!==info.installed)tracker=createUpdateTracker(info.installed);
  return tracker.check();
}
