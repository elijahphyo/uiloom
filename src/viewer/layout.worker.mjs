import {measuredByManifest,organizeWithWires} from './graphGeometry.mjs';

self.onmessage=({data:{graph,heights,scope,flowId,layoutKind}})=>{
 measuredByManifest.set(graph,heights);
 const next=organizeWithWires(graph,scope,flowId,layoutKind);
 const layout={nodes:next.nodes,edges:next.edges};
 const changed=next!==graph && JSON.stringify(layout)!==JSON.stringify({nodes:graph.nodes,edges:graph.edges});
 self.postMessage(changed?layout:null);
};
