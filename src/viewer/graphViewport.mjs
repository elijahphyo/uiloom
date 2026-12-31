// Quantize the wire viewport. Panning or zooming within a tile can reuse
// the entire SVG. Round outwards, including controls on a tile boundary.
export function wireWindow(camera,bounds){
 const {x,y,scale}=camera;
 const step=2**Math.floor(Math.log2(512/scale));
 return {
  left:Math.floor(-x/scale/step)*step,top:Math.floor(-y/scale/step)*step,
  right:Math.ceil((bounds.w-x)/scale/step)*step,bottom:Math.ceil((bounds.h-y)/scale/step)*step,
 };
}

export function intersects(a,b){
 return a.left<=b.right&&a.top<=b.bottom&&a.right>=b.left&&a.bottom>=b.top;
}

// Keep the actual node shell, geometry and selection target at any scale.
// A fit of a large graph must not boot hundreds of embedded applications.
export function previewSet(nodes,box,camera,bounds,required){
 const ids=new Set(required);
 const {x,y,scale}=camera;
 const ranked=[];
 for(const node of nodes){
  const b=box(node);
  const dx=x+(b.x+b.w/2)*scale-bounds.w/2,dy=y+(b.y+b.h/2)*scale-bounds.h/2;
  const distance=Math.hypot(Math.max(0,Math.abs(dx)-b.w*scale/2),Math.max(0,Math.abs(dy)-b.h*scale/2));
  const overscan=scale>=.18?160:0;
  const outside=Math.abs(dx)>(bounds.w+b.w*scale)/2+overscan||Math.abs(dy)>(bounds.h+b.h*scale)/2+overscan;
  if(!outside)ranked.push({id:node.id,distance});
 }
 ranked.sort((a,b)=>a.distance-b.distance);
 const budget=nodes.length<=24?nodes.length:scale<.08?0:scale<.18?8:20;
 for(const {id} of ranked.slice(0,budget))ids.add(id);
 return ids;
}
