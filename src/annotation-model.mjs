/** Validate the bounded inspection metadata received from a sandboxed preview. */
export function normalizeAnnotationTarget(value) {
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const bounded=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v);
  if(!bounded(value.tag,40)||!(/^[a-z][a-z0-9:-]*$/).test(value.tag)||!bounded(value.selector,512)||!value.selector.trim())return null;
  if(!bounded(value.text,160)||!Array.isArray(value.ancestry)||!value.ancestry.length||value.ancestry.length>8||!value.ancestry.every(v=>bounded(v,160)&&v.trim()))return null;
  if(value.component!=null&&(!bounded(value.component,120)||!value.component.trim()))return null;
  let rect=null;
  if(value.rect!=null){
    const r=value.rect;
    if(!r||typeof r!=='object'||Array.isArray(r)||!['x','y','width','height'].every(k=>Number.isFinite(r[k])&&r[k]>=0&&r[k]<=1)||r.width===0||r.height===0||r.x+r.width>1.0000001||r.y+r.height>1.0000001)return null;
    rect={x:r.x,y:r.y,width:r.width,height:r.height};
  }
  return {tag:value.tag,selector:value.selector,text:value.text,ancestry:[...value.ancestry],...(value.component&&{component:value.component}),...(rect&&{rect})};
}


/** The tree is ephemeral, selected-artboard metadata, never a persisted DOM dump. */
export function normalizeElementTree(value){
  if(!value||typeof value!=='object'||!Array.isArray(value.rows)||value.rows.length>80||typeof value.truncated!=='boolean')return null;
  const ids=new Set(),rows=[];
  for(const row of value.rows){
    if(!row||typeof row!=='object'||typeof row.id!=='string'||!/^e[1-9][0-9]{0,2}$/.test(row.id)||ids.has(row.id)||row.parent!==null&&!ids.has(row.parent)||typeof row.label!=='string'||!row.label.trim()||row.label.length>160)return null;
    const target=normalizeAnnotationTarget(row.target);
    if(!target?.rect)return null;
    ids.add(row.id);rows.push({id:row.id,parent:row.parent,label:row.label,target});
  }
  return {rows,truncated:value.truncated};
}
