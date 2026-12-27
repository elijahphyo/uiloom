export const PRESET_MIME='application/x-uiloom-preset';
const canonical=s=>s.variants.find(v=>v.id==='default')??s.variants.find(v=>v.kind==='default');
export function catalogDefinitions(manifest){
 const rows=[];
 for(const screen of manifest.screens){
  const primary=canonical(screen);
  for(const variant of screen.variants){
   const isScreen=variant===primary,implemented=variant.status==='implemented';
   rows.push({screen:screen.id,variant:variant.id,label:isScreen?screen.name:variant.name,screenName:screen.name,kind:variant.kind,status:variant.status,implemented,isScreen,devices:screen.devices});
  }
 }
 return rows;
}
export function worldPoint(clientX,clientY,rect,camera){
 if(!Number.isFinite(camera?.scale)||camera.scale<=0)return null;
 const x=(clientX-rect.left-camera.x)/camera.scale,y=(clientY-rect.top-camera.y)/camera.scale;
 return Number.isFinite(x)&&Number.isFinite(y)?{x,y}:null;
}
export function placementDuplicate(manifest,{screen,variant,device}){
 return manifest.nodes.some(n=>n.screen===screen&&n.variant===variant&&n.device===device);
}
export function resolveCatalogDrop({manifest,preset,mode,playing,blocked,targetId,device,point}){
 const fail=message=>({valid:false,message});
 if(mode!=='canvas'||playing)return fail('Pause playback to place a node.');
 if(blocked)return fail('Drop on the canvas.');
 const screen=manifest.screens.find(s=>s.id===preset?.screen),variant=screen?.variants.find(v=>v.id===preset?.variant);
 if(!variant)return fail('This registered screen or state is no longer available.');
 const isScreen=variant===canonical(screen);
 const target=targetId?manifest.nodes.find(n=>n.id===targetId):null;
 if(targetId&&!target)return fail('This artboard is no longer available.');
 if(!point)return fail('Drop inside the canvas.');
 if(target&&isScreen)return fail('Drop onto empty canvas to place this screen.');
 if(target&&target.screen!==screen.id)return fail('This state belongs to '+screen.name+'.');
 const viewport=target?.device??preset.device??device;
 if(!screen.devices.includes(viewport))return fail('Choose a supported viewport for '+screen.name+'.');
 const placement={screen:screen.id,variant:variant.id,device:viewport,point};
 if(placementDuplicate(manifest,placement))return fail('This '+(isScreen?'screen':'state')+' is already on this board at this viewport.');
 return {valid:true,message:(variant.status==='implemented'?'Place ':'Place unhandled ')+(isScreen?screen.name:variant.name+' · '+screen.name),placement,targetId:target?.id??null};
}
