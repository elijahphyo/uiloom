export function parseVersion(value){
  if(typeof value!=='string'||value.length>100)return null;
  const match=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(value);
  if(!match)return null;
  const pre=match[4]?.split('.')??[];
  if(pre.some(v=>/^0\d+$/.test(v)))return null;
  return {main:match.slice(1,4).map(BigInt),pre};
}
export function compareVersions(a,b){
  const left=parseVersion(a),right=parseVersion(b);
  if(!left||!right)throw new Error('Invalid semantic version.');
  for(let i=0;i<3;i++){if(left.main[i]!==right.main[i])return left.main[i]>right.main[i]?1:-1}
  if(!left.pre.length||!right.pre.length)return left.pre.length===right.pre.length?0:left.pre.length?-1:1;
  for(let i=0;i<Math.max(left.pre.length,right.pre.length);i++){
    const x=left.pre[i],y=right.pre[i];
    if(x===undefined||y===undefined)return x===y?0:x===undefined?-1:1;
    if(x===y)continue;
    const xn=/^\d+$/.test(x),yn=/^\d+$/.test(y);
    if(xn&&yn)return BigInt(x)>BigInt(y)?1:-1;
    if(xn!==yn)return xn?-1:1;
    return x>y?1:-1;
  }
  return 0;
}
