// Layered layout of arbitrary sized nodes. Forward edges carry the authored graph direction.
export function rankLayout(nodes,edges,entry,orientation='horizontal',gaps={main:200,cross:180}) {
 const byId=new Map(nodes.map(n=>[n.id,n])),rank=new Map(),queue=[];
 const roots=Array.isArray(entry)?entry:[entry];
 for(const id of roots)if(byId.has(id)&&!rank.has(id)){rank.set(id,0);queue.push(id);}
 if(!queue.length&&nodes.length){rank.set(nodes[0].id,0);queue.push(nodes[0].id);}
 while(queue.length){const source=queue.shift();for(const e of edges){if(e.return||e.source!==source||!byId.has(e.target)||rank.has(e.target))continue;rank.set(e.target,rank.get(source)+1);queue.push(e.target);}}
 let last=Math.max(-1,...rank.values());for(const n of nodes)if(!rank.has(n.id))rank.set(n.id,++last);
 const ranks=[...new Set(rank.values())].sort((a,b)=>a-b),vertical=orientation==='vertical';
 const mainSize=n=>vertical?n.h:n.w,crossSize=n=>vertical?n.w:n.h;
 const groups=ranks.map(r=>nodes.filter(n=>rank.get(n.id)===r));
 const groupCross=g=>g.reduce((sum,n)=>sum+crossSize(n),0)+Math.max(0,g.length-1)*gaps.cross;
 const maxCross=Math.max(0,...groups.map(groupCross)),result={};let main=0;
 for(const group of groups){const extent=Math.max(...group.map(mainSize));let cross=(maxCross-groupCross(group))/2;for(const n of group){const aligned=main+(extent-mainSize(n))/2;result[n.id]=vertical?{x:cross,y:aligned}:{x:aligned,y:cross};cross+=crossSize(n)+gaps.cross;}main+=extent+gaps.main;}
 return result;
}