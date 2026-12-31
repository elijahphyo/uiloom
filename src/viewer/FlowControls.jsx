import React,{useState} from 'react';
import {ChromeSelect} from './WorkspaceControls.jsx';
import {flowLabel,index} from './flowGraph.mjs';
import {title} from './graphGeometry.mjs';
import {availableActions,connectionTarget} from './flowEdits.mjs';

export function ConnectionScope({graph,connection,flowId,onChange}) {
  const {owners,flow,edge}=connectionTarget(graph,connection,flowId);
  if (owners.length<2) {
    const owner=edge ? owners[0] : flow;
    return owner ? <p>Flow · {owner.name} · {owner.edges.length} links · {owner.id}</p> : <p>Explore board · Unassigned</p>;
  }
  const active=owners.find(f=>f.id===flowId);
  return <label>Apply changes to
    <ChromeSelect className="ul-journey-picker" ariaLabel="Apply changes to" value={connection.scope??active?.id??''}
      onChange={e=>onChange({...connection,scope:e.target.value})}>
      {!active&&<option value="" disabled>Choose a flow</option>}
      {owners.filter(f=>!active||active===f).map(f=><option key={f.id} value={f.id}>{flowLabel(graph,f)}</option>)}
      <option value="*">All {owners.length} linked flows</option>
    </ChromeSelect>
  </label>;
}

export function SharedActionForm({graph,edgeId,flowId,onRemove,onRoute,onCancel}) {
  const edge=graph.edges.find(e=>e.id===edgeId);
  const [connection,setConnection]=useState({...edge,edgeId});
  const {owners}=connectionTarget(graph,connection,flowId);
  const scope=connection.scope??owners.find(f=>f.id===flowId)?.id;
  return <>
    <p>This connection is used by {owners.length} flows.</p>
    <ConnectionScope graph={graph} connection={connection} flowId={flowId} onChange={setConnection}/>
    <div className="ul-row">
      <button type="button" onClick={onCancel}>Cancel</button>
      {onRoute?<button type="button" disabled={!scope} onClick={()=>onRoute(scope)}>
        {scope==='*'?'Change all linked paths':'Change path'}
      </button>:<button type="button" className="ul-danger" disabled={!scope}
        onClick={()=>onRemove(edgeId,scope)}>{scope==='*'?'Disconnect all linked flows':'Disconnect flow'}</button>}
    </div>
  </>;
}

export function RemovePreviewForm({graph,node,title,onRemove,onCancel}) {
  const starts=graph.flows.filter(f=>f.start===node.id);
  const choices=graph.nodes.filter(n=>n.id!==node.id&&n.device===node.device);
  const [startsByFlow,setStarts]=useState(new Map());
  const count=[...startsByFlow.values()].filter(value=>value==='').length;
  return <>
    <p>Remove {title(graph,node)}, its design notes and incident connections? Source files stay intact.</p>
    {starts.length>0&&<p>This preview starts {starts.length} {starts.length===1?'flow':'flows'}. Choose what happens to each one.</p>}
    {starts.map(f=><label key={f.id}>{flowLabel(graph,f)}
      <ChromeSelect ariaLabel={'New start for '+flowLabel(graph,f)} value={startsByFlow.get(f.id)??'*'}
        onChange={e=>setStarts(new Map(startsByFlow).set(f.id,e.target.value))}>
        <option disabled value="*">Choose a new start or remove flow</option>
        {choices.map(n=><option key={n.id} value={n.id}>{title(graph,n)}</option>)}
        <option value="">Remove this flow</option>
      </ChromeSelect>
    </label>)}
    <div className="ul-row">
      <button type="button" onClick={onCancel}>Cancel</button>
      <button type="button" className="ul-danger" disabled={startsByFlow.size!==starts.length}
        onClick={()=>onRemove(startsByFlow)}>{count?'Remove preview and '+count+(count===1?' flow':' flows'):'Remove preview'}</button>
    </div>
  </>;
}

export function ConnectionEditor({graph,connection,flowId,onChange,onSave,onCancel,onPlace}) {
  const {edge,owners}=connectionTarget(graph,connection,flowId);
  const {nodes,screens}=index(graph);
  const source=nodes.get(connection.from),target=nodes.get(connection.to);
  const choices=edge?screens.get(source.screen).actions.filter(a=>a.id===edge.action):availableActions(graph,source.id,flowId);
  const scoped=owners.length<2 || !!(connection.scope??flowId);
  const invalid=!scoped||!choices.some(a=>a.id===connection.action);
  const redirect=edge && edge.to!==connection.to;
  const chosen=connection.scope??flowId;
  const summary=n=>screens.get(n.screen).name+' · '+screens.get(n.screen).variants.find(v=>v.id===n.variant)?.name;
  return <>
    <h3>{edge?'Edit action':'Add connection'}</h3>
    <p>From {summary(source)}</p>
    <label>Trigger<ChromeSelect ariaLabel="Trigger" disabled={!!edge} value={connection.action}
      onChange={e=>onChange({...connection,action:e.target.value})}>
      {choices.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
    </ChromeSelect></label>
    {edge&&<p>Current · {summary(nodes.get(edge.to))}</p>}
    <p>Proposed · {target?summary(target):'Select target preview'}</p>
    {owners.length>1&&<p>Shared by {owners.map(f=>flowLabel(graph,f)).join(', ')}</p>}
    <ConnectionScope graph={graph} connection={connection} flowId={flowId} onChange={onChange}/>
    {owners.length>1&&scoped&&<p>{chosen==='*'?'Changes all '+owners.length+' journeys':'Only changes '+chosen}</p>}
    <div className="ul-route-buttons"><button onClick={onSave} disabled={invalid||!target||target.device!==source.device}>{redirect?'Redirect action':'Save connection'}</button>
    <button onClick={onCancel}>Cancel</button>
    {!edge&&<button disabled={invalid} onClick={onPlace}>Place registered target</button>}</div>
  </>;
}
