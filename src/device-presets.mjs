// Curated logical viewports, not a native OS emulator.
// Sources: Chromium DevTools EmulatedDevices.ts; Firefox devtools-devices.json.
// Unverified cutouts/insets are left generic.
const phone=(id,name,width,height,dpr,cutout='none',top=24,bottom=0,extra={})=>({id,name,category:'Phone',width,height,dpr,touch:true,cutout,top,bottom,...extra});
const tablet=(id,name,width,height,dpr)=>({id,name,category:'Tablet',width,height,dpr,touch:true,cutout:'none',top:0,bottom:0});
const desktop=(id,name,width,height)=>({id,name,category:'Desktop',width,height,dpr:1,touch:false,cutout:'none',top:0,bottom:0});
const fold=(id,name,width,height,dpr,posture,hinge)=>({id,name,category:'Foldable',width,height,dpr,touch:true,cutout:'none',top:24,bottom:0,posture,...(hinge&&{hinge})});
const base=[
 phone('iphone-se3','iPhone SE (3rd gen)',375,667,2),
 phone('iphone-14','iPhone 14 / 16e',390,844,3,'notch',47,34),
 phone('iphone-15','iPhone 14 Pro / 15 / 16',393,852,3,'island',59,34),
 phone('iphone-16-pro','iPhone 16 Pro / 17 / 17 Pro',402,874,3,'island',62,34,{islandTop:14}),
 phone('iphone-15-pro-max','iPhone 15 Pro Max',430,932,3,'island',59,34),
 phone('iphone-16-pro-max','iPhone 16 Pro Max / 17 Pro Max',440,956,3,'island',62,34,{islandTop:14}),
 phone('galaxy-s25','Galaxy S25',360,780,3,'none',24,0,{android:true,approximate:true}),
 phone('pixel-8','Pixel 8 / 9',412,915,2.625,'hole',50,0,{android:true}),
 fold('z-fold-6-closed','Galaxy Z Fold 6 · Closed',412,968,2.625,'closed'),
 fold('z-fold-6-open','Galaxy Z Fold 6 · Open',744,860,2.625,'open',{x:372,y:0,width:0,height:860}),
 fold('pixel-fold-closed','Pixel 9 Pro Fold · Closed',412,922,2.625,'closed'),
 fold('pixel-fold-open','Pixel 9 Pro Fold · Open',836,842,2.625,'open',{x:418,y:0,width:0,height:842}),
 fold('surface-duo-single','Surface Duo · Single',540,720,2.5,'closed'),
 fold('surface-duo-spanned','Surface Duo · Spanned',1114,720,2.5,'open',{x:540,y:0,width:34,height:720}),
 tablet('tab-s9','Galaxy Tab S9',712,1138,2.5),
 tablet('ipad-mini6','iPad mini (6th gen)',744,1133,2),
 tablet('ipad-10','iPad (10th / 11th gen)',820,1180,2),
 tablet('ipad-pro-11','iPad Pro 11-inch (M4)',834,1210,2),
 tablet('tab-s9-plus','Galaxy Tab S9+',800,1280,2.5),
 tablet('ipad-pro-13','iPad Pro 13-inch (M4)',1032,1376,2),
 desktop('laptop','Laptop',1280,800),desktop('desktop','Desktop',1440,900),desktop('full-hd','Full HD',1920,1080),
];
export const DEVICE_PRESETS=Object.freeze(base.flatMap(p=>p.category==='Tablet'?[p,{...p,id:p.id+'-landscape',name:p.name+' · Landscape',width:p.height,height:p.width}]:[p]));
export const presetById=id=>DEVICE_PRESETS.find(p=>p.id===id);
export const presetFor=d=>d?.profile?presetById(d.profile):d?DEVICE_PRESETS.find(p=>p.category!=='Foldable'&&p.width===d.width&&p.height===d.height):undefined;
export function profileInsets(device,cutout,statusBar=true){
 const p=presetFor(device);if(!p||cutout!==p.cutout)return null;
 return {top:cutout==='none'&&!statusBar?0:p.top,bottom:p.bottom,left:0,right:0};
}
export function presetDevice(device,preset){return {...device,name:preset.name,width:preset.width,height:preset.height,profile:preset.id};}
