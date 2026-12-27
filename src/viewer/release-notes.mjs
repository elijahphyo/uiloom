import { compareVersions,parseVersion } from '../version-order.mjs';

// Changelog input is always rendered as plain text by React. Only our release
// headings, section headings and list markers are interpreted.
export function publishedNotes(markdown,current,previous=null){
 if(typeof markdown!=='string'||!parseVersion(current))return [];
 const entries=[];let entry=null;
 for(const raw of markdown.split(/\r?\n/)){
  const line=raw.trim();
  if(/^##\s+/.test(line)){
   const match=/^##\s+\[([^\]]+)\](?:\s+-\s+(.+))?$/.exec(line);
   entry=match&&parseVersion(match[1])?{version:match[1],date:match[2]??'',lines:[]}:null;
   if(entry)entries.push(entry);
  }else if(entry&&line)entry.lines.push(line);
 }
 const validPrevious=parseVersion(previous)?previous:null;
 return entries.filter(entry=>compareVersions(entry.version,current)<=0&&(!validPrevious||compareVersions(entry.version,validPrevious)>0)).sort((a,b)=>compareVersions(b.version,a.version));
}
export function previousForUpdate(current,seen,marker){
 if(!parseVersion(current))return null;
 // A stored version takes precedence over a one-time updater marker. In
 // particular, a stale marker cannot cause the same release to reopen.
 const previous=parseVersion(seen)?seen:parseVersion(marker)?marker:null;
 return previous&&compareVersions(current,previous)>0?previous:null;
}
