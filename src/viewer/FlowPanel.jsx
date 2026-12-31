import React,{useState} from 'react';
import {availableActions} from './flowEdits.mjs';
import {index,inScope,flowLabel} from './flowGraph.mjs';
import {getDevice,getScreen,title} from './graphGeometry.mjs';

const edgeName=(graph,e)=>getScreen(graph,index(graph).nodes.get(e.from)).actions.find(a=>a.id===e.action)?.name??e.action;

function Page({rows,render,label}){
 const [limit,setLimit]=useState(12);
 return <>{rows.slice(0,limit).map(render)}
  {!rows.length&&<p className="ul-muted">No matching actions.</p>}
  {limit<rows.length&&<button onClick={()=>setLimit(n=>n+24)}>Show more {label} ({rows.length-limit} left)</button>}</>;
}

export function Connections({graph,node,onInspect,onChange,onRemove,onInput,onBrowse,flowId,onExplore}){
 const [query,setQuery]=useState('');
 const {incoming,outgoing,nodes,owners}=index(graph);
 const scoped=e=>inScope(graph,e.id,flowId);
 const out=outgoing.get(node.id)??[],into=incoming.get(node.id)??[];
 const source=out.filter(scoped),target=into.filter(scoped);
 const outside=flowId==null?[]:[...new Set([...out,...into])].filter(e=>!scoped(e));
 const [direction,setDirection]=useState(source.length||!target.length?'from':'to');
 const from=direction==='from',edges=from?source:target;

 const q=query.trim().toLowerCase();
 const matches=name=>name.toLowerCase().includes(q);
 const rows=edges.map(e=>{
  const other=nodes.get(from?e.to:e.from),name=edgeName(graph,e);
  const dest=title(graph,other)+' · '+getDevice(graph,other).name;
  return {e,name,dest,scope:owners.get(e.id)??[]};
 }).filter(({name,dest,scope})=>!q||matches(name+' '+dest+' '+scope.map(f=>flowLabel(graph,f)).join(' ')));
 const free=availableActions(graph,node.id,flowId);
 const inbound=new Map();
 if(!from)for(const e of target){
  const name=getScreen(graph,nodes.get(e.from)).name;
  inbound.set(name,(inbound.get(name)??0)+1);
 }
 return <div className="ul-connection-props ul-connections">
  <h3>Connections</h3>
  <div className="ul-tabs"><button aria-pressed={from} onClick={()=>setDirection('from')}>From here · {source.length}</button>
   <button aria-pressed={!from} onClick={()=>setDirection('to')}>To here · {target.length}</button></div>
  {outside.length>0&&<details><summary>{outside.length} outside this journey</summary>
   <button onClick={onExplore}>Switch to Explore board</button>
   <Page rows={outside} label="other actions" render={e=><p key={e.id}>{title(graph,nodes.get(e.from))} → {title(graph,nodes.get(e.to))} · {edgeName(graph,e)}</p>}/>
  </details>}
  {inbound.size>1&&<details><summary>From {inbound.size} screens</summary>
   {[...inbound].map(([name,count])=><button key={name} onClick={()=>setQuery(name)}>{name} · {count}</button>)}
  </details>}
  <input type="search"  value={query} aria-label="Search connections" placeholder="Action, screen, device or flow" onChange={e=>setQuery(e.target.value)}/>
  <Page key={direction+query} rows={rows} label="connections" render={({name,dest,e,scope})=>{
   const description=name+' to '+dest;
   return <div className="ul-connection-item" key={e.id}>
    <button onClick={()=>onInspect(e.id)}><b>{name}</b><small>{from?'To ':'From '}{dest}</small>
     <small>{scope.length===1?flowLabel(graph,scope[0]):scope.length?scope.length+' flows':'Outside named flows'}</small></button>
    <div>{from&&<button aria-label={'Edit '+description} onClick={()=>onChange(e.action,e.to,e.id)}>Edit</button>}
     <button aria-label={from?'Remove '+description:'Remove action from '+dest+' · '+name} onClick={()=>onRemove(e.id)}>Remove</button></div>
   </div>
  }}/>
  {from?<>{free.length>0&&<><h3>Connect an action</h3>
   <Page key={'actions'+query} rows={free.filter(a=>matches(a.name))} label="actions"
    render={a=><button key={a.id} aria-label={'Connect '+a.name} onClick={()=>onChange(a.id)}>+ {a.name}</button>}/></>}
   <button onClick={onBrowse}>Browse registered states</button></>:<button onClick={onInput}>Connect existing source</button>}
 </div>
}

export function ActionDetails({graph,edge,bundle,onClose,onInspect,onEdit,onRemove,onReset,onFocus}) {
 const [query,setQuery]=useState('');
 const {nodes,owners,edges}=index(graph),from=nodes.get(edge.from),to=nodes.get(edge.to);
 const pair=bundle?.ids.map(id=>edges.get(id)).filter(Boolean)??[edge];
 const exactName=n=>getScreen(graph,n).name+' · '+getScreen(graph,n).variants.find(v=>v.id===n.variant)?.name;
 const ownerNames=e=>owners.get(e.id)?.map(f=>flowLabel(graph,f)).join(', ')||'Outside named flows';
 const direction=e=>bundle?.reverse.has(e.id)?'←':'→';
 const rows=pair.map(e=>({
   e,action:direction(e)+' '+edgeName(graph,e),
   route:exactName(nodes.get(e.from))+' → '+exactName(nodes.get(e.to)),
   detail:getDevice(graph,nodes.get(e.from)).name+' · '+ownerNames(e)
 })).filter(({action,route,detail})=>(action+' '+route+' '+detail).toLowerCase().includes(query.trim().toLowerCase()));
 return <div className="ul-connection-props ul-connections">
  <button onClick={onClose}>← Properties</button>
  {(!bundle||bundle.exact)&&<>
   <h3>{edgeName(graph,edge)}</h3>
   <p>{from.screen===to.screen?'Change state':'Navigate'} · {getDevice(graph,from).name}</p>
   <button onClick={()=>onFocus(from)}>From {exactName(from)}</button>
   <button onClick={()=>onFocus(to)}>To {exactName(to)}</button>
   <h3>Used in</h3><p>{ownerNames(edge)}</p>
   <button onClick={onEdit}>Edit action</button>
   <button onClick={onReset} disabled={!edge.waypoint&&!edge.routing&&!edge.routePoints?.length}>Reset path</button>
   <button onClick={()=>onRemove(edge.id)}>Remove connection</button>
  </>}
  {bundle&&<>
   <h3>{pair.length} actions · → {pair.length-bundle.reverse.size} · ← {bundle.reverse.size}</h3>
   <input type="search" aria-label="Search arrow actions" placeholder="Action, state, device or flow" value={query} onChange={e=>setQuery(e.target.value)}/>
   <Page key={query} rows={rows} label="actions" render={({e,action,route,detail})=>
    <div className="ul-connection-item" key={e.id}>
     <button aria-label={action} aria-description={route+' · '+detail} aria-pressed={bundle.exact&&e.id===edge.id} onClick={()=>onInspect(e.id,{...bundle,exact:true})}>
      <b>{action}</b><small>{route}</small><small>{detail}</small>
     </button>
    </div>}/>
  </>}
 </div>
}
