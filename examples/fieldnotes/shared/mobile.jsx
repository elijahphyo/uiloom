import React, {useEffect,useRef} from 'react';
import './mobile.css';
import {Icon,Brand,Avatar} from '../unified/components/FieldnotesUI.jsx';
function ScreenHeader({ title, back, trailing }) { return <header className="screen-header">{back && <button className="round back" aria-label="Back" onClick={back}><Icon name="back"/></button>}<span>{title}</span>{trailing}</header>; }
function Row({ icon, title, detail, onClick, children }) {const body=<><span className="row-icon"><Icon name={icon}/></span><span className="row-text"><strong>{title}</strong>{detail&&<span>{detail}</span>}</span></>;return onClick&&!children?<button className="row row-link" aria-label={title} onClick={onClick}>{body}<span className="row-action"><Icon name="chevron"/></span></button>:<div className="row">{body}{children}</div>; }
function Toggle({ value, onChange, name }) { return <button role="switch" aria-checked={value} aria-label={name} className={'switch '+(value ? 'on' : '')} onClick={() => onChange(!value)}><span/></button>; }
function ActivitySummary({data,update}) {
 const state=data.activityStatus??'ready',loading=state==='loading',error=state==='error',blocked=state==='blocked',partial=state==='partial',empty=state==='empty',success=state==='success';
 const heading=loading?'Refreshing activity':error?'Could not load activity':blocked?'Activity restricted':partial?'Partial activity':empty?'No activity yet':success?'Activity synced':'Recent activity';
 const detail=loading?'Checking your latest focus sessions.':error?'Check your connection and try again.':blocked?'Request workspace access to view focus sessions.':partial?'1 session loaded. Retry missing activity.':empty?'Your focus sessions will appear here.':success?'3 focus sessions today':'2 focus sessions today';
 return <section className={'activity-summary activity-'+state} aria-live="polite"><span className="activity-icon">{loading?<i className="activity-spinner"/>:<Icon name={blocked?'lock':error||partial?'alert':success?'check':empty?'folder':'clock'} size={17}/>}</span><div><strong>{heading}</strong><small>{detail}</small></div>{!loading&&!blocked&&<button className="activity-refresh" aria-label={error||partial?'Retry activity':'Refresh activity'} title={error||partial?'Retry activity':'Refresh activity'} onClick={()=>update({activityStatus:'loading',...((error||partial)?{activityResult:'success'}:{})})}>{error||partial?'Retry':<Icon name="reset" size={16}/>}</button>}</section>;
}
function Home({ data, navigate, update }) { const hours=data.weeklyHours??12.5, gain=Math.round((hours/11-1)*100); return <div className="screen-body home-screen">
  <ScreenHeader title={<Brand/>} trailing={<button className="round settings" aria-label="Open Settings" onClick={() => navigate('settings')}><Icon name="settings"/></button>}/>
  <div className="greeting"><small>MONDAY · OCT 14</small><h1>Good morning, {data.name.trim().split(' ')[0] || 'friend'}.</h1><p>A little progress every day.</p></div>
  <div className="balance"><div><span>FOCUS THIS WEEK</span><Icon name="chart"/></div><strong>{hours} <small>hrs</small></strong><p><span>{gain>0?"↑":gain<0?"↓":"="} {Math.abs(gain)}%</span> {gain>0?"more":gain<0?"less":"change in"} focus this week</p><div className="bars">{[28,48,31,76,56,96,70].map((h,i)=><i key={i} style={{height:(hours>0?h:0)+'%'}}/>)}</div><div className="days">{['M','T','W','T','F','S','S'].map((d,i)=><span key={i}>{d}</span>)}</div></div>
  <h2>Quick actions</h2>
  <div className="actions"><button onClick={() => navigate('settings')}><Icon name="settings"/><strong>Settings</strong><Icon name="arrow" size={14}/></button><button onClick={() => navigate('account')}><Icon name="user"/><strong>Account</strong><Icon name="arrow" size={14}/></button></div>
  <ActivitySummary data={data} update={update}/><div className="screen-note"><Icon name="bell" size={16}/><span>{data.alerts ? 'Reminders are on' : 'Reminders are off'}</span></div>
  <nav className="screen-nav"><button className="active-tab"><Icon name="home"/><span>Home</span></button><button onClick={() => navigate('settings')}><Icon name="settings"/><span>Settings</span></button><button onClick={() => navigate('account')}><Icon name="user"/><span>Account</span></button></nav>
</div>; }
function settingsEntryClass(){
 if(typeof window==='undefined')return 'screen-body settings-screen';
 const context=window.__UILOOM__,params=new URLSearchParams(window.location.search),expected={settings:'home','app-settings':'app-home'}[context?.screen];
 const slide=expected&&context?.entry?.fromScreen===expected&&context.entry.action==='settings'&&!params.has('__board_preview')&&!params.has('__board_measure');
 return 'screen-body settings-screen'+(slide?' fieldnotes-route-enter-left':'');
}
function Settings({ data, update, navigate, goBack }) { return <div className={settingsEntryClass()}>
  <ScreenHeader title="Settings" back={goBack}/>
  <div className="page-intro"><small>PERSONAL WORKSPACE</small><h1>Make it yours.</h1><p>Set the rhythm for your focus time.</p></div>
  <h2>Preferences</h2>
  <div className="list"><Row icon="bell" title="Reminders" detail="Daily focus notifications"><Toggle name="Reminders" value={data.alerts} onChange={alerts=>update({alerts})}/></Row><Row icon="moon" title="Quiet hours" detail="Pause nonessential alerts"><Toggle name="Quiet hours" value={data.quiet} onChange={quiet=>update({quiet})}/></Row></div>
  <h2>Personal</h2>
  <div className="list"><Row icon="user" title="Your account" detail={data.name || 'Add a display name'} onClick={()=>navigate('account')}/></div>
  <div className="state-tip"><Icon name="check"/><div><strong>Changes apply immediately</strong><p>Reminders and quiet hours stay with this workspace.</p></div></div>
  <button className="primary" onClick={()=>navigate('home')}>Back to Home <Icon name="arrow"/></button>
</div>; }
function Account({ data, update, navigate, goBack }) {
 const trigger=useRef(null), cancel=useRef(null), confirm=useRef(null);
 const open=Boolean(data.confirmReset);
 useEffect(()=>{if(open){const id=requestAnimationFrame(()=>cancel.current?.focus({preventScroll:true}));return()=>cancelAnimationFrame(id);}},[open]);
 const close=(reset=false)=>{update(reset?{confirmReset:false,alerts:true,quiet:false}:{confirmReset:false});requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}));};
 const handleKeys=e=>{if(e.key==='Escape'){e.preventDefault();close();}else if(e.key==='Tab'){e.preventDefault();(document.activeElement===cancel.current?confirm.current:cancel.current)?.focus();}};
 return <div className="screen-body account-screen">
 <div className="account-content" inert={open||undefined}>
  <ScreenHeader title="Account" back={goBack}/>
  <div className="profile"><Avatar name={data.name} className="avatar"/><h1>{data.name||"Your account"}</h1><p>Personal workspace</p></div>
  <label className="field">Display name<input value={data.name} onChange={e=>update({name:e.target.value})} placeholder="Your name"/></label>
  <label className="field">Email<input value="hello@fieldnotes.example" readOnly/></label>
  <div className="account-preferences"><h2>Preferences</h2><p>Restore reminder and quiet-hour settings to their defaults.</p></div>
  <button ref={trigger} className="reset-preferences" onClick={()=>update({confirmReset:true})}><Icon name="reset"/> Reset preferences <Icon name="chevron" size={15}/></button>
  <button className="primary" onClick={()=>navigate('home')}>Done <Icon name="check"/></button>
 </div>
 {open&&<div className="dialog-backdrop" onClick={e=>{if(e.target===e.currentTarget)close();}}><section className="confirmation-dialog" role="dialog" aria-modal="true" aria-label="Reset preferences" onKeyDown={handleKeys}>
 <div className="dialog-icon"><Icon name="reset" size={21}/></div><h2>Reset preferences?</h2><p>This restores reminder and quiet-hour defaults in this prototype. Your profile stays unchanged.</p>
 <div className="dialog-actions"><button ref={cancel} className="dialog-cancel" onClick={()=>close()}>Cancel</button><button ref={confirm} className="dialog-confirm" onClick={()=>close(true)}>Reset</button></div>
 </section></div>}
</div>; }

export {Home, Settings, Account};
