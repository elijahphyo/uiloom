export function liveGroupKey(screen,source,surface){
  if(!screen?.liveGroup||!(screen.liveVariants??(screen.renderer==='react'))||!source)return null;
  return JSON.stringify([screen.liveGroup,screen.renderer,source,surface,screen.themes??[]]);
}
