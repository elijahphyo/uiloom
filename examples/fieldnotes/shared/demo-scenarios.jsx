import React from 'react';
import './demo-scenarios.css';
export function PlanStatus({data}){
 if(!window.__UILOOM__?.tweaks?.some(t=>t.key==='plan'))return null;
 const plan=data.plan??'free';
 return <div className="fn-plan-status" data-ui="subscription-plan" aria-label="Subscription plan"><span><b>{plan==='free'?'Free':plan==='pro'?'Pro':'Team'}</b><small>{plan==='free'?'Weekly insights available on Pro':plan==='pro'?'Weekly insights enabled':'Weekly insights and shared collections enabled'}</small></span>{plan!=='free'&&<strong data-ui="premium-insights">Insight: {data.weeklyHours}h focused this week</strong>}</div>
}
export function Notification({data,update}){
 const count=data.notificationCount??0;if(!count)return null;
 return <div className="fn-notification" data-ui="notification" role="status"><div><strong>{count===1?'New notification':count+' unread notifications'}</strong><small>Your focus summary is ready.</small></div><button onClick={()=>update({notificationCount:0})}>Mark read</button></div>
}
