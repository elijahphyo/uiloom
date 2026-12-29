import React from 'react';
import './mobile.css';
import {Icon,Brand,Avatar} from '../unified/components/FieldnotesUI.jsx';
import FocusChartCard from '../unified/components/FocusChartCard.jsx';
import {Notification,PlanStatus} from './demo-scenarios.jsx';
import {focusSeries} from './focus-sample.mjs';
function ScreenHeader({ title, back, trailing }) { return <header className="screen-header" data-component="ScreenHeader" data-ui="top-bar" aria-label="Top bar">{back && <button className="round back" aria-label="Back" onClick={back}><Icon name="back"/></button>}<span data-ui="screen-title">{title}</span>{trailing}</header>; }
function Row({ icon, title, detail, onClick, children }) {const body=<><span className="row-icon"><Icon name={icon}/></span><span className="row-text"><strong>{title}</strong>{detail&&<span>{detail}</span>}</span></>;return onClick&&!children?<button className="row row-link" data-component="Row" data-ui={'row-'+icon} aria-label={title} onClick={onClick}>{body}<span className="row-action"><Icon name="chevron"/></span></button>:<div className="row" data-component="Row" data-ui={'row-'+icon}>{body}{children}</div>; }
function Toggle({ value, onChange, name }) { return <button data-component="Toggle" data-ui={'toggle-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-')} role="switch" aria-checked={value} aria-label={name} className={'switch '+(value ? 'on' : '')} onClick={() => onChange(!value)}><span/></button>; }
function ActivitySummary({data,update}) {
 const state=data.activityStatus??'ready',loading=state==='loading',error=state==='error',blocked=state==='blocked',partial=state==='partial',empty=state==='empty',success=state==='success';
 const heading=loading?'Refreshing activity':error?'Could not load activity':blocked?'Activity restricted':partial?'Partial activity':empty?'No activity yet':success?'Activity synced':'Recent activity';
 const detail=loading?'Checking your latest focus sessions.':error?'Check your connection and try again.':blocked?'Request workspace access to view focus sessions.':partial?'1 session loaded. Retry missing activity.':empty?'Your focus sessions will appear here.':success?'3 focus sessions today':'2 focus sessions today';
 return <section className={'activity-summary activity-'+state} data-component="ActivitySummary" data-ui="recent-activity" aria-label="Recent activity" aria-live="polite"><span className="activity-icon">{loading?<i className="activity-spinner"/>:<Icon name={blocked?'lock':error||partial?'alert':success?'check':empty?'folder':'clock'} size={17}/>}</span><div><strong>{heading}</strong><small>{detail}</small></div>{!loading&&!blocked&&<button className="activity-refresh" aria-label={error||partial?'Retry activity':'Refresh activity'} title={error||partial?'Retry activity':'Refresh activity'} onClick={()=>update({activityStatus:'loading',...((error||partial)?{activityResult:'success'}:{})})}>{error||partial?'Retry':<Icon name="reset" size={16}/>}</button>}</section>;
}
function Home({ data, navigate, update }) { const hours=data.weeklyHours??12.5, gain=Math.round((hours/11-1)*100); return <div className="screen-body home-screen" data-ui="home-screen">
  <ScreenHeader title={<Brand/>} trailing={<button className="round settings" aria-label="Open Settings" onClick={() => navigate('settings')}><Icon name="settings"/></button>}/>
  <div className="greeting" data-ui="welcome-message"><small>MONDAY · OCT 14</small><h1>Good morning, {data.name.trim().split(' ')[0] || 'friend'}.</h1>{window.__UILOOM__?.tweaks?.some(t=>t.key==='plan')?<PlanStatus data={data}/>:<p>A little progress every day.</p>}<Notification data={data} update={update}/></div>
  <FocusChartCard hours={hours} gain={gain} series={focusSeries}/>
  <h2>Quick actions</h2>
  <div className="actions" data-ui="quick-actions" role="group" aria-label="Quick actions"><button onClick={() => navigate('settings')}><Icon name="settings"/><strong>Settings</strong><Icon name="arrow" size={14}/></button><button onClick={() => navigate('account')}><Icon name="user"/><strong>Account</strong><Icon name="arrow" size={14}/></button></div>
  <ActivitySummary data={data} update={update}/><div className="screen-note" data-ui="reminder-status"><Icon name="bell" size={16}/><span>{data.alerts ? 'Reminders are on' : 'Reminders are off'}</span></div>
  <nav className="screen-nav" data-ui="bottom-navigation" aria-label="Primary navigation"><button className="active-tab" aria-current="page"><Icon name="home"/><span>Home</span></button><button onClick={() => navigate('settings')}><Icon name="settings"/><span>Settings</span></button><button onClick={() => navigate('account')}><Icon name="user"/><span>Account</span></button></nav>
</div>; }
function settingsEntryClass(){
 if(typeof window==='undefined')return 'screen-body settings-screen';
 const context=window.__UILOOM__,params=new URLSearchParams(window.location.search),expected={settings:'home','app-settings':'app-home'}[context?.screen];
 const slide=expected&&context?.entry?.fromScreen===expected&&context.entry.action==='settings'&&!params.has('__board_preview')&&!params.has('__board_measure');
 return 'screen-body settings-screen'+(slide?' fieldnotes-route-enter-left':'');
}
function Settings({ data, update, navigate, goBack }) { return <div className={settingsEntryClass()} data-ui="settings-screen">
  <ScreenHeader title="Settings" back={goBack}/>
  <div className="page-intro" data-ui="settings-intro"><small>PERSONAL WORKSPACE</small><h1>Make it yours.</h1><p>Set the rhythm for your focus time.</p></div>
  <h2>Preferences</h2>
  <div className="list" data-ui="preferences-list" role="group" aria-label="Preferences"><Row icon="bell" title="Reminders" detail="Daily focus notifications"><Toggle name="Reminders" value={data.alerts} onChange={alerts=>update({alerts})}/></Row><Row icon="moon" title="Quiet hours" detail="Pause nonessential alerts"><Toggle name="Quiet hours" value={data.quiet} onChange={quiet=>update({quiet})}/></Row></div>
  <h2>Personal</h2>
  <div className="list" data-ui="personal-settings" role="group" aria-label="Personal settings"><Row icon="user" title="Your account" detail={data.name || 'Add a display name'} onClick={()=>navigate('account')}/></div>
  <div className="state-tip" data-ui="changes-status"><Icon name="check"/><div><strong>Changes apply immediately</strong><p>Reminders and quiet hours stay with this workspace.</p></div></div>
  <button className="primary" onClick={()=>navigate('home')}>Back to Home <Icon name="arrow"/></button>
</div>; }
function Account({ data, update, navigate, goBack, reset }) {
 const {open,trigger,cancel,confirm,dismiss,accept,handleKeys}=reset;
 return <div className="screen-body account-screen" data-ui="account-screen">
 <div className="account-content" data-ui="account-content" inert={open||undefined}>
  <ScreenHeader title="Account" back={goBack}/>
  <div className="profile" data-ui="profile-summary"><Avatar name={data.name} className="avatar"/><h1>{data.name||"Your account"}</h1><p>Personal workspace</p></div>
  <label className="field" data-ui="display-name-field">Display name<input name="displayName" autoComplete="nickname" data-ui="display-name" value={data.name} onChange={e=>update({name:e.target.value})} placeholder="Your name"/></label>
  <label className="field" data-ui="email-field">Email<input type="email" name="email" autoComplete="off" data-ui="email" value="hello@fieldnotes.example" readOnly/></label>
  <div className="account-preferences" data-ui="reset-preferences-section"><h2>Preferences</h2><p>Restore reminder and quiet-hour settings to their defaults.</p></div>
  <button ref={trigger} className="reset-preferences" data-ui="reset-preferences-button" onClick={()=>navigate('open-reset')}><Icon name="reset"/> Reset preferences <Icon name="chevron" size={15}/></button>
  <button className="primary" onClick={()=>navigate('home')}>Done <Icon name="check"/></button>
 </div>
 {open&&<div className="dialog-backdrop" onClick={e=>{if(e.target===e.currentTarget)dismiss();}}><section className="confirmation-dialog" data-ui="reset-confirmation-dialog" role="dialog" aria-modal="true" aria-label="Reset preferences" onKeyDown={handleKeys}>
 <div className="dialog-icon"><Icon name="reset" size={21}/></div><h2>Reset preferences?</h2><p>This turns reminders on and quiet hours off. Your notes and profile stay the same.</p>
 <div className="dialog-actions" data-ui="reset-confirmation-actions"><button ref={cancel} className="dialog-cancel" onClick={dismiss}>Cancel</button><button ref={confirm} className="dialog-confirm" onClick={accept}>Reset</button></div>
 </section></div>}
</div>; }

export {Home, Settings, Account};
