import React from 'react';
import mark from '../assets/fieldnotes-mark.svg';
import rituals from '../assets/journal-rituals.svg';
import space from '../assets/journal-space.svg';
import review from '../assets/journal-review.svg';

const paths={
 home:'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
 settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M10 2l-1 3-3 1-3-1-2 4 3 2v2l-3 2 2 4 3-1 3 1 1 3h4l1-3 3-1 3 1 2-4-3-2v-2l3-2-2-4-3 1-3-1-1-3z',
 user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-1a8 8 0 0 1 16 0v1',
 arrow:'M4 12h15m-6-6 6 6-6 6',back:'M20 12H5m6-6-6 6 6 6',chevron:'m9 18 6-6-6-6',
 bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0',
 clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m0 4v5l4 2',
 alert:'M12 8v5m0 3v1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
 moon:'M20.9 13.35A9 9 0 0 1 10.65 3.1a9 9 0 1 0 10.25 10.25z',
 wallet:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm-2 5h20m-6 4h3',
 check:'m5 12 4 4L19 6',reset:'M20 7v5h-5M20 12a8 8 0 1 0-2 5',
 folder:'M3 6h7l2 2h9v12H3z',file:'M6 3h8l4 4v14H6zM14 3v5h4M9 13h6m-6 4h6',
 close:'M6 6l12 12M6 18 18 6', lock:'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4m-4 4v3',
 spark:'M12 2v6m0 8v6M2 12h6m8 0h6m-17-7 4 4m6 6 4 4M5 19l4-4m6-6 4-4',
 chart:'M4 3v18h17M8 16v-5m5 5V7m5 9V4'
};
export function Icon({name,size=20}){const key=({refresh:'reset',error:'alert'})[name]??name;return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[key]??paths.file}/></svg>}
export function Brand(){return <span className="fn-brand pf-brand" data-component="Brand" data-ui="fieldnotes-brand"><img className="fn-brand-mark" src={mark} alt="" width="34" height="34"/>Fieldnotes<span className="fn-brand-dot">.</span></span>}
export function Avatar({name,className=''}){const initials=(name||'Guest').trim().split(/\s+/).slice(0,2).map(word=>word[0]?.toUpperCase()).join('')||'G';return <span className={className} data-component="Avatar" aria-hidden="true">{initials}</span>}
export function JournalIllustration({color}){const art={sage:rituals,peach:space,lavender:review}[color]??rituals;return <div className={'pf-journal-art pf-'+color} data-component="JournalIllustration" aria-hidden="true"><img src={art} alt="" loading="eager"/></div>}
