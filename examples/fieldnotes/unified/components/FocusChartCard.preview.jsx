import React from 'react';
import FocusChartCard from './FocusChartCard.jsx';
import {focusSeries} from '../../shared/focus-sample.mjs';
import '../../shared/mobile.css';
export default function Preview(){
  return <><style>{'html,body,#root{height:auto;overflow:visible}body,#root{background:transparent}body{min-height:100vh}'}</style><div style={{width:'100%',maxWidth:353,margin:'0 auto'}}><FocusChartCard hours={12.5} gain={Math.round((12.5/11-1)*100)} series={focusSeries}/></div></>;
}
