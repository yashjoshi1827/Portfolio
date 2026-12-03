import {visual} from './study-visual.js';
import {catalog,subjects,choices,sample} from './study-models.js';
const bitsDefault='10110010';
const options=(items)=>items.map(([value,name])=>`<option value="${value}">${name}</option>`).join('');
export function bench(expanded=false){return `<section id="instrument" class="study ${expanded?'wide':''}" aria-label="Interactive simulation lab"><header><span>YJ / STUDY BENCH</span><b>● LIVE</b></header><div class="study-select"><label>Subject<select data-subject>${options(subjects.map((s,i)=>[i,s]))}</select></label><label>Experiment<select data-model></select></label></div><h2 data-name></h2><p data-hint></p><div class="study-visual" data-scene></div><div data-diagram></div><figure><svg viewBox="0 0 600 216" role="img" aria-label="Live model response"><defs><pattern id="scope-grid" width="36" height="28" patternUnits="userSpaceOnUse"><path d="M36 0H0V28" fill="none" stroke="#263643"/></pattern></defs><rect x="40" y="12" width="546" height="168" fill="url(#scope-grid)"/><g fill="#9bb6bf" font-size="12"><text x="2" y="23" data-hi></text><text x="2" y="179" data-lo></text><text x="40" y="201">0</text><text x="586" y="201" text-anchor="end" data-end></text></g><path data-ref fill="none" stroke="#e6ab74" stroke-dasharray="4 5"/><path data-wave fill="none" stroke="#73efe1" stroke-width="2.4"/><circle data-point r="4" fill="#fff"/></svg><figcaption data-reading></figcaption></figure><div class="study-controls"><label><span data-label></span><input data-knob type="range"></label><label data-part-wrap>Component / configuration<select data-part></select></label><label data-bits-wrap>Input bits (1–16)<input data-bits maxlength="16" value="${bitsDefault}" pattern="[01]{1,16}"><small data-error role="status"></small></label>${expanded?'<label>Measurement cursor<input data-probe type="range" min="0" max="100" value="50"></label><label class="compare"><input type="checkbox" data-compare checked> Show reference trace</label><button data-sweep>Play measurement sweep</button><button data-reset>Reset experiment</button>':'<a class="button" data-open>Open full study ↗</a>'}</div></section>`}
export function mountBench(initial=0){
 const root=document.querySelector('#instrument');if(!root)return;
 const q=s=>root.querySelector('[data-'+s+']'),subject=q('subject'),pick=q('model'),knob=q('knob'),bits=q('bits'),part=q('part');
 let id=catalog[initial]?.id??0,pattern=bitsDefault;
 let cursor=50,sweep=0;
 function stop(){cancelAnimationFrame(sweep);sweep=0;if(q('sweep'))q('sweep').textContent='Play measurement sweep'}
 function draw(){
 const strip=q('diagram');strip.replaceChildren();
 if(id>=14&&id<=16){strip.className='bit-strip';for(const [i,digit] of [...pattern].entries()){const cell=document.createElement('button');cell.textContent=digit;cell.type='button';cell.setAttribute('aria-label','Flip bit '+(i+1));cell.dataset.high=digit;cell.onclick=()=>{pattern=pattern.slice(0,i)+(digit==='1'?'0':'1')+pattern.slice(i+1);bits.value=pattern;q('error').textContent='';draw();strip.children[i]?.focus()};strip.append(cell)}}
 else if(id<=1){strip.className='network';strip.textContent=(id===0?'5 V step':'Discharge')+'  ──  R '+knob.value+' kΩ  ──  C '+[1,2.2,4.7][+part.value]+' µF   ·   τ = '+(+knob.value*[1,2.2,4.7][+part.value]).toFixed(2)+' ms'}
 else {strip.className='';}

 const m=catalog[id].model,k=+knob.value,probe=+(q('probe')?.value??cursor)/100,digital=id>=14&&id<=16,end=digital?pattern.length:m[7];
 const y=v=>180-168*(v-m[8])/(m[9]-m[8]);
 const response=x=>sample(id,x,k,+part.value,pattern);
 const path=fn=>Array.from({length:1001},(_,i)=>(i?'L':'M')+(40+546*i/1000).toFixed(1)+' '+y(fn(end*i/1000)).toFixed(2)).join(' ');
 q('wave').setAttribute('d',path(response));q('ref').setAttribute('d',q('compare')?.checked?path(x=>id===32?Math.exp(-x):sample(id,x,m[6],0,bitsDefault)):'');
 q('scene').innerHTML=visual(id,m,k,+part.value,end*probe,response(end*probe));q('point').setAttribute('cx',40+546*probe);q('point').setAttribute('cy',y(response(end*probe)));
 q('reading').textContent=m[1]+'  '+(end*probe).toFixed(2)+'   /   '+m[2]+'  '+response(end*probe).toFixed(3);
 q('label').textContent=(id<=1?'Resistance (kΩ)':m[3])+' · '+k;
 if(q('open'))q('open').href='#lab/'+id+'?'+new URLSearchParams({value:k,part:+part.value,bits:pattern});q('hi').textContent=m[9];q('lo').textContent=m[8];q('end').textContent=end+' '+m[1];
 }
 function select(){stop();cursor=50;id=+pick.value;const entry=catalog[id],m=entry.model;knob.min=m[4];knob.max=m[5];knob.step=/cycles|harmonics|bits|Elements/.test(m[3])?1:(m[5]-m[4]>=20?1:.01);knob.value=m[6];bits.value=pattern=bitsDefault;q('error').textContent='';const parts=choices(id);part.innerHTML=options(parts.map((v,i)=>[i,v]));q('part-wrap').hidden=!parts.length;q('bits-wrap').hidden=id<14||id>16;q('name').textContent=m[0];q('hint').textContent=entry.hint;if(q('open'))q('open').href='#lab/'+id;if(q('probe'))q('probe').value=50;if(q('compare')){q('compare').checked=true;q('compare').parentNode.lastChild.textContent=id===32?' Exact solution':' Default settings (dashed)'}draw()}
 function group(id){const list=catalog.filter(e=>e.subject===+subject.value);pick.innerHTML=options(list.map(e=>[e.id,e.model[0]]));pick.value=list.some(e=>e.id===id)?id:list[0].id;select()}
 const plot=root.querySelector('figure svg');
 function measure(event){const bounds=plot.getBoundingClientRect();cursor=Math.round(100*Math.max(0,Math.min(1,((event.clientX-bounds.left)/bounds.width*600-40)/546)));if(q('probe'))q('probe').value=cursor;draw()}
 plot.onpointerdown=event=>{stop();plot.setPointerCapture(event.pointerId);measure(event)};plot.onpointermove=event=>{if(plot.hasPointerCapture(event.pointerId))measure(event)};
 subject.value=catalog[id].subject;group(id);subject.onchange=()=>group();pick.onchange=select;knob.oninput=draw;part.onchange=draw;bits.oninput=()=>{if(!/^[01]{1,16}$/.test(bits.value)){q('error').textContent='Enter 1–16 zeros and ones to redraw.';return}pattern=bits.value;q('error').textContent='';draw()};if(q('probe')){q('probe').oninput=draw;q('compare').onchange=draw;q('reset').onclick=select;
 const params=new URLSearchParams(location.hash.split('?')[1]);if(params.has('value')&&Number.isFinite(+params.get('value')))knob.value=params.get('value');if([...part.options].some(o=>o.value===params.get('part')))part.value=params.get('part');if(/^[01]{1,16}$/.test(params.get('bits')||''))bits.value=pattern=params.get('bits');draw();
 q('sweep').onclick=()=>{if(sweep){stop();return}const start=performance.now();q('sweep').textContent='Pause sweep';let last=-1;function frame(t){if(!root.isConnected)return;const pos=Math.min(100,Math.floor((t-start)/65));if(pos!==last){q('probe').value=pos;draw();last=pos}if(pos<100)sweep=requestAnimationFrame(frame);else stop()}sweep=requestAnimationFrame(frame)}}
}
