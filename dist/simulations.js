import {output,settingFor,companionTraces} from './study-settings.js';
import {network} from './study-network.js';
import {visual} from './study-visual.js';
import {catalog,subjects,choices} from './study-models.js';
const bitsDefault='10110010';
const options=(items)=>items.map(([value,name])=>`<option value="${value}">${name}</option>`).join('');
export function bench(expanded=false){return `<section id="instrument" class="study ${expanded?'wide':''}" aria-label="Interactive simulation lab"><header><span>YJ / STUDY BENCH</span><b>● LIVE</b></header><div class="study-select"><label>Subject<select data-subject>${options(subjects.map((s,i)=>[i,s]))}</select></label><label>Experiment<select data-model></select></label></div><h2 data-name></h2><p data-hint></p><figure><div class="trace-key" data-key></div><svg viewBox="0 0 600 216" role="img" aria-label="Live model response"><defs><pattern id="scope-grid" width="36" height="28" patternUnits="userSpaceOnUse"><path d="M36 0H0V28" fill="none" stroke="#263643"/></pattern></defs><rect x="40" y="12" width="546" height="168" fill="url(#scope-grid)"/><g fill="#9bb6bf" font-size="12"><text x="2" y="23" data-hi></text><text x="2" y="179" data-lo></text><text x="40" y="201">0</text><text x="586" y="201" text-anchor="end" data-end></text></g><path data-extra="0" class="trace-violet" fill="none"/><path data-extra="1" class="trace-amber" fill="none"/><path data-ref fill="none" stroke="#e6ab74" stroke-dasharray="4 5"/><path data-wave fill="none" stroke="#73efe1" stroke-width="2.4"/><line data-guide y1="12" y2="180"/><circle data-halo r="9"/><circle data-point r="4" fill="#fff"/></svg><figcaption data-reading></figcaption></figure><div data-network class="study-network"></div><div class="study-visual" data-scene></div><div data-diagram></div><p class="placement" data-role></p><div class="study-controls"><label><span data-label></span><input aria-label="Primary parameter value" data-exact="knob" type="number"><input data-knob type="range"></label><label><span data-second-label></span><input aria-label="Secondary parameter value" data-exact="second" type="number"><input data-second type="range"></label><label data-cap-wrap>Capacitance (µF)<input data-cap type="number" min=".1" max="47" step="any" value="1"></label><label data-part-wrap>Component / configuration<select data-part></select></label><label data-bits-wrap>Input bits (1–16)<input data-bits maxlength="16" value="${bitsDefault}" pattern="[01]{1,16}"><small data-error role="status"></small></label>${expanded?'<label>Measurement cursor<input data-probe type="range" min="0" max="100" value="50"></label><label class="compare"><input type="checkbox" data-compare checked> Show reference trace</label><button data-sweep>Play measurement sweep</button><button data-reset>Reset experiment</button>':'<a class="button" data-open>Open full study ↗</a>'}</div></section>`}
export function mountBench(initial=0){
 const root=document.querySelector('#instrument');if(!root)return;
 const q=s=>root.querySelector('[data-'+s+']'),subject=q('subject'),pick=q('model'),knob=q('knob'),bits=q('bits'),part=q('part');
 let id=catalog[initial]?.id??0,pattern=bitsDefault;
 let cursor=50,sweep=0;
 function stop(){cancelAnimationFrame(sweep);sweep=0;if(q('sweep'))q('sweep').textContent='Play measurement sweep'}
 function draw(){
 const strip=q('diagram');strip.replaceChildren();
 if(id>=14&&id<=16){strip.className='bit-strip';for(const [i,digit] of [...pattern].entries()){const cell=document.createElement('button');cell.textContent=digit;cell.type='button';cell.setAttribute('aria-label','Flip bit '+(i+1));cell.dataset.high=digit;cell.onclick=()=>{pattern=pattern.slice(0,i)+(digit==='1'?'0':'1')+pattern.slice(i+1);bits.value=pattern;q('error').textContent='';draw();strip.children[i]?.focus()};strip.append(cell)}}
 else if(id<=1){strip.className='network';strip.textContent=(id===0?'5 V step':'Discharge')+'  ──  R '+knob.value+' kΩ  ──  C '+Number(q('cap').value)+' µF   ·   τ = '+(+knob.value*Number(q('cap').value)).toFixed(2)+' ms'}
 else {strip.className='';}

 const m=catalog[id].model,k=+knob.value,probe=+(q('probe')?.value??cursor)/100,digital=id>=14&&id<=16,end=digital?pattern.length:m[7];

 const secondary=+q('second').value,cap=q('cap').validity.valid&&+q('cap').value>0?+q('cap').value:1,configuration=+part.value;
 const response=x=>output(id,x,k,configuration,pattern,secondary,cap);
 const others=companionTraces(id,k,secondary,id===0?cap:configuration);
 const baselineK=(id===4||id===5)?filterResistance(m[6]):m[6];
 const reference=x=>id===32?Math.exp(-secondary*x):output(id,x,baselineK,0,bitsDefault,settingFor(id)[3],1);
 const curves=[response,...others.map(([,fn])=>fn)];if(q('compare')?.checked)curves.push(reference);
 // Keep the voltage / amplitude scale stable when changing a source's amplitude.
 const amplitudeBound=({0:12,1:12,14:2,15:2,16:2,21:4,23:2,24:2.8,29:350})[id];
 let high=amplitudeBound??m[9],low=amplitudeBound&&m[8]<0?-amplitudeBound:m[8];
 for(const fn of curves)for(let i=0;i<=1000;i++){const v=fn(end*i/1000);low=Math.min(low,v);high=Math.max(high,v)}
 const y=v=>180-168*(v-low)/(high-low);
 for(const field of root.querySelectorAll('[data-exact]')){
  const slider=q(field.dataset.exact);
  const name=field.dataset.exact==='second'?settingFor(id)[0]:(id<=1||id===4||id===5?'Resistance (kΩ)':m[3]);field.setAttribute('aria-label',name+' value');slider.setAttribute('aria-label',name+' slider');field.min=slider.min;field.max=slider.max;field.step=slider.step;
  if(document.activeElement!==field)field.value=slider.value;
 }
 q('role').textContent=settingFor(id)[5];
 q('second-label').textContent=settingFor(id)[0]+' · '+secondary;
 const names=[id===29?'Phase '+'ABC'[configuration]:m[2],...others.map(([name])=>name)];
 q('key').innerHTML=names.map((name,i)=>'<span class="ch'+i+'">'+name+'</span>').join('')+(q('compare')?.checked?'<span class="baseline">'+(id===32?'Exact solution':'Default')+'</span>':'');

 const path=fn=>Array.from({length:1001},(_,i)=>(i?'L':'M')+(40+546*i/1000).toFixed(1)+' '+y(fn(end*i/1000)).toFixed(2)).join(' ');
 q('wave').setAttribute('d',path(response));q('ref').setAttribute('d',q('compare')?.checked?path(reference):'');
 root.querySelectorAll('[data-extra]').forEach((el,i)=>el.setAttribute('d',others[i]?path(others[i][1]):''));
 for(const attr of ['x1','x2'])q('guide').setAttribute(attr,40+546*probe);
 q('halo').setAttribute('cx',40+546*probe);q('halo').setAttribute('cy',y(response(end*probe)));
 q('scene').innerHTML=visual(id,[...m.slice(0,8),low,high],k,+part.value,end*probe,response(end*probe));q('point').setAttribute('cx',40+546*probe);q('point').setAttribute('cy',y(response(end*probe)));
 q('reading').textContent=m[1]+'  '+(end*probe).toFixed(2)+'   /   '+m[2]+'  '+response(end*probe).toFixed(3);
 q('label').textContent=(id<=1||id===4||id===5?'Resistance (kΩ)':m[3])+' · '+k;
 if(q('open'))q('open').href='#lab/'+id+'?'+new URLSearchParams({value:k,part:+part.value,bits:pattern,b:secondary,c:cap});q('hi').textContent=+high.toPrecision(3);q('lo').textContent=+low.toPrecision(3);q('end').textContent=end+' '+m[1];
 }
 const filterResistance=cutoff=>+(1000/(2*Math.PI*10*cutoff)).toFixed(3);
 function select(){stop();cursor=50;id=+pick.value;const entry=catalog[id],m=entry.model;knob.min=m[4];knob.max=m[5];knob.step=/cycles|harmonics|bits|Elements/.test(m[3])?1:(m[5]-m[4]>=20?1:.01);knob.value=m[6];if(id===4||id===5){knob.min=.1;knob.max=30;knob.step=.001;knob.value=filterResistance(m[6])}
 const [label,min,max,initial,step]=settingFor(id);Object.assign(q('second'),{min,max,step,value:initial});q('cap-wrap').hidden=id>1;q('cap').value=1;q('network').innerHTML=network(id);q('scene').hidden=!!q('network').innerHTML;
 bits.value=pattern=bitsDefault;q('error').textContent='';const parts=id<=1?[...choices(id),'Custom capacitor']:(id===4||id===5)?['Low-pass · output across C','High-pass · output across R']:choices(id);part.innerHTML=options(parts.map((v,i)=>[i,v]));if(id===5)part.value='1';q('part-wrap').hidden=!parts.length;q('bits-wrap').hidden=id<14||id>16;q('name').textContent=m[0];q('hint').textContent=entry.hint;if(q('open'))q('open').href='#lab/'+id;if(q('probe'))q('probe').value=50;if(q('compare')){q('compare').checked=true;q('compare').parentNode.lastChild.textContent=id===32?' Exact solution':' Default settings (dashed)'}draw()}
 function group(id){const list=catalog.filter(e=>e.subject===+subject.value);pick.innerHTML=options(list.map(e=>[e.id,e.model[0]]));pick.value=list.some(e=>e.id===id)?id:list[0].id;select()}
 const plot=root.querySelector('figure svg');
 function measure(event){const bounds=plot.getBoundingClientRect();cursor=Math.round(100*Math.max(0,Math.min(1,((event.clientX-bounds.left)/bounds.width*600-40)/546)));if(q('probe'))q('probe').value=cursor;draw()}
 plot.onpointerdown=event=>{stop();plot.setPointerCapture(event.pointerId);measure(event)};plot.onpointermove=event=>{if(plot.hasPointerCapture(event.pointerId))measure(event)};
 subject.value=catalog[id].subject;group(id);subject.onchange=()=>group();pick.onchange=select;knob.oninput=draw;part.onchange=()=>{
 if(id===4||id===5){const r=knob.value,c=q('second').value;pick.value=+part.value===1?5:4;select();knob.value=r;q('second').value=c}
 if(id<=1){if(+part.value<3)q('cap').value=[1,2.2,4.7][+part.value];else q('cap').focus()}draw()};
 for(const field of root.querySelectorAll('[data-exact]')){
  const slider=q(field.dataset.exact);
  field.oninput=()=>{if(field.value!==''&&field.validity.valid){slider.value=field.value;draw()}};
  field.onblur=()=>{field.value=slider.value};
 }
 q('second').oninput=draw;q('cap').oninput=()=>{if(q('cap').value&&q('cap').validity.valid){const preset=[1,2.2,4.7].indexOf(+q('cap').value);part.value=preset<0?3:preset;draw()}};
 q('cap').onchange=()=>{if(!q('cap').value||!q('cap').validity.valid){q('cap').value=1;part.value=0;draw()}};
 q('network').onclick=e=>{const key=e.target.closest('[data-edit]')?.dataset.edit;if(key)q(key).focus()};bits.oninput=()=>{if(!/^[01]{1,16}$/.test(bits.value)){q('error').textContent='Enter 1–16 zeros and ones to redraw.';return}pattern=bits.value;q('error').textContent='';draw()};if(q('probe')){q('probe').oninput=draw;q('compare').onchange=draw;q('reset').onclick=select;
 const params=new URLSearchParams(location.hash.split('?')[1]);if(params.has('value')&&Number.isFinite(+params.get('value')))knob.value=params.get('value');if([...part.options].some(o=>o.value===params.get('part')))part.value=params.get('part');if(params.has('b')&&Number.isFinite(+params.get('b')))q('second').value=params.get('b');if(params.has('c')&&+params.get('c')>=.1&&+params.get('c')<=47)q('cap').value=params.get('c');if(/^[01]{1,16}$/.test(params.get('bits')||''))bits.value=pattern=params.get('bits');draw();
 q('sweep').onclick=()=>{if(sweep){stop();return}const start=performance.now();q('sweep').textContent='Pause sweep';let last=-1;function frame(t){if(!root.isConnected)return;const pos=Math.min(100,Math.floor((t-start)/65));if(pos!==last){q('probe').value=pos;draw();last=pos}if(pos<100)sweep=requestAnimationFrame(frame);else stop()}sweep=requestAnimationFrame(frame)}}
}
