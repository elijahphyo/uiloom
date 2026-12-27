import React,{useState} from 'react';
import {ChromeSelect} from './WorkspaceControls.jsx';
import {connectionTarget} from './flowEdits.mjs';

export function ConnectionScope({graph,connection,flowId,onChange}) {
  const {owners,flow,edge}=connectionTarget(graph,connection,flowId);
  if (owners.length<2) {
    const owner=edge ? owners[0] : flow;
    return owner ? <p>Flow · {owner.name}</p> : null;
  }
  const active=owners.find(f=>f.id===flowId);
  return <label>Apply changes to
    <ChromeSelect ariaLabel="Apply changes to" value={connection.scope??active?.id??''}
      onChange={e=>onChange({...connection,scope:e.target.value})}>
      {!active&&<option value="" disabled>Choose a flow</option>}
      {owners.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
      <option value="*">All {owners.length} linked flows</option>
    </ChromeSelect>
  </label>;
}

export function DisconnectForm({graph,edgeId,flowId,onRemove,onCancel}) {
  const edge=graph.edges.find(e=>e.id===edgeId);
  const [connection,setConnection]=useState({...edge,edgeId});
  const {owners}=connectionTarget(graph,connection,flowId);
  const scope=connection.scope??owners.find(f=>f.id===flowId)?.id;
  return <>
    <p>This connection is used by {owners.length} flows.</p>
    <ConnectionScope graph={graph} connection={connection} flowId={flowId} onChange={setConnection}/>
    <div className="ul-row">
      <button type="button" onClick={onCancel}>Cancel</button>
      <button type="button" className="ul-danger" disabled={!scope}
        onClick={()=>onRemove(edgeId,scope)}>{scope==='*'?'Disconnect all linked flows':'Disconnect flow'}</button>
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
    {starts.map(f=><label key={f.id}>{f.name}
      <ChromeSelect ariaLabel={'New start for '+f.name} value={startsByFlow.get(f.id)??'*'}
        onChange={e=>setStarts(new Map(startsByFlow).set(f.id,e.target.value))}>
        <option disabled value="*">Choose a new start or remove flow</option>
        {choices.map(n=><option key={n.id} value={n.id}>{title(graph,n)}</option>)}
        <option value="">Remove this flow</option>
      </ChromeSelect>
    </label>)}
    <div className="ul-row">
      <button type="button" onClick={onCancel}>Cancel</button>
      <button type="button" className="ul-danger" disabled={startsByFlow.size!==starts.length}
        onClick={()=>onRemove(startsByFlow)}>{count?'Remove preview and '+count+(count===1?' flow':' flows'):'Remove preview node'}</button>
    </div>
  </>;
}
