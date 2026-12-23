import {collections} from './tool-routes.js';
// Inline geometry keeps controls sharp in the web and embedded Android views.
const paths = {
 video:'M3 5h12v14H3z M15 10l6-4v12l-6-4z',
 chevron:'M6 9l6 6 6-6',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 moon:'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z',
 calendar:'M4 5h16v16H4z M4 10h16 M8 3v4m8-4v4M8 14h2m4 0h2M8 17h2',
 today:'M3 12h4l3-9 4 18 3-9h4',
 grid:'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
 insights:'M4 4v16h16M8 15v-4m5 4V5m5 10V9',
 projects:'M6 6h12v12H6z M10 10h4v4h-4z M9 3v3m6-3v3M9 18v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3',
 notes:'M6 3h13v18H6z M4 7h4M4 12h4M4 17h4M11 8h5M11 12h4',
 material:'M3 5q4-2 9 1 5-3 9-1v14q-4-2-9 1-5-3-9-1zM12 6v14',
 software:'M3 4h18v16H3zM7 9l3 3-3 3m6 0h4',
 articles:'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h5',
 workspace:'M3 7h5m4 0h9M3 17h9m4 0h5M8 4h4v6H8zM12 14h4v6h-4z',
 plus:'M5 12h14M12 5v14', arrow:'M6 18 18 6M7 6h11v11', right:'M4 12h16m-6-6 6 6-6 6',
 cloud:'M6 18a4 4 0 0 1-.5-8A6.5 6.5 0 0 1 18 9a4.5 4.5 0 0 1 0 9H6Z',
 check:'M5 12l4.5 4.5L19 7', flame:'M12 21c-7 0-10-7-5-13 0 3 2 4 2 4 3-3 3-7 2-10 10 6 12 19 1 19Z',
 menu:'M3 6h18M3 12h18M3 18h18', close:'M5 5l14 14M19 5 5 19',
};
export function icon(name,size=18){
 return `<svg aria-hidden="true" class="glyph" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
export function shortcuts(portfolio=false){
 return '<div class="quick">'+collections.map(([key,name])=>
   `<a href="#${portfolio&&key==='articles'?'notes':'workspace/'+key}">${icon(key,21)}${name}${icon('arrow',15)}</a>`).join('')+'</div>';
}
export function meter(pct,id='sweep'){
 const ticks=Array.from({length:60},(_,i)=>`<path transform="rotate(${i*6} 80 80)" d="M80 4v${i%5?3:6}" stroke="${i<pct*.6?'var(--cyan)':'var(--line)'}" stroke-width="1.35"/>`).join('');
 return `<div class="meter" role="img" aria-label="${pct}% complete"><svg viewBox="0 0 160 160" aria-hidden="true">
 <defs><linearGradient id="${id}" x1="0" y1="1" x2="1" y2="0"><stop stop-color="var(--violet)"/><stop offset=".68" stop-color="var(--cyan)"/><stop offset="1" stop-color="var(--aqua)"/></linearGradient></defs>
 ${ticks}<g fill="none" stroke-width="9" transform="rotate(-90 80 80)">
 <circle cx="80" cy="80" r="61" stroke="var(--line)"/>
 <circle class="arc" cx="80" cy="80" r="61" stroke="url(#${id})" pathLength="100" stroke-dasharray="${pct} 100" stroke-linecap="${pct?'round':'butt'}"/></g></svg>
 <strong>${pct}<small>%</small></strong></div>`;
}

// Orthographic die, carrier, contact pads and routed signal lines.
export function silicon(){
 const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
 const traces=seq(4,k=>`<g transform="rotate(${90*k})">${seq(13,i=>{
   const x=i*13-78,dx=(i-6)*12,end=230+((i*47+37*k)%110);
   const d=`M${x} -96v-${28+Math.abs(i-6)*3}l${dx} -${Math.abs(dx)}V-${end}`;
   const color=(i+k)%3===1?'#c2a2ff':'#52e9ba';
   return `<path d="${d}" stroke="${color}" opacity=".35" stroke-width="1.1"/><circle cx="${x+dx}" cy="-${end}" r="3.1" fill="#102740" stroke="${color}" opacity=".84"/>`+
    ((i+k)%4===0?`<path class="trace" d="${d}" stroke="${color}" stroke-dasharray="36 268" stroke-width="2.5" filter="url(#bloom)"/>`:'');
 })}</g>`);
 const pads=seq(4,k=>`<g transform="rotate(${90*k})">${seq(17,i=>`<rect x="${i*11-91}" y="-117" width="6.5" height="24" rx="1.2" fill="url(#metal)"/>`)}</g>`);
 const tiles=seq(8,i=>`<g transform="rotate(${90*(i%4)}) translate(${i<4?-53:1} -54)">${seq(6,j=>`<path d="M0 ${j*3}h${(j%3===1?25:38)}" stroke="#66f5ce" opacity=".48" stroke-width="1.4"/>`)}</g>`);
 return `<div class="silicon" aria-hidden="true"><svg viewBox="0 0 560 372" fill="none">
 <defs>
 <linearGradient id="die" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#394975"/><stop offset=".46" stop-color="#0c2732"/><stop offset="1" stop-color="#342376"/></linearGradient>
 <linearGradient id="metal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#24578b"/><stop offset=".3" stop-color="#8bffcf"/><stop offset=".66" stop-color="#497eb2"/><stop offset="1" stop-color="#153556"/></linearGradient>
 <linearGradient id="rim"><stop stop-color="#52ffca"/><stop offset=".6" stop-color="#37b1a2"/><stop offset="1" stop-color="#c399ff"/></linearGradient>
 <filter id="bloom" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="3.2" result="halo"/><feMerge><feMergeNode in="halo"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
 </defs>
 <g fill="none" stroke-width=".8">
 <ellipse class="chip-orbit" cx="280" cy="201" rx="213" ry="116" stroke="var(--violet)" stroke-dasharray="1 7"/>
 <ellipse class="chip-orbit" cx="280" cy="201" rx="232" ry="132" stroke="var(--cyan)" stroke-dasharray="23 175 4 58"/>
 </g>
 <g transform="translate(280 210) scale(1 .56) rotate(45)">
 <rect x="-142" y="-142" width="284" height="284" rx="17" stroke="#457eb2" stroke-dasharray="4 7"/>
 ${traces}
 <rect x="-120" y="-120" width="240" height="240" rx="12" fill="#0a1731" stroke="url(#rim)" stroke-width="2"/>
 <rect x="-115" y="-115" width="230" height="230" rx="10" stroke="#3573b7"/>${pads}
 </g>
 <path d="M140 189v18l140 79 140-79v-18" fill="#152e53" stroke="url(#rim)"/>
 <path d="M280 269v17l140-79v-18" fill="#201c51"/>
 <path d="M142 199l138 78 138-78" stroke="url(#rim)" stroke-width="2" filter="url(#bloom)"/>
 <g transform="translate(280 190) scale(1 .56) rotate(45)">
 <rect x="-101" y="-101" width="202" height="202" rx="8" fill="url(#die)" stroke="url(#rim)" stroke-width="2"/>
 <rect x="-93" y="-93" width="186" height="186" rx="5" stroke="#4776a7"/>
 ${seq(4,i=>`<g transform="rotate(${90*i})">${seq(18,j=>`<rect x="${-86+j*10}" y="-88" width="3" height="9" fill="#80dfff" opacity=".65"/>`)}</g>`)}
 <rect x="-71" y="-71" width="142" height="142" rx="5" fill="#081331" stroke="#537acb"/>
 </g>
 <g class="die-cap">
 <path d="M186 149v10l94 53 94-53v-10" fill="#254998" stroke="#6493fd"/>
 <g transform="translate(280 149) scale(1 .56) rotate(45)">
 <rect x="-67" y="-67" width="134" height="134" rx="4" fill="url(#die)" stroke="url(#rim)" stroke-width="2.2" filter="url(#bloom)"/>
 <rect x="-59" y="-59" width="118" height="118" stroke="#3984c3"/>${tiles}
 <rect x="-34" y="-34" width="68" height="68" fill="#091c3c" stroke="#57d1ff"/>
 <path d="M-21 0h9l6-15L5 16l6-16h10" stroke="#92ffca" stroke-width="3.4" stroke-linejoin="round" filter="url(#bloom)"/>
 </g></g>
 <g stroke="#82d6fc" opacity=".58"><path d="M39 57h16m-8-8v16M505 57h16m-8-8v16M39 314h16m-8-8v16M505 314h16m-8-8v16"/></g>
 </svg></div>`;
}
