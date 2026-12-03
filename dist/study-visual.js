// Instrument illustrations use the same cursor sample as the graph below them.
export function visual(id,model,k,component,x,value){
 const span=model[9]-model[8],level=Math.min(1,Math.max(0,(value-model[8])/span));
 const wire='fill="none" stroke="#91c4ca" stroke-width="2"';
 let scene='',caption='';
 if(id<=2){
  const plate= id===2?'M129 38q7 -22 14 0q7 -22 14 0q7 -22 14 0q7 -22 14 0':'M150 22v32m10 -32v32';
  scene=`<path ${wire} d="M40 38h24l5 -7 8 14 8 -14 8 14 6 -7h${id===2?30:51} M${id===2?185:160} 38h55v24H40V38 M${plate.slice(1)}"/><rect x="266" y="20" width="96" height="26" rx="3" fill="#253d47"/><rect x="269" y="23" height="20" width="${90*level}" fill="#69d9cc"/>`;caption=id===2?'Inductor current':'Capacitor charge';
 }else if(id===31){
  scene=`<path d="M46 49h75l25 -25h100l25 25h61" fill="none" stroke="#d4a06d" stroke-linejoin="round" stroke-width="${3+7*k}"/>`+[46,332].map(cx=>`<circle cx="${cx}" cy="49" r="13" fill="#cdad78"/><circle cx="${cx}" cy="49" r="5" fill="#101b25"/>`).join('');caption='Copper layer · top view';
 }else if(id===26){
  const pos=198+value*60;scene=`<path ${wire} d="M57 12v48m0 -22h15 `+Array.from({length:14},(_,i)=>`L${72+(pos-83)*(i+1)/14} ${i%2?46:30}`).join(' ')+` L${pos} 38"/><circle cx="${pos}" cy="38" r="12" fill="#78e4d3"/>`;caption='Oscillator displacement';
 }else if(id===29){
  const phi=2*Math.PI*k*x/1000;scene=[0,1,2].map(i=>{const a=phi-2*Math.PI*i/3,cx=82+i*104;return `<circle cx="${cx}" cy="37" r="25" ${wire} opacity=".4"/><path d="M${cx} 37l${24*Math.cos(a)} ${-24*Math.sin(a)}" stroke="${['#94eaff','#bd9aff','#ffbd84'][(i-component+3)%3]}" stroke-width="${i===component?3.5:2}"/>`}).join('');caption='Phase A / B / C';
 }else if(id===22){
  const n=Math.round(k);scene=Array.from({length:n},(_,i)=>`<path d="M${66+i*240/(n-1)} 48v-19" ${wire}/><circle cx="${66+i*240/(n-1)}" cy="48" r="3" fill="#73efe1"/>`).join('');caption='Uniform linear array · half-wavelength spacing';
 }else {
  scene=Array.from({length:28},(_,i)=>`<rect x="${35+i*11}" y="23" width="8" height="27" rx="2" fill="${i+.5<=level*28?['#90e6fc','#b9a4f5','#ffc391'][Math.floor(i/10)]:'#363a50'}"/>`).join('');caption='Output level · '+model[2];
 }
 return `<svg viewBox="0 0 390 74" aria-hidden="true">${scene}</svg><small>${caption}</small>`;
}
