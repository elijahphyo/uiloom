// Session values intentionally exclude fixture-owned states and temporary overlays.
export function sharedFields(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return {};
 const result={};
 if(typeof value.name==='string')result.name=value.name.slice(0,120);
 if(typeof value.alerts==='boolean')result.alerts=value.alerts;
 if(typeof value.quiet==='boolean')result.quiet=value.quiet;
 if(typeof value.weeklyHours==='number'&&Number.isFinite(value.weeklyHours))result.weeklyHours=Math.round(Math.min(168,Math.max(0,value.weeklyHours))*2)/2;
 return result;
}
