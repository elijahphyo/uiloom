import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { validateManifest, readManifest, resolveRender, resolveRouteEntry, renderSources } from '../src/uiloom-model.mjs';
import { createServer } from '../src/serve.mjs';
import { normalizeElementTree } from '../src/annotation-model.mjs';

const fixture = () => ({version:1,name:'Fieldnotes',platform:'website',devices:[{id:'desktop',name:'Desktop',width:1440,height:900}], screens:[{id:'home',name:'Home',source:'screens/home.html',renderer:'html',devices:['desktop'],variants:[{id:'default',name:'Default',kind:'default',status:'implemented'},{id:'loading',name:'Loading',kind:'loading',status:'implemented',fixture:{status:'loading',label:'</script>'}},{id:'blocked',name:'Blocked',kind:'blocked',status:'unhandled'}],actions:[{id:'refresh',name:'Refresh'}]}],nodes:[{id:'a',screen:'home',variant:'default',device:'desktop',x:0,y:0,height:1800},{id:'b',screen:'home',variant:'loading',device:'desktop',x:1600,y:0}],edges:[{id:'edge-1',from:'a',action:'refresh',to:'b'}],flows:[{id:'f',name:'Refresh',start:'a',edges:['edge-1']}]});

test('state aliases can agree but conflicting definitions fail before normalization', () => {
  const input=fixture(), screen=input.screens[0];
  screen.states=structuredClone(screen.variants);
  screen.liveStates=screen.liveVariants=false;
  input.nodes[0].state='default';
  input.tweaks=[{key:'retry',label:'Retry',type:'event',screen:'home',states:['default'],variants:['default']}];
  input.proposals=[{screen:'home',state:'blocked',variant:'blocked',proposal:'Explain missing access.'}];
  assert.doesNotThrow(()=>validateManifest(input));
  for(const change of [
    doc=>doc.screens[0].variants.push({id:'lost',name:'Lost',kind:'custom',status:'unhandled'}),
    doc=>doc.screens[0].liveVariants=true,
    doc=>doc.nodes[0].variant='loading',
    doc=>doc.tweaks[0].variants=['loading'],
    doc=>doc.proposals[0].variant='loading',
  ]){
    const doc=structuredClone(input);
    change(doc);
    assert.throws(()=>validateManifest(doc),/Conflicting .* and .*Keep only/);
  }
});

test('manifest allows legitimate fixtures, filters unhandled states and validates references', () => {
  const doc = validateManifest(fixture());
  assert.equal(doc.nodes[0].height,1800);
  assert.deepEqual(renderSources(doc),['screens/home.html']);
  assert.equal(resolveRender(doc,'home','loading','desktop').context.fixture.status,'loading');
  assert.equal(resolveRender(doc,'home','blocked','desktop'),null);
  assert.equal(resolveRender(doc,'home','default','phone'),null);
  const draft = fixture(); draft.screens.push({id:'draft',name:'Draft',renderer:'react',source:null,devices:['desktop'],variants:[{id:'default',name:'Default',kind:'default',status:'unhandled'}],actions:[]});
  assert.equal(validateManifest(draft).screens[1].source,null);
  for (const mutate of [x=>x.edges[0].to='missing', x=>x.edges[0].action='unknown', x=>x.nodes[0].device='phone', x=>x.screens[0].source='../outside.html', x=>x.screens[0].variants[0].kind='custom', x=>x.screens[0].variants[2].status='bad', x=>x.flows[0].start='missing']) {
    const invalid=fixture(); mutate(invalid); assert.throws(()=>validateManifest(invalid));
  }
});

test('server reads and atomically persists the project, renders fixtures and rejects invalid edits', async t => {
  const root=await mkdtemp(path.join(tmpdir(),'uiloom-model-'));
  await mkdir(path.join(root,'screens'));
  await writeFile(path.join(root,'screens/home.html'),'<!doctype html><html><head><title>Home</title></head><body><script>document.body.dataset.state=window.__UILOOM__.fixture.status</script><p>Real screen</p></body></html>');
  const server=createServer(root);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`, endpoint=origin+'/__uiloom/project';
  assert.equal((await fetch(endpoint)).status,404);
  const put = data => fetch(endpoint,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const created=await put(fixture()); assert.equal(created.status,200); assert.equal((await created.json()).name,'Fieldnotes');
  const saved=await readManifest(root); assert.equal(saved.nodes[0].height,1800);
  const render=await fetch(origin+'/__uiloom/render?screen=home&variant=loading&device=desktop'); assert.equal(render.status,200);
  const html=await render.text(); assert.match(html,/<base href="\/screens\/">/); assert.match(html,/"status":"loading"/); assert.match(html,/\\u003c\/script>/); assert.ok(html.indexOf('window.__UILOOM__=')<html.indexOf('document.body.dataset.state'));
  assert.doesNotMatch(html,/uiloom-preview-freeze/);
  const passive=await (await fetch(origin+'/__uiloom/render?screen=home&variant=loading&device=desktop&__board_preview')).text();
  assert.match(passive,/<style id="uiloom-preview-freeze">/);
  const bridge=passive.match(/<script data-uiloom-preview-bridge>(.*?)<\/script>/s)[1];
  const parent={}, style={media:''}; let receive;
  let contextMenu;
  vm.runInNewContext(bridge,{getComputedStyle:()=>({fontSize:'16px'}),window:{parent,addEventListener:(event,fn)=>{assert.equal(event,'message');receive=fn;}},location:{origin},document:{getElementById:id=>id==='uiloom-preview-freeze'?style:null,addEventListener:(event,fn)=>{assert.equal(event,'contextmenu');contextMenu=fn;}}});
  let contextPrevented=false;contextMenu({preventDefault:()=>{contextPrevented=true}});assert.equal(contextPrevented,true);
  receive({source:{},origin,data:{type:'uiloom:preview-active',active:true}});assert.equal(style.media,'');
  receive({source:parent,origin:'http://other.invalid',data:{type:'uiloom:preview-active',active:true}});assert.equal(style.media,'');
  receive({source:parent,origin,data:{type:'uiloom:preview-active',active:'true'}});assert.equal(style.media,'');
  receive({source:parent,origin,data:{type:'other',active:true}});assert.equal(style.media,'');
  receive({source:parent,origin,data:{type:'uiloom:preview-active',active:true}});assert.equal(style.media,'not all');
  receive({source:parent,origin,data:{type:'uiloom:preview-active',active:false}});assert.equal(style.media,'all');
  assert.equal((await fetch(origin+'/__uiloom/render?screen=home&variant=blocked&device=desktop')).status,404);
  const changed=fixture(); changed.name='Renamed'; changed.nodes[0].x=333;
  changed.edges[0].waypoint={x:500.5,y:-230}; changed.edges[0].routing='orthogonal'; changed.edges[0].routePoints=[{x:700,y:0},{x:700,y:200}]; changed.edges[0].cornerRadius=18;
  assert.equal((await put(changed)).status,200);
  const doc=await (await fetch(endpoint)).json(); assert.equal(doc.name,'Renamed'); assert.equal(doc.nodes[0].x,333);
  assert.deepEqual(doc.edges[0].waypoint,{x:500.5,y:-230}); assert.equal(doc.edges[0].routing,'orthogonal'); assert.deepEqual(doc.edges[0].routePoints,[{x:700,y:0},{x:700,y:200}]); assert.equal(doc.edges[0].cornerRadius,18);
  assert.deepEqual((await readManifest(root)).edges[0].waypoint,{x:500.5,y:-230});
  const malformed=structuredClone(changed); malformed.edges[0].waypoint={x:'500',y:0};
  assert.equal((await put(malformed)).status,400);
  assert.deepEqual((await readManifest(root)).edges[0].waypoint,{x:500.5,y:-230});
  // Restoring a history snapshot without a waypoint restores automatic routing.
  const automatic=structuredClone(changed); delete automatic.edges[0].waypoint; delete automatic.edges[0].routing; delete automatic.edges[0].routePoints; delete automatic.edges[0].cornerRadius;
  assert.equal((await put(automatic)).status,200);
  assert.equal((await readManifest(root)).edges[0].waypoint,undefined); assert.equal((await readManifest(root)).edges[0].routing,undefined); assert.equal((await readManifest(root)).edges[0].routePoints,undefined); assert.equal((await readManifest(root)).edges[0].cornerRadius,undefined);
  assert.equal((await put(changed)).status,200);
  changed.edges[0].to='missing'; assert.equal((await put(changed)).status,400); assert.equal((await readManifest(root)).edges[0].to,'b');
  assert.equal(JSON.parse(await readFile(path.join(root,'uiloom.json'),'utf8')).name,'Renamed');
});


test('optional edge waypoint preserves finite world coordinates and omits null automatic routes', () => {
  const input=fixture(); assert.equal(validateManifest(input).edges[0].waypoint,undefined);
  input.edges[0].waypoint={x:0,y:-123.5}; assert.deepEqual(validateManifest(input).edges[0].waypoint,{x:0,y:-123.5});
  input.edges[0].waypoint=null; assert.equal(validateManifest(input).edges[0].waypoint,undefined);
  for(const value of [{x:Infinity,y:0},{x:1,y:NaN},{x:'1',y:0},{x:1},[],false,{x:1e8,y:0}]) {
    input.edges[0].waypoint=value; assert.throws(()=>validateManifest(input));
  }
});

test('canonical default stays required while named normal default variants are supported', () => {
  const input=fixture(); const s=input.screens[0];
  s.variants.push({id:'normal-with-data',name:'With data',kind:'default',status:'implemented',fixture:{status:'ready'}});
  const validated=validateManifest(input);
  assert.deepEqual(validated.screens[0].variants.filter(v=>v.kind==='default').map(v=>v.id),['default','normal-with-data']);
  assert.equal(resolveRender(validated,'home','normal-with-data','desktop').context.fixture.status,'ready');
  for(const mutate of [
    x=>x.screens[0].variants[0].id='not-canonical',
    x=>x.screens[0].variants[0].kind='custom',
    x=>x.screens[0].variants.at(-1).id='default',
    x=>x.screens[0].variants.at(-1).name='  default  '
  ]) { const invalid=structuredClone(input); mutate(invalid); assert.throws(()=>validateManifest(invalid)); }
});

test('edge routing is optional freeform by default, with explicit orthogonal routes validated', () => {
  const input=fixture(); assert.equal(validateManifest(input).edges[0].routing,undefined);
  for(const style of ['orthogonal','freeform']) { input.edges[0].routing=style; assert.equal(validateManifest(input).edges[0].routing,style); }
  input.edges[0].routing=null; assert.equal(validateManifest(input).edges[0].routing,undefined);
  for(const invalidStyle of ['bezier','horizontal',{},false,7]) { input.edges[0].routing=invalidStyle; assert.throws(()=>validateManifest(input)); }
});

test('orthogonal route points preserve finite turn coordinates with a bounded length', () => {
  const input=fixture(); const edge=input.edges[0];
  edge.routing='orthogonal'; edge.routePoints=[{x:10,y:-20.5},{x:10,y:0}];
  assert.deepEqual(validateManifest(input).edges[0].routePoints,edge.routePoints);
  for(const invalid of [[],Array.from({length:9},()=>({x:0,y:0})),[{x:Infinity,y:0}],[{x:0}],['bad'],false]) { edge.routePoints=invalid; assert.throws(()=>validateManifest(input)); }
  edge.routePoints=[{x:0,y:0}]; edge.routing='freeform'; assert.throws(()=>validateManifest(input));
  delete edge.routing; assert.throws(()=>validateManifest(input));
  edge.routePoints=null; assert.equal(validateManifest(input).edges[0].routePoints,undefined);
});

test('orthogonal route corner radius is optional, finite and bounded while manual freeform stays unchanged', () => {
  const input=fixture(),edge=input.edges[0];
  assert.equal(validateManifest(input).edges[0].cornerRadius,undefined);
  edge.routing='orthogonal';
  for(const radius of [0,18,48]) { edge.cornerRadius=radius; assert.equal(validateManifest(input).edges[0].cornerRadius,radius); }
  for(const invalid of [-1,49,Infinity,NaN,'18',false,{}]) { edge.cornerRadius=invalid; assert.throws(()=>validateManifest(input)); }
  edge.cornerRadius=18;edge.routing='freeform';assert.throws(()=>validateManifest(input));
  delete edge.routing;assert.throws(()=>validateManifest(input));
  edge.cornerRadius=null;assert.equal(validateManifest(input).edges[0].cornerRadius,undefined);
});
const tweakDefinitions = () => [
  {key:'weeklyHours',label:'Weekly hours',type:'number',default:12.5,min:0,max:168,step:.5,screen:'home'},
  {key:'displayName',label:'Display name',type:'string',default:''},
  {key:'reminders',label:'Reminders',type:'boolean',default:true},
  {key:'result',label:'Activity result',type:'select',default:'success',options:[{value:'success',label:'Success'},{value:'error',label:'Error'}]},
  {key:'notify',label:'Receive notification',type:'event',category:'events',screens:['home']}
];
test('optional typed tweak definitions preserve defaults and reject invalid keys, bounds, choices or screen scopes', () => {
  const input=fixture();assert.equal(validateManifest(input).tweaks,undefined);
  input.tweaks=tweakDefinitions();const doc=validateManifest(input);
  assert.deepEqual(doc.tweaks,tweakDefinitions());
  assert.deepEqual(resolveRender(doc,'home','default','desktop').context.tweaks,doc.tweaks);
  for(const mutate of [
    x=>x.tweaks[0].default=169, x=>x.tweaks[0].default='12.5', x=>x.tweaks[0].min=169,
    x=>x.tweaks[0].step=0, x=>x.tweaks[0].step=Infinity, x=>x.tweaks[0].screen='missing',
    x=>x.tweaks[0].key='constructor', x=>x.tweaks[0].key='__proto__', x=>x.tweaks[0].key=x.tweaks[1].key,
    x=>x.tweaks[1].default=false, x=>x.tweaks[1].min=0, x=>x.tweaks[2].default=1,
    x=>x.tweaks[3].default='unknown', x=>x.tweaks[3].options=[], x=>x.tweaks[3].options.push(x.tweaks[3].options[0]),
    x=>x.tweaks[2].options=x.tweaks[3].options, x=>x.tweaks[4].default=0, x=>x.tweaks[4].screens=['missing'], x=>x.tweaks[4].screen='home'
  ]){const invalid=fixture();invalid.tweaks=tweakDefinitions();mutate(invalid);assert.throws(()=>validateManifest(invalid));}
});

test('graph preview exposes only declared validated session tweak values, without mutating project data', async t => {
  const root=await mkdtemp(path.join(tmpdir(),'uiloom-tweaks-'));
  await mkdir(path.join(root,'screens'));await writeFile(path.join(root,'screens/home.html'),'<!doctype html><html><head></head><body>Home</body></html>');
  const input=fixture();input.tweaks=tweakDefinitions();
  const server=createServer(root);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(origin+'/__uiloom/project',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})).status,200);
  const saved=await readManifest(root);assert.deepEqual(saved.tweaks,tweakDefinitions());
  const response=await fetch(origin+'/__uiloom/render?screen=home&variant=default&device=desktop');assert.equal(response.status,200);
  const html=await response.text(),bridge=html.match(/<script data-uiloom-tweak-bridge>(.*?)<\/script>/s)[1];
  const parent={},events=[];let receive;const preview={parent,__UILOOM__:{screen:'home',tweaks:saved.tweaks},addEventListener:(type,fn)=>{assert.equal(type,'message');receive=fn;},dispatchEvent:event=>events.push(event)};
  class CustomEvent { constructor(type,opts){this.type=type;this.detail=opts.detail;} }
  vm.runInNewContext(bridge,{getComputedStyle:()=>({fontSize:'16px'}),window:preview,location:{origin},CustomEvent});
  assert.equal(preview.__UILOOM_TWEAKS__.weeklyHours,12.5);assert.ok(Object.isFrozen(preview.__UILOOM_TWEAKS__));
  const send=(state,source=parent,eventOrigin=origin,type='uiloom:session')=>receive({source,origin:eventOrigin,data:{type,state}});
  send({weeklyHours:30},{},origin);send({weeklyHours:30},parent,'http://elsewhere.invalid');send({weeklyHours:30},parent,origin,'other');
  assert.equal(events.length,0);
  send({weeklyHours:30,displayName:'Fieldnotes',reminders:false,result:'error',extraneous:'ignore'});
  assert.equal(events[0].type,'uiloom:tweaks');assert.equal(events[0].detail.weeklyHours,30);assert.equal(events[0].detail.reminders,false);assert.equal(events[0].detail.extraneous,undefined);
  send({weeklyHours:30,displayName:'Fieldnotes',reminders:false,result:'error'});assert.equal(events.length,1);
  send({weeklyHours:999,displayName:1,reminders:'false',result:'missing'});assert.equal(events.length,1);assert.equal(preview.__UILOOM_TWEAKS__.weeklyHours,30);
  send({});assert.equal(events.length,2);assert.equal(preview.__UILOOM_TWEAKS__.weeklyHours,12.5);assert.equal(preview.__UILOOM_TWEAKS__.displayName,'');
  assert.equal(preview.__UILOOM_TWEAKS__.notify,undefined);
  const trigger=(key,source=parent,eventOrigin=origin)=>receive({source,origin:eventOrigin,data:{type:'uiloom:event',key}});
  trigger('notify',{},origin);trigger('notify',parent,'https://other.invalid');trigger('unknown');assert.equal(events.length,2);
  trigger('notify');trigger('notify');assert.equal(events.length,4);assert.equal(events[2].type,'uiloom:event');assert.equal(events[2].detail.key,'notify');
  preview.__UILOOM__.screen='different';trigger('notify');assert.equal(events.length,4);
  assert.deepEqual(await readManifest(root),saved);
});

test('live and passive previews accept validated simulated device safe-area messages from their same-origin parent', async t => {
  const root=await mkdtemp(path.join(tmpdir(),'uiloom-device-'));
  await mkdir(path.join(root,'screens'));await writeFile(path.join(root,'screens/home.html'),'<!doctype html><html><head></head><body>Home</body></html>');
  const server=createServer(root);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(origin+'/__uiloom/project',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(fixture())})).status,200);
  const url=origin+'/__uiloom/render?screen=home&variant=default&device=desktop';
  const html=await (await fetch(url)).text(), passive=await (await fetch(url+'&__board_preview')).text();
  assert.doesNotMatch(passive,/data-uiloom-device-bridge/);
  const bridge=html.match(/<script data-uiloom-device-bridge>(.*?)<\/script>/s)[1];
  const parent={},events=[],styles=new Map();let receive;const preview={parent,__UILOOM__:{viewport:{width:1440,height:900}},addEventListener:(type,fn)=>{assert.equal(type,'message');receive=fn;},dispatchEvent:event=>events.push(event)};
  class CustomEvent { constructor(type,opts){this.type=type;this.detail=opts.detail;} }
  vm.runInNewContext(bridge,{getComputedStyle:()=>({fontSize:'16px'}),window:preview,location:{origin},CustomEvent,document:{documentElement:{dataset:{},style:{setProperty:(key,value)=>styles.set(key,value),getPropertyValue:key=>styles.get(key)??'',getPropertyPriority:()=>'',removeProperty:key=>styles.delete(key)}}}});
  assert.equal(styles.get('--uiloom-safe-area-top'),'0px');assert.equal(styles.get('--uiloom-safe-area-bottom'),'0px');
  const device={width:1440,height:900,safeArea:{top:59,bottom:34,left:0,right:0},statusBar:true,cutout:'island'};
  const send=(d,source=parent,eventOrigin=origin,type='uiloom:device')=>receive({source,origin:eventOrigin,data:{type,device:d}});
  send(device,{},origin);send(device,parent,'http://other.invalid');send(device,parent,origin,'other');
  send({...device,width:390});send({...device,safeArea:{...device.safeArea,top:-1}});send({...device,safeArea:{...device.safeArea,top:Infinity}});send({...device,safeArea:{...device.safeArea,left:'24'}});send({...device,safeArea:{...device.safeArea,top:257}});send({...device,statusBar:'true'});send({...device,cutout:'unknown'});
  send({...device,browserBar:'top'});send({...device,browserBar:'invalid'});assert.equal(events.length,0);assert.equal(styles.get('--uiloom-safe-area-top'),'0px');
  send(device);assert.equal(events.length,1);assert.equal(events[0].type,'uiloom:device');assert.equal(styles.get('--uiloom-safe-area-top'),'59px');assert.equal(styles.get('--uiloom-safe-area-bottom'),'34px');assert.ok(Object.isFrozen(preview.__UILOOM_DEVICE__.safeArea));
  send(device);assert.equal(events.length,1);
  send({...device,safeArea:{top:0,bottom:0,left:0,right:0},statusBar:false,cutout:'none'});assert.equal(events.length,2);assert.equal(styles.get('--uiloom-safe-area-top'),'0px');
  const web={parent,__UILOOM__:{viewport:{width:1440,height:900},surface:'web'},addEventListener:(type,fn)=>{receive=fn;},dispatchEvent:event=>events.push(event)};
  vm.runInNewContext(bridge,{getComputedStyle:()=>({fontSize:'16px'}),window:web,location:{origin},CustomEvent,document:{documentElement:{dataset:{},style:{setProperty:(key,value)=>styles.set(key,value),getPropertyValue:key=>styles.get(key)??'',getPropertyPriority:()=>'',removeProperty:key=>styles.delete(key)}}}});
  send({...device,browserBar:'bottom',safeArea:{top:0,bottom:48,left:0,right:0}});
  assert.equal(web.__UILOOM_DEVICE__.browserBar,'bottom');assert.equal(styles.get('--uiloom-safe-area-bottom'),'48px');
  send({...device,browserBar:'top',safeArea:{top:48,bottom:0,left:0,right:0}});
  assert.equal(web.__UILOOM_DEVICE__.browserBar,'top');assert.equal(styles.get('--uiloom-safe-area-top'),'48px');
  send({...device,browserBar:'invalid'});assert.equal(web.__UILOOM_DEVICE__.browserBar,'top');
  send({...device,browserBar:'bottom',overlayClearanceTop:59,overlayClearanceBottom:104,overlayObstructionTop:59,overlayObstructionBottom:36});
  assert.equal(styles.get('--uiloom-overlay-clearance-top'),'59px');assert.equal(styles.get('--uiloom-overlay-clearance-bottom'),'104px');
  assert.equal(styles.get('--uiloom-overlay-obstruction-top'),'59px');assert.equal(styles.get('--uiloom-overlay-obstruction-bottom'),'36px');
  assert.equal(web.__UILOOM_DEVICE__.overlayClearanceBottom,104);assert.equal(web.__UILOOM_DEVICE__.overlayObstructionBottom,36);
  for(const invalid of [{overlayClearanceTop:-1},{overlayClearanceBottom:257},{overlayObstructionTop:Infinity},{overlayObstructionBottom:'36'}])send({...device,browserBar:'bottom',...invalid});
  assert.equal(web.__UILOOM_DEVICE__.overlayClearanceBottom,104);assert.equal(web.__UILOOM_DEVICE__.overlayObstructionBottom,36);
  send({...device,browserBar:'bottom'});assert.equal(styles.get('--uiloom-overlay-clearance-bottom'),'0px');assert.equal(styles.get('--uiloom-overlay-obstruction-bottom'),'0px');
  assert.deepEqual(await readManifest(root),validateManifest(fixture()));
});

test('mixed app and web screen surfaces share independent allowed device targets while single-canvas manifests remain valid',()=>{
  const singleCanvas=validateManifest(fixture());assert.equal(singleCanvas.product,undefined);assert.equal(singleCanvas.screens[0].surface,undefined);assert.equal(resolveRender(singleCanvas,'home','default','desktop').context.surface,'web');
  const mobile=fixture();mobile.platform='mobile';assert.equal(resolveRender(validateManifest(mobile),'home','default','desktop').context.surface,'app');
  const input=fixture();input.product='mixed';input.screens[0].surface='app';
  input.devices.push({id:'phone',name:'Phone',width:393,height:852});
  input.screens.push({...structuredClone(input.screens[0]),id:'website',name:'Website',surface:'web',devices:['phone']});
  const mixed=validateManifest(input);assert.equal(mixed.product,'mixed');assert.equal(resolveRender(mixed,'home','default','desktop').context.surface,'app');assert.equal(resolveRender(mixed,'website','default','phone').context.surface,'web');assert.equal(resolveRender(mixed,'website','default','desktop'),null);
  for(const mutate of [x=>delete x.screens[0].surface,x=>x.screens[0].surface='native',x=>x.product='website',x=>x.product='app',x=>x.product='invalid',x=>x.devices.splice(0,1)]){const invalid=structuredClone(input);mutate(invalid);assert.throws(()=>validateManifest(invalid));}
  const app=fixture();app.product='app';assert.equal(resolveRender(validateManifest(app),'home','default','desktop').context.surface,'app');
});

test('only a fixed passive web measurement probe reports bounded dynamic document heights',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'uiloom-document-measure-'));
  await mkdir(path.join(root,'screens'));await writeFile(path.join(root,'screens/home.html'),'<!doctype html><html><head></head><body>Home</body></html>');
  const m=fixture();m.product='mixed';m.screens[0].surface='web';m.screens.push({...structuredClone(m.screens[0]),id:'app',name:'App',surface:'app'});
  const server=createServer(root);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`;assert.equal((await fetch(origin+'/__uiloom/project',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(m)})).status,200);
  const base=origin+'/__uiloom/render?screen=home&variant=default&device=desktop';
  for(const suffix of ['', '&__board_preview','&__board_measure'])assert.doesNotMatch(await(await fetch(base+suffix)).text(),/data-uiloom-document-measure/);
  assert.doesNotMatch(await(await fetch(base.replace('screen=home','screen=app')+'&__board_preview&__board_measure')).text(),/data-uiloom-document-measure/);
  const html=await(await fetch(base+'&__board_preview&__board_measure')).text(),bridge=html.match(/<script data-uiloom-document-measure>(.*?)<\/script>/s)[1];
  let contentHeight=1800,notifyResize,notifyMutation;const messages=[],tasks=[];
  const marker={get scrollHeight(){return contentHeight;},getBoundingClientRect:()=>({top:0,height:contentHeight})};
  const parent={postMessage:(data,target)=>messages.push({data,target})};
  const preview={parent,__UILOOM__:{screen:'home',variant:'default',device:'desktop',surface:'web',viewport:{width:1440,height:900}},innerWidth:1440,innerHeight:900,scrollY:0,addEventListener:()=>{}};
  const document={readyState:'complete',documentElement:{scrollHeight:900},body:{scrollHeight:900,children:[]},scrollingElement:{scrollHeight:900},querySelector:()=>marker,getElementById:()=>null,addEventListener:()=>{}};
  class ResizeObserver{constructor(cb){notifyResize=cb;}observe(){}unobserve(){}}
  class MutationObserver{constructor(cb){notifyMutation=cb;}observe(){}}
  vm.runInNewContext(bridge,{getComputedStyle:()=>({fontSize:'16px'}),window:preview,document,location:{origin},ResizeObserver,MutationObserver,setTimeout:fn=>{tasks.push(fn);return tasks.length;}});
  const flush=()=>{assert.ok(tasks.length);tasks.shift()();};flush();
  assert.equal(messages[0].data.height,1800);assert.equal(messages[0].data.width,1440);assert.equal(messages[0].data.screen,'home');assert.equal(messages[0].target,origin);
  contentHeight=2200;notifyResize();notifyMutation();assert.equal(tasks.length,1);flush();assert.equal(messages[1].data.height,2200);
  contentHeight=200;notifyResize();flush();assert.equal(messages[2].data.height,900);
  notifyMutation();flush();assert.equal(messages.length,3);
  contentHeight=150000;notifyResize();flush();assert.equal(messages[3].data.height,100000);
  preview.innerHeight=1800;contentHeight=300;notifyResize();flush();assert.equal(messages.length,4);
  assert.deepEqual(await readManifest(root),validateManifest(m));
});
const multiBoard = singleCanvas => ({...structuredClone(singleCanvas),nodes:[],edges:[],flows:[],boards:[
  {id:'version-1',name:'Version 1',nodes:structuredClone(singleCanvas.nodes),edges:structuredClone(singleCanvas.edges),flows:structuredClone(singleCanvas.flows)},
  {id:'version-2',name:'Version 2',nodes:[],edges:[],flows:[]}
]});
test('canvas graph IDs and references validate independently, without duplicating the root graph',()=>{
  const old=validateManifest(fixture());assert.equal(old.boards,undefined);
  const draft=multiBoard(old),valid=validateManifest(draft);
  assert.deepEqual(valid.boards[0].nodes,old.nodes);assert.deepEqual(valid.boards[0].edges,old.edges);assert.deepEqual(valid.boards[0].flows,old.flows);assert.deepEqual(valid.nodes,[]);
  const independent=structuredClone(draft);Object.assign(independent.boards[1],{nodes:structuredClone(old.nodes),edges:structuredClone(old.edges),flows:structuredClone(old.flows)});independent.boards[1].nodes[0].x=999;
  const doc=validateManifest(independent);assert.equal(doc.boards[0].nodes[0].x,0);assert.equal(doc.boards[1].nodes[0].x,999);
  assert.equal(resolveRender(doc,'home','loading','desktop').context.screen,'home');
  for(const mutate of [
    x=>x.boards=[],x=>x.nodes=structuredClone(old.nodes),x=>x.boards[1].id=x.boards[0].id,x=>x.boards[1].name=' version 1 ',
    x=>x.boards[1].edges=structuredClone(old.edges),x=>x.boards[1].flows=structuredClone(old.flows),x=>delete x.boards[1].nodes,
    x=>x.boards[0].nodes.push(x.boards[0].nodes[0]),x=>x.boards[0].edges[0].to='cross-canvas'
  ]){const invalid=structuredClone(draft);mutate(invalid);assert.throws(()=>validateManifest(invalid));}
});

test('first explicit canvas migration saves original bytes once and independent edits preserve the other board',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'uiloom-boards-'));await mkdir(path.join(root,'screens'));
  await writeFile(path.join(root,'screens/home.html'),'<!doctype html><html><head></head><body>Home</body></html>');
  const singleCanvas=fixture();singleCanvas.edges[0].routing='orthogonal';singleCanvas.edges[0].routePoints=[{x:400,y:500}];singleCanvas.edges[0].cornerRadius=12;
  const original=JSON.stringify(singleCanvas,null,4)+'\n',manifestFile=path.join(root,'uiloom.json'),backupFile=path.join(root,'uiloom.before-boards.json');await writeFile(manifestFile,original);
  const server=createServer(root);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`,endpoint=origin+'/__uiloom/project';
  const before=await(await fetch(endpoint)).json();assert.equal(before.boards,undefined);assert.equal(await readFile(manifestFile,'utf8'),original);await assert.rejects(readFile(backupFile),{code:'ENOENT'});
  const rev=(await(await fetch(origin+'/__uiloom/updates')).json()).revision;
  const put=doc=>fetch(endpoint,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(doc)});
  const draft=multiBoard(before);const invalid=structuredClone(draft);invalid.nodes=before.nodes;
  assert.equal((await put(invalid)).status,400);assert.equal(await readFile(manifestFile,'utf8'),original);await assert.rejects(readFile(backupFile),{code:'ENOENT'});
  assert.equal((await put(draft)).status,200);assert.equal(await readFile(backupFile,'utf8'),original);
  const migrated=await readManifest(root);assert.deepEqual(migrated.boards[0],draft.boards[0]);assert.deepEqual(migrated.boards[1],draft.boards[1]);
  const update=await(await fetch(origin+'/__uiloom/updates?since='+rev)).json();assert.ok(update.files.includes('uiloom.json'));assert.deepEqual(update.sources,[]);
  const edited=structuredClone(migrated);edited.boards[1].nodes=[{...before.nodes[0],x:888,y:777}];edited.boards[1].name='Version 2 experiment';
  assert.equal((await put(edited)).status,200);const saved=await readManifest(root);assert.deepEqual(saved.boards[0],migrated.boards[0]);assert.equal(saved.boards[1].nodes[0].x,888);assert.equal(await readFile(backupFile,'utf8'),original);
  const rendered=await fetch(origin+'/__uiloom/render?screen=home&variant=default&device=desktop');assert.equal(rendered.status,200);assert.match(await rendered.text(),/Home/);
  const crossBoard=structuredClone(saved);crossBoard.boards[1].edges=[{id:'bad',from:'a',action:'refresh',to:'b'}];assert.equal((await put(crossBoard)).status,400);assert.deepEqual(await readManifest(root),saved);
});

test('live web scroll observation coalesces trusted root and nested scroll deltas without geometry feedback',async t=>{
  const rootPath=await mkdtemp(path.join(tmpdir(),'uiloom-scroll-'));await mkdir(path.join(rootPath,'screens'));await writeFile(path.join(rootPath,'screens/home.html'),'<!doctype html><html><head></head><body>Home</body></html>');
  const m=fixture();m.product='mixed';m.screens[0].surface='web';m.screens.push({...structuredClone(m.screens[0]),id:'app',name:'App',surface:'app'});
  const server=createServer(rootPath);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`;assert.equal((await fetch(origin+'/__uiloom/project',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(m)})).status,200);
  const url=origin+'/__uiloom/render?screen=home&variant=default&device=desktop';
  assert.doesNotMatch(await(await fetch(url+'&__board_preview')).text(),/data-uiloom-scroll-bridge/);
  assert.doesNotMatch(await(await fetch(url.replace('screen=home','screen=app'))).text(),/data-uiloom-scroll-bridge/);
  const html=await(await fetch(url)).text(),bridge=html.match(/<script data-uiloom-scroll-bridge>(.*?)<\/script>/s)[1];
  const messages=[],tasks=[],listeners={},windowListeners={};
  const docRoot={nodeType:1,scrollTop:0,scrollHeight:900,clientHeight:900,isConnected:true},body={nodeType:1,parentElement:docRoot,isConnected:true};
  const nested={nodeType:1,scrollTop:0,scrollHeight:1800,clientHeight:900,parentElement:body,isConnected:true,overflow:'auto'};
  const marker={nodeType:1,scrollTop:0,scrollHeight:1800,clientHeight:1800,parentElement:nested,isConnected:true,overflow:'visible'};
  const parent={postMessage:(data,target)=>messages.push({data,target})};
  const preview={parent,__UILOOM__:{surface:'web'},innerHeight:900,addEventListener:(type,fn)=>windowListeners[type]=fn};
  const document={readyState:'complete',scrollingElement:docRoot,documentElement:docRoot,body,querySelector:()=>marker,addEventListener:(type,fn)=>listeners[type]=fn};
  vm.runInNewContext(bridge,{getComputedStyle:()=>({fontSize:'16px'}),window:preview,document,location:{origin},getComputedStyle:e=>({overflowY:e.overflow??'visible'}),requestAnimationFrame:fn=>{tasks.push(fn);return tasks.length;}});
  const scroll=(target,trusted=true)=>listeners.scroll({target,isTrusted:trusted});const flush=()=>{assert.equal(tasks.length,1);tasks.shift()();};
  nested.scrollTop=100;scroll(nested);flush();assert.equal(messages[0].data.delta,100);assert.equal(messages[0].data.top,100);assert.equal(messages[0].target,origin);
  nested.scrollTop=110;scroll(nested);nested.scrollTop=130;scroll(nested);flush();assert.equal(messages[1].data.delta,30);
  nested.scrollHeight=1900;nested.scrollTop=160;scroll(nested);flush();assert.equal(messages.length,2);
  nested.scrollTop=200;scroll(nested);flush();assert.equal(messages[2].data.delta,40);
  nested.scrollTop=150;scroll(nested,false);assert.equal(tasks.length,0);
  nested.scrollTop=0;scroll(nested);flush();assert.equal(messages[3].data.delta,-200);
  docRoot.scrollHeight=1800;scroll(document);flush();assert.equal(messages[4].data.delta,0);
  docRoot.scrollTop=70;scroll(document);flush();assert.equal(messages[5].data.delta,70);
  assert.deepEqual(await readManifest(rootPath),validateManifest(m));
});

test('status icon tone hint samples live screens and app previews with status chrome',async t=>{
  const rootPath=await mkdtemp(path.join(tmpdir(),'uiloom-status-tone-'));await mkdir(path.join(rootPath,'screens'));await writeFile(path.join(rootPath,'screens/home.html'),'<!doctype html><html><head></head><body>Home</body></html>');
  const m=fixture();m.product='mixed';m.screens[0].surface='web';m.screens.push({...structuredClone(m.screens[0]),id:'app',name:'App',surface:'app'});
  const server=createServer(rootPath);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`;assert.equal((await fetch(origin+'/__uiloom/project',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(m)})).status,200);
  const url=origin+'/__uiloom/render?screen=home&variant=default&device=desktop';
  assert.doesNotMatch(await(await fetch(url+'&__board_preview')).text(),/data-uiloom-status-tone-bridge/);assert.match(await(await fetch(url.replace('screen=home','screen=app'))).text(),/data-uiloom-status-tone-bridge/);
  const html=await(await fetch(url)).text(),bridge=html.match(/<script data-uiloom-status-tone-bridge>(.*?)<\/script>/s)[1];
  const messages=[],tasks=[],listeners={},windowListeners={};
  const transparent={backgroundColor:'transparent',opacity:'1'},section={backgroundColor:'rgb(240, 240, 240)',opacity:'1'},body={backgroundColor:'rgb(255, 255, 255)',opacity:'1'},docRoot={backgroundColor:'transparent',opacity:'1',colorScheme:'light'};
  const parent={postMessage:(data,target)=>messages.push({data,target})};
  const preview={parent,__UILOOM__:{surface:'web',screen:'home',variant:'default',device:'desktop'},innerWidth:1440,innerHeight:900,addEventListener:(type,fn)=>windowListeners[type]=fn};
  const document={readyState:'complete',documentElement:docRoot,body,elementsFromPoint:()=>[transparent,section,body],addEventListener:(type,fn)=>listeners[type]=fn};
  vm.runInNewContext(bridge,{getComputedStyle:()=>({fontSize:'16px'}),window:preview,document,location:{origin},getComputedStyle:e=>e,requestAnimationFrame:fn=>{tasks.push(fn);return tasks.length;}});
  const flush=()=>{assert.equal(tasks.length,1);tasks.shift()();};flush();assert.equal(messages[0].data.tone,'dark');assert.equal(messages[0].data.screen,'home');assert.equal(messages[0].target,origin);
  section.backgroundColor='rgba(0, 0, 0, 0.8)';listeners.scroll();listeners.scroll();flush();assert.equal(messages[1].data.tone,'light');
  section.backgroundColor='rgb(20, 25, 30)';listeners.scroll();flush();assert.equal(messages.length,2);
  section.backgroundColor='rgb(250, 250, 250)';windowListeners['uiloom:tweaks']();flush();assert.equal(messages[2].data.tone,'dark');
  section.backgroundColor='transparent';body.backgroundColor='transparent';docRoot.colorScheme='dark';windowListeners['uiloom:device']();flush();assert.equal(messages[3].data.tone,'light');
  const sampleYs=[];const light={backgroundColor:'rgb(250, 250, 250)',opacity:'1'},dark={backgroundColor:'rgb(15, 20, 25)',opacity:'1'};
  document.elementsFromPoint=(_x,y)=>{sampleYs.push(y);return [y>=100?dark:light];};
  preview.__UILOOM_DEVICE__={safeArea:{top:100},overlayObstructionTop:0};windowListeners['uiloom:device']();flush();
  assert.ok(sampleYs.every(y=>y===112));assert.equal(messages.at(-1).data.tone,'light');assert.equal(messages.length,4);
  sampleYs.length=0;preview.__UILOOM_DEVICE__={safeArea:{top:100},overlayObstructionTop:100};windowListeners['uiloom:device']();flush();
  assert.ok(sampleYs.every(y=>y===28));assert.equal(messages.at(-1).data.tone,'dark');assert.equal(messages.length,5);
  assert.deepEqual(await readManifest(rootPath),validateManifest(m));
});

test('mouse drag simulation is opt-in for live phone/tablet renderers and oversized desktop stays native',async t=>{
  const rootPath=await mkdtemp(path.join(tmpdir(),'uiloom-touch-'));await mkdir(path.join(rootPath,'screens'));await writeFile(path.join(rootPath,'screens/home.html'),'<!doctype html><html><head></head><body>Home</body></html>');
  const m=fixture();m.product='app';m.devices.push({id:'phone',name:'Phone',width:393,height:852},{id:'tablet',name:'Tablet',width:1180,height:820});m.screens[0].devices.push('phone','tablet');
  const server=createServer(rootPath);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`;assert.equal((await fetch(origin+'/__uiloom/project',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(m)})).status,200);
  const base=origin+'/__uiloom/render?screen=home&variant=default&device=';
  assert.doesNotMatch(await(await fetch(base+'phone&__board_preview')).text(),/data-uiloom-touch-bridge/);
  for(const device of m.devices){
    const html=await(await fetch(base+device.id)).text();assert.match(html,/data-uiloom-touch-bridge/);
    const bridge=html.match(/<script data-uiloom-device-bridge>(.*?)<\/script>/s)[1];
    const parent={},events=[];let receive;const preview={parent,__UILOOM__:{viewport:{width:device.width,height:device.height},surface:'app'},addEventListener:(type,fn)=>receive=fn,dispatchEvent:e=>events.push(e)};
    class CustomEvent{constructor(type,opts){this.type=type;this.detail=opts.detail;}}
    vm.runInNewContext(bridge,{getComputedStyle:()=>({fontSize:'16px'}),window:preview,location:{origin},CustomEvent,document:{documentElement:{dataset:{},style:{setProperty:()=>{},getPropertyValue:()=>'',getPropertyPriority:()=>'',removeProperty:()=>{}}}}});
    const d={width:device.width,height:device.height,safeArea:{top:0,bottom:0,left:0,right:0},statusBar:false,cutout:'none',touchSimulation:true};
    assert.equal(preview.__UILOOM_DEVICE__.touchSimulation,false);
    receive({source:parent,origin,data:{type:'uiloom:device',device:{...d,touchSimulation:'true'}}});assert.equal(events.length,0);
    receive({source:{},origin,data:{type:'uiloom:device',device:d}});assert.equal(events.length,0);
    receive({source:parent,origin,data:{type:'uiloom:device',device:d}});assert.equal(preview.__UILOOM_DEVICE__.touchSimulation,device.id!=='desktop');
    receive({source:parent,origin,data:{type:'uiloom:device',device:{...d,touchSimulation:false}}});assert.equal(preview.__UILOOM_DEVICE__.touchSimulation,false);
  }
});

function variantFixture(){
  const m=fixture();m.screens[0].renderer='react';m.screens[0].source='screens/home.jsx';
  m.screens[0].variants.push({id:'alternate-email',name:'Alternate source',kind:'custom',status:'implemented',source:'screens/other.jsx',fixture:{value:'different'}});
  return m;
}
test('same-screen variant whitelist contains only implemented variants of the same effective React source',()=>{
  const m=validateManifest(variantFixture());const initial=resolveRender(m,'home','default','desktop');
  assert.deepEqual(initial.allowedVariants.map(v=>v.id),['default','loading']);
  const alternate=resolveRender(m,'home','alternate-email','desktop');assert.deepEqual(alternate.allowedVariants.map(v=>v.id),['alternate-email']);
  assert.equal(resolveRender(m,'home','blocked','desktop'),null);
  assert.deepEqual(resolveRender(validateManifest(fixture()),'home','default','desktop').allowedVariants,[]);
});
test('live React and opted-in HTML receive validated same-source variants, not passive or legacy HTML', {skip:!existsSync(new URL('../node_modules/esbuild',import.meta.url))},async t=>{
  const rootPath=await mkdtemp(path.join(tmpdir(),'uiloom-live-variants-'));await mkdir(path.join(rootPath,'screens'));
  await writeFile(path.join(rootPath,'screens/home.jsx'),'export default function Home({fixture}){return <p>{fixture.label}</p>}');
  await writeFile(path.join(rootPath,'screens/other.jsx'),'export default function Other(){return <p>Other</p>}');
  await writeFile(path.join(rootPath,'screens/plain.html'),'<!doctype html><p>Plain</p>');
  const m=variantFixture();m.screens.push({...fixture().screens[0],id:'plain',name:'Plain',source:'screens/plain.html'});
  m.screens.push({...fixture().screens[0],id:'motion',name:'Motion',source:'screens/plain.html',liveVariants:true,liveGroup:'motion-app'});
  m.screens.push({...fixture().screens[0],id:'motion-peer',name:'Motion peer',source:'screens/plain.html',liveVariants:true,liveGroup:'motion-app'});
  assert.equal(validateManifest(m).screens.at(-1).liveVariants,true);
  assert.equal(validateManifest(m).screens.at(-1).liveGroup,'motion-app');
  assert.throws(()=>validateManifest({...m,screens:m.screens.map(s=>s.id==='motion'?{...s,liveVariants:'yes'}:s)}),/liveStates/);

  const server=createServer(rootPath);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`;assert.equal((await fetch(origin+'/__uiloom/project',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(m)})).status,200);
  const render=async(screen,variant,suffix='')=>(await fetch(origin+`/__uiloom/render?screen=${screen}&variant=${variant}&device=desktop${suffix}`)).text();
  const context=html=>JSON.parse(html.match(/window\.__UILOOM__=(.*?);<\/script>/s)[1]);
  assert.deepEqual(context(await render('home','default')).allowedVariants.map(v=>v.id),['default','loading']);
  assert.deepEqual(context(await render('home','default')).allowedVariants[1].fixture,{status:'loading',label:'</script>'});
  assert.deepEqual(context(await render('home','alternate-email')).allowedVariants.map(v=>v.id),['alternate-email']);
  assert.equal(context(await render('home','default','&__board_preview')).allowedVariants,undefined);
  assert.equal(context(await render('plain','default')).allowedVariants,undefined);
  const html=await render('motion','default');
  assert.deepEqual(context(html).allowedVariants.map(v=>v.id),['default','loading']);
  assert.deepEqual(context(html).allowedRoutes.map(r=>r.screen),['motion','motion-peer']);
  assert.equal(context(await render('motion','default','&__board_preview')).allowedRoutes,undefined);
  assert.doesNotMatch(await render('motion','default','&__board_preview'),/data-uiloom-variant-bridge/);
  const script=html.match(/<script data-uiloom-variant-bridge>(.*?)<\/script>/s)[1];
  const messages=[],events=[],applied=[];let receive;
  const parent={postMessage:(data,to)=>messages.push({data,to})};
  const win={parent,__UILOOM__:context(html),addEventListener:(type,fn)=>receive=fn,dispatchEvent:e=>events.push(e)};
  class CustomEvent{constructor(type,opts){this.type=type;this.detail=opts.detail;}}
  vm.runInNewContext(script,{window:win,location:{origin},structuredClone,CustomEvent,console});
  const request={type:'uiloom:variant-request',screen:'motion',variant:'loading',device:'desktop',requestId:'r1',fixture:{status:'forged'}};
  receive({source:parent,origin,data:request});assert.equal(messages.length,0);assert.equal(win.__UILOOM__.variant,'default');
  receive({source:parent,origin,data:{...request,screen:'motion-peer',variant:'default',requestId:'peer-without-handler'}});assert.equal(messages.length,0);assert.equal(win.__UILOOM__.screen,'motion');
  win.uiloomApplyVariant=v=>applied.push(v);
  receive({source:{},origin,data:request});receive({source:parent,origin:'https://example.com',data:request});
  receive({source:parent,origin,data:{...request,variant:'blocked'}});receive({source:parent,origin,data:{...request,device:'other'}});
  assert.equal(applied.length,0);
  receive({source:parent,origin,data:request});
  assert.equal(applied.length,1);assert.equal(applied[0].fixture.status,'loading');assert.equal(win.__UILOOM__.variant,'loading');
  assert.equal(messages[0].data.type,'uiloom:variant-ready');assert.equal(messages[0].data.requestId,'r1');assert.equal(events.length,1);
  receive({source:parent,origin,data:{...request,variant:'default',requestId:'r2'}});assert.equal(win.__UILOOM__.variant,'default');assert.equal(messages.length,2);
  receive({source:parent,origin,data:{...request,screen:'plain',variant:'default',requestId:'forged-screen'}});assert.equal(win.__UILOOM__.screen,'motion');assert.equal(messages.length,2);
  receive({source:parent,origin,data:{...request,screen:'motion-peer',variant:'loading',requestId:'peer'}});assert.equal(win.__UILOOM__.screen,'motion-peer');assert.equal(applied.at(-1).fixture.status,'loading');assert.equal(messages.at(-1).data.screen,'motion-peer');

});
function routeEntryFixture(){
  const m=fixture();m.screens[0].actions.push({id:'settings',name:'Open settings'});
  m.screens.push({...structuredClone(m.screens[0]),id:'settings',name:'Settings',source:'screens/settings.html'});
  m.nodes.push({id:'s',screen:'settings',variant:'default',device:'desktop',x:0,y:2000});
  m.edges.push({id:'entry-edge',from:'a',action:'settings',to:'s'});m.flows[0].edges.push('entry-edge');return m;
}
const entryQuery=()=>new URLSearchParams({entryBoard:'version-1',entryFromNode:'a',entryToNode:'s',entryFrom:'home',entryAction:'settings'});
test('transient route entry hint validates only actual board-local cross-screen edges',()=>{
  const m=validateManifest(routeEntryFixture());const destination=resolveRender(m,'settings','default','desktop').context;
  assert.deepEqual(resolveRouteEntry(m,destination,entryQuery()),{fromScreen:'home',action:'settings'});
  for(const [field,value] of [['entryBoard','version-2'],['entryFromNode','b'],['entryToNode','a'],['entryFrom','settings'],['entryAction','refresh']]){const invalid=entryQuery();invalid.set(field,value);assert.equal(resolveRouteEntry(m,destination,invalid),null);}
  const incomplete=entryQuery();incomplete.delete('entryFromNode');assert.equal(resolveRouteEntry(m,destination,incomplete),null);
  assert.equal(resolveRouteEntry(m,{...destination,variant:'loading'},entryQuery()),null);
  assert.equal(resolveRouteEntry(m,{...destination,device:'phone'},entryQuery()),null);
  const blocked=routeEntryFixture();blocked.screens[0].variants[0].status='unhandled';assert.equal(resolveRouteEntry(validateManifest(blocked),destination,entryQuery()),null);
  const sameScreen=entryQuery();sameScreen.set('entryToNode','b');sameScreen.set('entryAction','refresh');assert.equal(resolveRouteEntry(m,resolveRender(m,'home','loading','desktop').context,sameScreen),null);
  const boards=multiBoard(m);const boardDoc=validateManifest(boards);assert.deepEqual(resolveRouteEntry(boardDoc,destination,entryQuery()),{fromScreen:'home',action:'settings'});const cross=entryQuery();cross.set('entryBoard','version-2');assert.equal(resolveRouteEntry(boardDoc,destination,cross),null);
});
test('valid live route entry is exposed before source rendering without persistence or passive animation metadata',async t=>{
  const rootPath=await mkdtemp(path.join(tmpdir(),'uiloom-route-entry-'));await mkdir(path.join(rootPath,'screens'));
  for(const id of ['home','settings'])await writeFile(path.join(rootPath,`screens/${id}.html`),`<!doctype html><html><head></head><body>${id}</body></html>`);
  const m=routeEntryFixture();const server=createServer(rootPath);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`;assert.equal((await fetch(origin+'/__uiloom/project',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(m)})).status,200);
  const base=origin+'/__uiloom/render?screen=settings&variant=default&device=desktop',context=html=>JSON.parse(html.match(/window\.__UILOOM__=(.*?);<\/script>/s)[1]);
  assert.equal(context(await(await fetch(base)).text()).entry,undefined);
  assert.deepEqual(context(await(await fetch(base+'&'+entryQuery())).text()).entry,{fromScreen:'home',action:'settings'});
  assert.equal(context(await(await fetch(base+'&'+entryQuery()+'&__board_preview')).text()).entry,undefined);
  const invalid=entryQuery();invalid.set('entryFromNode','nonexistent');assert.equal(context(await(await fetch(base+'&'+invalid)).text()).entry,undefined);
  assert.deepEqual(await readManifest(rootPath),validateManifest(m));
});

test('design annotations retain a scoped node anchor and bounded DOM target without requiring notes', () => {
  const input=fixture();
  assert.equal(validateManifest(input).annotations,undefined);
  const a={id:'note-example',node:'a',x:.25,y:.8,text:'  Improve heading hierarchy.  ',element:{tag:'h1',selector:'main > h1',text:'Fieldnotes',ancestry:['body','main','h1'],component:'PageHeader',rect:{x:.1,y:.2,width:.5,height:.1}}};
  input.annotations=[a];
  assert.deepEqual(validateManifest(input).annotations,[{...a,text:a.text.trim()}]);
  for(const change of [
    x=>x.x=1.1,x=>x.y=-.1,x=>x.x=NaN,x=>x.node='unknown',x=>x.text=' ',x=>x.text='a'.repeat(2001),x=>x.element.selector='a'.repeat(513),x=>x.element.tag='<>',x=>x.element.ancestry=Array(9).fill('div'),x=>x.element.text='a'.repeat(161),x=>x.element.rect.width=1,x=>x.element.rect.height=0,x=>x.element.rect.x=-.1
  ]){const invalid=structuredClone(input);change(invalid.annotations[0]);assert.throws(()=>validateManifest(invalid))}
  input.annotations.push({...a});assert.throws(()=>validateManifest(input));
  input.annotations=[a];
  const {nodes,edges,flows,annotations,...shared}=input;
  const boards={...shared,nodes:[],edges:[],flows:[],boards:[{id:'board1',name:'Review',nodes,edges,flows,annotations},{id:'board2',name:'New',nodes:[],edges:[],flows:[]}]};
  assert.deepEqual(validateManifest(boards).boards[0].annotations,[{...a,text:a.text.trim()}]);
  assert.equal(validateManifest(boards).boards[1].annotations,undefined);
  assert.throws(()=>validateManifest({...boards,annotations}));
  const orphan=structuredClone(boards);orphan.boards[0].annotations[0].node='removed';assert.throws(()=>validateManifest(orphan));
});


test('selected artboard element tree is bounded and rejects invalid ancestry or geometry',()=>{
  const target={tag:'h1',selector:'main > h1',text:'Heading',ancestry:['body','main','h1'],rect:{x:.2,y:.1,width:.5,height:.1}};
  const tree={truncated:false,rows:[{id:'e1',parent:null,label:'Main heading',target},{id:'e2',parent:'e1',label:'Child',target}]};
  assert.deepEqual(normalizeElementTree(tree),tree);
  assert.equal(normalizeElementTree({...tree,rows:Array(81).fill(tree.rows[0])}),null);
  for(const mutate of [v=>v.rows[0].parent='e2',v=>v.rows[1].id='e1',v=>v.rows[1].target.rect.width=2,v=>v.rows[0].label='a'.repeat(161)]){
    const invalid=structuredClone(tree);mutate(invalid);assert.equal(normalizeElementTree(invalid),null);
  }
});


test('preview theme is a validated screen capability, not a state or device dimension',()=>{
  const raw=fixture();raw.screens[0].themes=['light','dark'];
  const m=validateManifest(raw);
  assert.deepEqual(m.screens[0].themes,['light','dark']);
  assert.equal(resolveRender(m,'home','default','desktop').context.theme,'light');
  const dark=resolveRender(m,'home','default','desktop','dark');
  assert.equal(dark.context.theme,'dark');assert.equal(dark.source,'screens/home.html');
  assert.deepEqual(dark.allowedVariants.map(v=>v.id),['default']);
  assert.deepEqual(dark.allowedThemes,['light','dark']);
  assert.equal(resolveRender(m,'home','default','desktop','purple'),null);
  assert.equal(resolveRender(validateManifest(fixture()),'home','default','desktop','dark').context.theme,undefined);
  raw.screens[0].themes=['light'];assert.equal(resolveRender(validateManifest(raw),'home','default','desktop','dark').context.theme,'light');
  for(const themes of [[],['light','light'],['purple']]){raw.screens[0].themes=themes;assert.throws(()=>validateManifest(raw),/theme/i)}
});

test('canvas device scopes are independent, compatible with legacy boards, and must include placed devices',()=>{const m=fixture();const graph={nodes:m.nodes,edges:m.edges,flows:m.flows};m.devices.push({id:'phone',name:'Phone',width:393,height:852});m.boards=[{id:'first',name:'First',devices:['desktop'],...graph},{id:'second',name:'Second',devices:['phone'],nodes:[],edges:[],flows:[]}];m.nodes=[];m.edges=[];m.flows=[];const doc=validateManifest(m);assert.deepEqual(doc.boards.map(b=>b.devices),[['desktop'],['phone']]);const bad=structuredClone(m);bad.boards[0].devices=['phone'];assert.throws(()=>validateManifest(bad));delete m.boards[0].devices;assert.equal(validateManifest(m).boards[0].devices,undefined);});


test('live groups authorize only compatible implemented shared-source screens',()=>{
  const m=variantFixture(),home=m.screens[0];home.liveGroup='app';
  const make=(id,attrs={})=>({...structuredClone(home),id,name:id,...attrs});
  m.screens.push(make('orders'),make('unrelated',{liveGroup:undefined}),make('different',{source:'screens/different.jsx'}),make('theme',{themes:['dark']}));
  const doc=validateManifest(m),render=resolveRender(doc,'home','default','desktop');
  assert.equal(doc.screens[0].liveGroup,'app');
  assert.deepEqual(render.allowedRoutes.map(r=>r.screen),['home','orders']);
  assert.deepEqual(render.allowedRoutes[1].variants.map(v=>v.id),['default','loading']);
  assert.equal(resolveRender(doc,'unrelated','default','desktop').allowedRoutes,undefined);
  assert.throws(()=>validateManifest({...m,screens:[{...home,liveVariants:false},...m.screens.slice(1)]}),/requires live states/);
});
