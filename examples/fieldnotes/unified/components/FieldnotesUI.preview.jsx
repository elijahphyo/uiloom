import React from 'react';
import {Brand, Avatar, Icon, JournalIllustration} from './FieldnotesUI.jsx';
import '../../shared/platform-examples.css';
export default function Preview(){
  return <div style={{display:'grid',gap:16}}>
    <div style={{display:'flex',alignItems:'center',gap:16}}><Brand/><Avatar name="Maya Chen" className="pf-avatar"/><Icon name="settings" size={24}/></div>
    <div style={{maxWidth:300}}><JournalIllustration color="sage"/></div>
  </div>;
}
