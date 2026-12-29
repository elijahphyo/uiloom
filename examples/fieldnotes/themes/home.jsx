import React,{useState} from 'react';
import './theme.css';
export default function Home({theme,variant,navigate}){
 const [note,setNote]=useState('Read the field guide');
 const expanded=variant==='details';
 return <main className="theme-home" data-theme={theme} aria-label="Fieldnotes daily focus">
  <header><span className="theme-mark" aria-hidden="true">✳</span><strong>Fieldnotes</strong><span className="theme-date">Today</span></header>
  <p className="theme-kicker">YOUR DAILY FOCUS</p><h1>Make room<br/>for what matters.</h1>
  <section className="theme-summary"><span>Focus this week</span><strong>12.5 <small>hrs</small></strong><div className="theme-bars" role="img" aria-label="Seven days of focus">{[36,52,40,78,64,90,58].map((h,i)=><i key={i} style={{height:h+'%'}}/>)}</div></section>
  <label className="theme-label">Your next task<input name="nextTask" autoComplete="off" value={note} onChange={e=>setNote(e.target.value)}/></label>
  <button onClick={()=>navigate(expanded?'close':'details')}>{expanded?'Close details':'View details'}</button>
  {expanded&&<section className="theme-details"><h2>Make it manageable</h2><p>Start with one focused session and review your progress at the end of the day.</p></section>}
 </main>
}
