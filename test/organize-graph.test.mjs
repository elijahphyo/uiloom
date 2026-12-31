import test from 'node:test';
import assert from 'node:assert/strict';
import {organizeGraph,connectedNodeGroups} from '../src/viewer/organizeGraph.mjs';
const screen=(id,variants=['default'])=>({id,actions:[],variants:variants.map(v=>({id:v,kind:v==='default'?'default':'custom'}))});
const n=(id,screen,variant,device,x=0,y=0)=>({id,screen,variant,device,x,y});
const measure=n=>({x:n.x-8,y:n.y-(n.variant==='default'?78:102),w:n.device==='wide'?836:409,h:n.device==='wide'?1280:960});
const overlapping=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
const assertClear=(nodes,measure,scope=()=>true)=>{for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++)if(scope(nodes[i])||scope(nodes[j]))assert.equal(overlapping(measure(nodes[i]),measure(nodes[j])),false,`${nodes[i].id} overlaps ${nodes[j].id}`)};
const bounds=boxes=>{const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));return {x,y,w:Math.max(...boxes.map(b=>b.x+b.w))-x,h:Math.max(...boxes.map(b=>b.y+b.h))-y}};
const screenBounds=(nodes,device,id)=>bounds(nodes.filter(n=>n.device===device&&n.screen===id).map(measure));
function assertGroupsClear(nodes){
 const groups=new Map();for(const n of nodes){const key=JSON.stringify([n.device,n.screen]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(measure(n))}
 const boxes=[...groups.values()].map(bounds);
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)assert.equal(overlapping(boxes[i],boxes[j]),false,'screen groups overlap');
}
const fixture=()=>({screens:[screen('alpha',['default','wait','broken','done','variant']),screen('beta'),screen('gamma'),screen('unrelated',['default','alt'])],devices:[{id:'small'},{id:'wide'}],nodes:[n('a','alpha','default','small'),n('aw','alpha','wait','small'),n('ae','alpha','broken','small'),n('as','alpha','done','small'),n('av','alpha','variant','small'),n('b','beta','default','small'),n('c','gamma','default','small'),n('z','unrelated','default','small'),n('za','unrelated','alt','small'),n('wa','alpha','default','wide',700,300),n('wb','beta','default','wide',1700,300)],edges:[{id:'ab',from:'a',to:'b',action:'forward',waypoint:{x:320,y:100}},{id:'ac',from:'a',to:'c',action:'other'},{id:'ba',from:'b',to:'a',action:'return'},{id:'bc',from:'b',to:'c',action:'branch'},{id:'aw',from:'a',to:'aw',action:'refresh'},{id:'wa',from:'aw',to:'ae',action:'failure'},{id:'retry',from:'ae',to:'aw',action:'retry'},{id:'variant-to-beta',from:'as',to:'b',action:'continue'},{id:'wide',from:'wa',to:'wb',action:'forward'}],flows:[{id:'primary',start:'a',edges:['ab','ac','ba','bc','aw','wa','retry']},{id:'wide-flow',start:'wa',edges:['wide']}]});
test('workflow ranks logical screens, keeps all states together and preserves other devices',()=>{
 const m=fixture(),out=organizeGraph(m,['small'],measure,'primary'),by=new Map(out.nodes.map(n=>[n.id,n]));
 const a=screenBounds(out.nodes,'small','alpha'),b=screenBounds(out.nodes,'small','beta'),c=screenBounds(out.nodes,'small','gamma');
 assert.ok(a.x+a.w<b.x&&b.x+b.w<c.x);assert.equal(measure(by.get('a')).x,a.x);assert.equal(measure(by.get('a')).y,a.y);
 assert.deepEqual(by.get('wa'),m.nodes.find(n=>n.id==='wa'));assert.deepEqual(by.get('wb'),m.nodes.find(n=>n.id==='wb'));
 assertClear(out.nodes,measure,n=>n.device==='small');assertGroupsClear(out.nodes);
 assert.notDeepEqual(out.edges[0].waypoint,m.edges[0].waypoint);assert.deepEqual(out,organizeGraph(m,['small'],measure,'primary'));assert.equal(m.nodes[0].x,0);
});
test('All packs separate device lanes with actual shell dimensions and preserves edge identity',()=>{const m=fixture(),out=organizeGraph(m,['small','wide'],measure,'primary');assertClear(out.nodes,measure);const small=out.nodes.filter(n=>n.device==='small').map(measure),wide=out.nodes.filter(n=>n.device==='wide').map(measure);const extent=boxes=>({x:Math.min(...boxes.map(b=>b.x)),y:Math.min(...boxes.map(b=>b.y)),w:Math.max(...boxes.map(b=>b.x+b.w))-Math.min(...boxes.map(b=>b.x)),h:Math.max(...boxes.map(b=>b.y+b.h))-Math.min(...boxes.map(b=>b.y))});assert.equal(overlapping(extent(small),extent(wide)),false);assert.deepEqual(out.edges.map(e=>[e.id,e.from,e.to,e.action]),m.edges.map(e=>[e.id,e.from,e.to,e.action]));assert.deepEqual(out.flows,m.flows);assert.deepEqual(out.screens,m.screens);});
test('empty scope returns unchanged project and a same-translation waypoint stays in place relative to endpoints',()=>{const m=fixture();assert.equal(organizeGraph(m,['missing'],measure),m);const out=organizeGraph({...m,nodes:m.nodes.filter(n=>n.device==='wide'),edges:m.edges.filter(e=>e.id==='wide').map(e=>({...e,waypoint:{x:1150,y:350}}))},['wide'],measure,'wide-flow');assert.ok(Number.isFinite(out.edges[0].waypoint.x));});

import {organizeOrthogonalRoutes,orthogonalGeometry} from '../src/viewer/routeGraph.mjs';
import {curveGraph,translateNodeWithWires} from '../src/viewer/curveGraph.mjs';
test('state variants remain together regardless of recovery cycles or unlinked comparison states',()=>{
 const m=fixture(),out=organizeGraph(m,['small'],measure,'primary');assertGroupsClear(out.nodes);
 assert.deepEqual(out.edges.map(({id,from,to,action})=>({id,from,to,action})),m.edges.map(({id,from,to,action})=>({id,from,to,action})));
 assert.deepEqual(out.flows,m.flows);
});
test('organized routes are orthogonal, action-specific, bounded, and freeform remains curved',()=>{const boxes=[{id:'a',x:0,y:0,w:100,h:150},{id:'b',x:420,y:0,w:100,h:150},{id:'c',x:210,y:10,w:100,h:200}],items=[{id:'ab',from:'a',to:'b',action:'go',kind:'default',x:93,y:40,X:427,Y:40,sourceBox:boxes[0],targetBox:boxes[1]},{id:'ac',from:'a',to:'c',action:'other',kind:'loading',x:93,y:70,X:217,Y:60,sourceBox:boxes[0],targetBox:boxes[2]},{id:'ba',from:'b',to:'a',action:'back',kind:'default',x:513,y:90,X:7,Y:40,sourceBox:boxes[1],targetBox:boxes[0]}];const plan=organizeOrthogonalRoutes(items,boxes,['ab','ac','ba']);assert.equal(plan.routes.size,3);for(const e of items){const routePoints=plan.routes.get(e.id);assert.ok(routePoints.length<=8&&routePoints.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));const routed=orthogonalGeometry({...e,routing:'orthogonal',routePoints});assert.ok(routed.points[1].x>e.x);assert.ok(routed.points.at(-2).x<e.X);assert.ok(routed.points.slice(1).every((p,i)=>p.x===routed.points[i].x||p.y===routed.points[i].y));assert.match(curveGraph([{...e,routing:'orthogonal',routePoints}])[0].path,/H|V/);assert.match(curveGraph([{...e,waypoint:{x:133.7,y:76.3}}])[0].path,/C/);}assert.deepEqual(plan.routes,organizeOrthogonalRoutes(items,boxes,['ab','ac','ba']).routes);assert.equal(organizeOrthogonalRoutes(items,boxes,['ab']).routes.size,1);});

test('single-state screen rows respect connection offsets',()=>{
 const m=fixture(),g={...m,nodes:m.nodes.filter(n=>['a','b'].includes(n.id)),edges:m.edges.filter(e=>e.id==='ab')};
 const out=organizeGraph(g,['small'],measure,'primary',()=>({from:84,to:36})),by=new Map(out.nodes.map(n=>[n.id,n]));
 assert.equal(measure(by.get('a')).y+84,measure(by.get('b')).y+36);
});
test('artboard inventory is distinct, compact, and retains all graph identities',()=>{const m=fixture(),a=organizeGraph(m,['small'],measure,'primary',undefined,'artboard'),w=organizeGraph(m,['small'],measure,'primary');assert.notDeepEqual(a.nodes,w.nodes);assertClear(a.nodes,measure,n=>n.device==='small');assert.deepEqual(a.edges.map(e=>[e.id,e.from,e.to,e.action]),m.edges.map(e=>[e.id,e.from,e.to,e.action]));assert.deepEqual(a.flows,m.flows);assert.deepEqual(a,organizeGraph(m,['small'],measure,'primary',undefined,'artboard'));});
test('rounded organized paths retain endpoints, manual movement translates only incident geometry',()=>{const box={x:0,y:0,w:100,h:100},e={id:'e',from:'a',to:'b',x:100,y:20,X:300,Y:120,sourceBox:box,targetBox:{...box,x:300,y:100},routing:'orthogonal',routePoints:[{x:122,y:20},{x:122,y:70},{x:278,y:70},{x:278,y:120}]};assert.match(orthogonalGeometry({...e,cornerRadius:18}).path,/Q/);assert.doesNotMatch(orthogonalGeometry(e).path,/Q/);assert.deepEqual(orthogonalGeometry({...e,cornerRadius:18}).points,orthogonalGeometry(e).points);const m={nodes:[{id:'a',x:0,y:0},{id:'b',x:300,y:100}],edges:[e,{id:'manual',from:'a',to:'b',waypoint:{x:200,y:50}},{id:'unrelated',from:'b',to:'b',waypoint:{x:0,y:0}}]};const out=translateNodeWithWires(m,'a',100,40);assert.deepEqual(out.edges[1].waypoint,{x:250,y:70});assert.equal(out.edges[0].routePoints[0].x,222);assert.equal(out.edges[0].routePoints[1].y,90);assert.equal(out.edges[2],m.edges[2]);});

test('disconnected states share visual screen groups without inventing navigation',()=>{
 const m=fixture(),small=m.nodes.filter(n=>n.device==='small'),groups=connectedNodeGroups(m,small);
 assert.equal(groups.length,4);assert.equal(groups.find(g=>g.some(n=>n.id==='z')).length,1);assert.equal(groups.find(g=>g.some(n=>n.id==='za')).length,1);
 const out=organizeGraph(m,['small'],measure,'primary');assertGroupsClear(out.nodes);assertClear(out.nodes,measure,n=>n.device==='small');
 assert.deepEqual(out.edges.map(e=>e.id),m.edges.map(e=>e.id));
 assertClear(organizeGraph(m,['small'],measure,'primary',undefined,'artboard').nodes,measure,n=>n.device==='small');
});
test('three named entries converge on one shared destination after the longest real branch without inventing edges',()=>{
 const m={screens:[screen('home',['default','pro','team','comparison']),screen('verify'),screen('exit')],devices:[{id:'small'}],nodes:[n('free','home','default','small'),n('pro','home','pro','small'),n('team','home','team','small'),n('comparison','home','comparison','small'),n('verify','verify','default','small'),n('exit','exit','default','small')],edges:[{id:'f',from:'free',to:'exit',action:'complete'},{id:'p',from:'pro',to:'verify',action:'verify'},{id:'v',from:'verify',to:'exit',action:'complete'},{id:'t',from:'team',to:'exit',action:'complete'},{id:'back',from:'exit',to:'free',action:'restart'}],flows:[{id:'free-flow',start:'free',edges:['f','back']},{id:'pro-flow',start:'pro',edges:['p','v']},{id:'team-flow',start:'team',edges:['t']}]};
 const out=organizeGraph(m,['small'],measure,'pro-flow'),by=new Map(out.nodes.map(n=>[n.id,n]));
 const home=screenBounds(out.nodes,'small','home'),verify=screenBounds(out.nodes,'small','verify'),exit=screenBounds(out.nodes,'small','exit');assert.ok(home.x+home.w<verify.x&&verify.x+verify.w<exit.x);assertGroupsClear(out.nodes);
 assert.equal(connectedNodeGroups(m,m.nodes).length,2);assert.deepEqual(out.flows,m.flows);assert.deepEqual(out.edges,m.edges);assertClear(out.nodes,measure);
});

test('selected journey stays ordered when another journey starts at its later screen',()=>{
 const m=fixture();m.flows.push({id:'secondary',start:'b',edges:['bc']});
 const out=organizeGraph(m,['small'],measure,'primary'),a=screenBounds(out.nodes,'small','alpha'),b=screenBounds(out.nodes,'small','beta'),c=screenBounds(out.nodes,'small','gamma');
 assert.ok(a.x+a.w<b.x&&b.x+b.w<c.x);assertGroupsClear(out.nodes);assert.deepEqual(out.flows,m.flows);
});

import {organizeWithWires} from '../src/viewer/graphGeometry.mjs';
test('workflow organization restores automatic arrows only in the affected device lane',()=>{
 const m=fixture();m.edges[0]={...m.edges[0],routing:'orthogonal',routePoints:[{x:320,y:100}],cornerRadius:18};
 m.edges[m.edges.length-1]={...m.edges.at(-1),waypoint:{x:1150,y:350}};
 const out=organizeWithWires(m,['small'],'primary','workflow');
 assert.deepEqual(out.edges[0],{id:'ab',from:'a',to:'b',action:'forward'});
 assert.deepEqual(out.edges.at(-1),m.edges.at(-1));assert.deepEqual(out.flows,m.flows);
 assert.deepEqual(m.edges[0].routePoints,[{x:320,y:100}]);
});
