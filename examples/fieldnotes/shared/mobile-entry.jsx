import React from 'react';import {Home,Settings,Account} from './mobile.jsx';import {useFieldnotes} from './bridge.jsx';

const screens={home:Home,settings:Settings,account:Account};
export function MobileEntry(props){const state=useFieldnotes(props),Screen=screens[props.screen]??Home;return <Screen {...state}/>;}
