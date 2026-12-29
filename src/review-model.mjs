export function noteLabel(note){
  if(note.status==='resolved')return 'Resolved';
  const event=note.thread?.at(-1);
  if(event?.author==='agent')return ({question:'Needs clarification',blocked:'Blocked',verified:'Ready for review'})[event.kind]??'Agent replied';
  return 'Awaiting agent';
}
export function threadEvent(kind,text){
  return {id:crypto.randomUUID(),author:'user',kind,text,at:new Date().toISOString()};
}
export const COMMENT_WORD_LIMIT=100;
export const SINGLE_CANVAS={id:'version-1',name:'Canvas 1'};
export const countCommentWords=value=>value.trim().split(/\s+/u).filter(Boolean).length;
export const proposalFor=(manifest,screen,state)=>(manifest?.proposals??[]).find(p=>p.screen===screen&&p.state===state);
