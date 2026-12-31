import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {renderManifestReader,validateManifest} from '../src/uiloom-model.mjs';
import {groupView,groupKey,index,projectPaths,resolveAction,flowLabel,restoreGroups,journeyNodes,visibleActions,canEnter} from '../src/viewer/flowGraph.mjs';
import {changeConnection,disconnect,availableActions,changeRoute} from '../src/viewer/flowEdits.mjs';
import {pathGeometry} from '../src/viewer/flowPaths.mjs';
import {curveGraph} from '../src/viewer/curveGraph.mjs';
import {edgeGeometry,artboardBox} from '../src/viewer/graphGeometry.mjs';
import {intersects,previewSet,wireWindow} from '../src/viewer/graphViewport.mjs';

function fixture(){
  const screen = (id,states) => ({
    id,name:id,surface:'app',source:id+'.html',renderer:'html',devices:['phone'],
    states:states.map(([id,kind])=>({id,name:id,kind,status:kind==='blocked'?'unhandled':'implemented'})),
    actions:['pay','retry','edit','help'].map(id=>({id,name:id==='pay'?'Pay  ':id})),
  });
  const edge=(id,from,action,to)=>({id,from,action,to});
  return {
    version:1,name:'Shop',platform:'mobile',devices:[{id:'phone',name:'Phone',width:390,height:844}],
    screens:[screen('order',[['default','default'],['declined','error'],['review','custom'],['denied','blocked']]),
      screen('receipt',[['default','default'],['confirmed','success']])],
    nodes:['declined','ready','review','denied','receipt'].map((id,i)=>({
      id,device:'phone',screen:id==='receipt'?'receipt':'order',state:id==='receipt'?'confirmed':id==='ready'?'default':id,x:i*550,y:10,
    })),
    edges:[
      edge('failed','ready','pay','declined'),edge('retry','declined','retry','ready'),
      {...edge('paid','ready','pay','receipt'),waypoint:{x:1450,y:-100}},
      edge('edit','receipt','edit','ready'),edge('help','review','help','denied'),
      edge('inspect','review','edit','ready'),
    ],
    flows:[{id:'failure',name:'Failure',start:'ready',edges:['failed','retry']},
      {id:'success',name:'Success',start:'ready',edges:['paid','edit']}],
  };
}

test('Play and Prototype resolve the source, trigger and exact scope, never an inferred reverse',()=>{
  const graph=validateManifest(fixture());
  assert.equal(resolveAction(graph,'ready','pay','success').node.id,'receipt');
  assert.equal(resolveAction(graph,'ready','pay','failure').node.id,'declined');
  assert.equal(resolveAction(graph,'ready','pay','removed').status,'outside');
  assert.equal(resolveAction(graph,'receipt','retry',null).status,'missing');
  assert.equal(resolveAction(graph,'review','edit','success').status,'outside');
  assert.equal(resolveAction(graph,'review','edit',null).node.id,'ready');
  assert.equal(resolveAction(graph,'review','help',null).status,'unhandled');
  const result=resolveAction(graph,'ready','pay',null);
  assert.equal(result.status,'ambiguous');
  assert.deepEqual(result.choices.map(e=>e.id),['failed','paid']);
  const other={...graph,edges:graph.edges.filter(e=>e.id!=='failed')};
  assert.equal(resolveAction(other,'ready','pay',null).node.id,'receipt');
  assert.equal(index(other).outgoing.get('ready').length,1);
  assert.equal(index(graph).outgoing.get('ready').length,2);
});

test('folds are confined to a screen and device, two directions retain their exact records',()=>{
  const graph=validateManifest(fixture()),before=structuredClone(graph);
  const key=groupKey(graph.nodes[0]);
  assert.notEqual(key,groupKey({...graph.nodes[0],device:'tablet'}));
  const view=groupView(graph,graph.nodes,new Set([key]));
  assert.deepEqual(view.nodes.map(n=>n.id),['ready','receipt']);
  const pairs=projectPaths(graph.edges,view,'ready',false);
  assert.equal(pairs.length,1);
  assert.equal(pairs[0].reverse,true);
  assert.deepEqual(pairs[0].actions.map(e=>e.id),['paid','edit']);
  const all=groupView(graph,graph.nodes,new Set());
  assert.equal(projectPaths(graph.edges,all,'receipt',true).length,1);
  assert.deepEqual(graph,before);
  const next=disconnect(graph,'edit','success');
  assert.deepEqual(index(next).edges.get('paid'),index(graph).edges.get('paid'));
  assert.equal(resolveAction(next,'receipt','edit','success').status,'missing');
  const rerouted=changeConnection(graph,{from:'ready',to:'review',edgeId:'paid',action:'pay'},'success','unused');
  assert.equal(index(rerouted).edges.get('paid').waypoint,undefined);
  assert.deepEqual(index(rerouted).edges.get('edit'),index(graph).edges.get('edit'));
});

test('large board budgets protect the live and inspected frames and include bent paths',()=>{
  const graph=validateManifest(fixture());
  const nodes=Array.from({length:288},(_,i)=>({...graph.nodes[0],id:String(i),x:i%18*560,y:Math.floor(i/18)*930}));
  const edges=Array.from({length:1550},(_,i)=>({id:'e'+i,from:String(i%288),action:'retry',to:String((i+1+Math.floor(i/288))%288)}));
  const dense={...graph,nodes,edges,flows:[]},bounds={w:1536,h:960};
  const box=n=>artboardBox(dense,n);
  for(const [scale,max] of [[.025,2],[.1,10],[1,22]]){
    const camera={x:-125,y:93,scale},visible=previewSet(nodes,box,camera,bounds,['286','287']);
    assert.ok(visible.size<=max);
    assert.ok(visible.has('286')&&visible.has('287'));
    const w=wireWindow(camera,bounds);
    assert.ok(w.left<=125/scale&&w.right>=1661/scale&&w.top<=-93/scale&&w.bottom>=867/scale);
  }
  const view=groupView(dense,nodes,new Set());
  assert.equal(projectPaths(edges,view,null,false).flatMap(p=>p.actions).length,1550);
  const paths=curveGraph(edges.map(e=>edgeGeometry(dense,e)));
  assert.equal(paths.length,1550);
  const [bent]=curveGraph([edgeGeometry(graph,index(graph).edges.get('paid'))]);
  assert.ok(intersects(bent.bounds,{left:1449,right:1451,top:-102,bottom:-98}));
});

test('preview reads reuse a validated revision, preserving labels and detecting equal-length replacements',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'uiloom-render-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const file=path.join(root,'uiloom.json'),contents=JSON.stringify(fixture());
  const read=renderManifestReader(root);
  await writeFile(file,contents);
  const first=await read();
  assert.strictEqual(await read(),first);
  assert.equal(first.screens[0].actions[0].name,'Pay  ');
  await writeFile(file,contents.replace('Shop','Cart'));
  assert.equal((await read()).name,'Cart');
  await writeFile(file,'{');
  await assert.rejects(read);
  await writeFile(file,contents);
  assert.equal((await read()).name,'Shop');
});

test('automatic paths avoid intermediate artboards and never replace a saved bend',()=>{
  const graph=validateManifest(fixture());
  const view=groupView(graph,graph.nodes,new Set());
  const boxes=view.nodes.map(n=>({id:n.id,...artboardBox(graph,n)}));
  const pair=projectPaths(graph.edges,view,'receipt',true)[0];
  const saved=pathGeometry(graph,pair,'paid',view.representatives,boxes);
  assert.deepEqual(saved.waypoint,{x:1450,y:-100});
  assert.equal(saved.automatic,undefined);
  const reverse=pathGeometry(graph,pair,'edit',view.representatives,boxes);
  assert.equal(reverse.flip,true);
  assert.ok(reverse.automatic.handle.y<boxes[0].y||reverse.automatic.handle.y>boxes[0].y+boxes[0].h);
  assert.equal(reverse.label,'edit');
  assert.equal(index(graph).edges.get('edit').routePoints,undefined);
});

test('scoped additions cannot redirect, rename or escape their owner',()=>{
  const graph=validateManifest(fixture());
  const edge=index(graph).edges.get('paid');
  const edit={from:edge.from,action:edge.action,to:'review'};
  assert.throws(()=>changeConnection(graph,edit,'success','other'),/exact action/);
  assert.throws(()=>changeConnection(graph,{...edit,edgeId:'paid'},'failure','other'),/exact action/);
  assert.throws(()=>changeConnection(graph,{...edit,edgeId:'paid',action:'edit'},'success','other'),/exact action/);
  assert.throws(()=>changeConnection(graph,{...edit,action:'unknown'},null,'other'),/exact action/);
  assert.equal(availableActions(graph,'ready',null).some(a=>a.id==='pay'),false);
  assert.equal(availableActions(graph,'review','success').some(a=>a.id==='edit'),true);
  assert.equal(availableActions(graph,'review',null).some(a=>a.id==='edit'),false);
  assert.equal(canEnter(graph,graph.nodes[0],'missing'),false);
  assert.equal(canEnter(graph,index(graph).nodes.get('review'),'success'),false);
  assert.equal(canEnter(graph,index(graph).nodes.get('review'),null),true);
  const renamed={...graph,flows:graph.flows.map(f=>({...f,name:'Delivery'}))};
  assert.notEqual(...renamed.flows.map(f=>flowLabel(renamed,f)));
  assert.deepEqual(journeyNodes(graph,graph.flows[0]).map(n=>n.id),['ready','declined']);
});

test('folded views retain the exact selected state, all directions and board-local keys',()=>{
  const graph=validateManifest(fixture()),key=groupKey(graph.nodes[0]);
  const folded=restoreGroups(graph,[key,'removed']);
  assert.deepEqual([...folded],[key]);
  const view=groupView(graph,graph.nodes,folded,'review');
  assert.deepEqual(view.nodes.map(n=>n.id),['review','receipt']);
  assert.equal(view.representatives.get('ready'),'review');
  const edges=Array.from({length:31},(_,i)=>({...graph.edges[i<22?2:3],id:'action-'+i}));
  const [bundle]=projectPaths(edges,view,'review',false);
  assert.equal(bundle.actions.length,31);
  assert.equal(bundle.reverse,true);
  assert.equal(visibleActions(graph,edges,'none','review',view,'action-3').length,0);
  assert.equal(visibleActions(graph,edges,'all','review',view).length,31);
  const crowded=[...edges,{...edges[24],id:'incoming',from:'other'}];
  assert.equal(visibleActions(graph,crowded,'auto','review',view).length,31);
  assert.equal(visibleActions(graph,crowded,'selected','review',view,null,'incoming').length,32);
  assert.equal(visibleActions(graph,crowded,'selected','review',view,null,'action-28').length,31);
  assert.equal(visibleActions(graph,edges,'selected','review',view,'action-30')[0].id,'action-30');
});

test('resetting a shared bend requires an owner and keeps the other routes intact',()=>{
  const doc=validateManifest(fixture());
  const graph={...doc,flows:[...doc.flows,{...doc.flows[1],id:'copy'}]};
  const {waypoint,...reset}=index(graph).edges.get('paid');
  assert.throws(()=>changeRoute(graph,reset,'success',undefined,'split'),/which flow/);
  assert.throws(()=>changeRoute(graph,reset,'success','copy','split'),/which flow/);
  const changed=changeRoute(graph,reset,'success','success','split');
  assert.equal(index(changed).edges.get('split').waypoint,undefined);
  assert.deepEqual(index(changed).edges.get('paid').waypoint,waypoint);
  assert.deepEqual(index(changed).flows.get('copy').flow.edges,['paid','edit']);
  assert.deepEqual(index(changed).flows.get('success').flow.edges,['split','edit']);
  assert.equal(index(changeRoute(graph,reset,'success','*','unused')).edges.get('paid').waypoint,undefined);
});
