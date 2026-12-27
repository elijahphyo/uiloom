import React from 'react';

import {SCREEN_TYPES,STATE_TYPES} from '../screen-types.mjs';
export {SCREEN_TYPES,STATE_TYPES};

const paths={
  app:'M4 4h16v16H4zM8 8h3v3H8zM13 8h3v3h-3zM8 13h3v3H8zM13 13h3v3h-3z',
  web:'M3 4h18v16H3zM3 9h18M7 6.5h.01M10 6.5h.01M8 14h8m-8 3h5',
  default:'M5 4h14v16H5zM9 8h6m-6 4h6m-6 4h3',
  loading:'M12 3a9 9 0 1 1-9 9m9-9v3M3 12h3',
  empty:'M3 10l3-5h12l3 5v9H3zM3 10h5l2 3h4l2-3h5',
  error:'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM9 9l6 6m0-6-6 6',
  partial:'M12 3a9 9 0 1 1-9 9h9V3Zm3-1v7h7',
  blocked:'M6 10h12v10H6zM8 10V7a4 4 0 0 1 8 0v3M12 14v2',
  success:'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM8 12l3 3 5-6',
  custom:'M4 6h16M4 12h16M4 18h16M9 4v4m6 2v4m-6 2v4',
};
export const stateType=kind=>STATE_TYPES.find(type=>type.id===kind)??STATE_TYPES[0];
function TypeGlyph({type,group,color}){
 return <svg className="ul-type-glyph" data-screen-type={group==='screen'?type.id:undefined} data-state-type={group==='state'?type.id:undefined} viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" style={{color:color??type.color}} aria-hidden="true"><title>{type.name}</title><path d={paths[type.id]}/></svg>;
}
export function ScreenTypeGlyph({surface}){return <TypeGlyph group="screen" type={SCREEN_TYPES.find(type=>type.id===surface)??SCREEN_TYPES[0]}/>}
export function StateTypeGlyph({kind,color}){return <TypeGlyph group="state" type={stateType(kind)} color={color}/>}
