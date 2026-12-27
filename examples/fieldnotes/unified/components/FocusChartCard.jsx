import React from 'react';
import {Icon} from './FieldnotesUI.jsx';

// Series uses normalized relative bar heights; hours and gain are the separate weekly totals.
export default function FocusChartCard({hours,gain,series}) {
  const level=percent=>hours>0?percent:0;
  return <div className="balance" data-component="FocusChartCard" role="region" aria-label="Focus this week">
    <div data-ui="focus-heading"><span>FOCUS THIS WEEK</span><Icon name="chart"/></div>
    <strong data-ui="weekly-focus-hours">{hours} <small>hrs</small></strong>
    <p data-ui="focus-comparison"><span>{gain>0?"\u2191":gain<0?"\u2193":"="} {Math.abs(gain)}%</span> {gain>0?"more":gain<0?"less":"change in"} focus this week</p>
    <div className="bars" data-ui="focus-bars" role="group" aria-label="Weekly focus pattern">{series.map(({day,percent})=><i key={day} data-ui={'focus-bar-'+day.toLowerCase()} role="img" aria-label={day+': '+level(percent)+'% of chart scale'} style={{height:level(percent)+'%'}}/>)}</div>
    <div className="days" aria-hidden="true">{series.map(({day,short})=><span key={day}>{short}</span>)}</div>
  </div>;
}
