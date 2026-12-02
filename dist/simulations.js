import {mountBoard,studies} from './motion-board.js';
import {motionPanel,mountMotion} from './motion.js';
import {models} from './ece-models.js';
function graph(){
 return '<section class="section" id="simulator"><div class="eyebrow">ECE simulation bench</div><h2>Explore a circuit or signal</h2><div class="panel bench-controls"><label>Experiment<select data-model>'+models.map(([name],i)=>'<option value="'+i+'">'+name+'</option>').join('')+'</select></label><label><span data-parameter></span><input data-knob type="range"></label><output data-value></output><svg viewBox="0 0 640 210" role="img" aria-label="Simulation response" style="width:100%;display:block"><path d="M50 10V172H625 M50 91H625" fill="none" stroke="#59657a"/><path data-wave fill="none" stroke="#69e8ef" stroke-width="2"/><g fill="currentColor" font-size="12"><text x="4" y="20" data-hi></text><text x="4" y="171" data-lo></text><text x="50" y="195">0</text><text x="620" y="195" text-anchor="end" data-end></text></g></svg><p data-readout></p></div></section>';
}
function mountGraph(){
 const el=document.querySelector('#simulator');if(!el)return;
 const q=s=>el.querySelector(s),pick=q('[data-model]'),knob=q('[data-knob]');
 function draw(){const [name,xlabel,ylabel,label,min,max,initial,end,low,high,f]=models[Number(pick.value)],k=Number(knob.value);
 q('[data-value]').textContent=k;q('[data-hi]').textContent=high;q('[data-lo]').textContent=low;q('[data-end]').textContent=end.toFixed(end%1?1:0)+' '+xlabel;
 const values=Array.from({length:901},(_,i)=>f(end*i/900,k));q('[data-wave]').setAttribute('d',values.map((v,i)=>(i?'L':'M')+(50+i*575/900).toFixed(1)+' '+(172-162*(v-low)/(high-low)).toFixed(2)).join(' '));
 q('[data-readout]').textContent=ylabel+' ranges from '+Math.min(...values).toFixed(2)+' to '+Math.max(...values).toFixed(2)+' over the displayed interval.';
 }
 function select(){const [name,x,y,label,min,max,val]=models[Number(pick.value)];knob.min=min;knob.max=max;knob.step=/bits|cycles|Elements/.test(label)?1:(max-min>=20?1:.01);knob.value=val;q('[data-parameter]').textContent=label;draw()}
 pick.onchange=select;knob.oninput=draw;select();
}

let dispose;
export function bench(){return '<section id="instrument" class="signal-lab instrument"><div class="lab-top"><span><i></i> SIGNAL LAB</span><span>INTERACTIVE</span></div><label class="instrument-select">Experiment<select aria-label="Select homepage experiment"></select></label><div class="instrument-stage"></div></section>'}
export function mountBench(){
 dispose?.();dispose=null;
 const root=document.querySelector('#instrument');if(!root)return;
 const select=root.querySelector('select'),stage=root.querySelector('.instrument-stage');
 const group=(name,items)=>{const g=document.createElement('optgroup');g.label=name;for(const [id,title] of items)g.append(new Option(title,id));select.append(g)};
 group('Visual studies',[['v-signal','Signal oscillator'],['v-field','Parametric field'],['v-lattice','Displacement lattice']]);
 group('ECE models',models.map((m,i)=>['e-'+i,m[0]]));group('Motion studies',studies.map(s=>['m-'+s[0],s[1]]));
 function show(){dispose?.();dispose=null;stage.replaceChildren();const value=select.value.slice(2);
 if(select.value.startsWith('e-')){stage.innerHTML=graph();const inner=stage.querySelector('[data-model]');inner.closest('label').hidden=true;mountGraph();inner.value=value;inner.onchange();mountMotion()}
 else if(select.value.startsWith('v-')){stage.innerHTML=motionPanel();mountMotion();stage.querySelector('[data-lab-mode="'+value+'"]').click()}
 else if(select.value.startsWith('m-')){dispose=mountBoard(stage,()=>!document.documentElement.classList.contains('motion-paused'),value);mountMotion()}
 else {const frame=document.createElement('iframe');frame.title=select.selectedOptions[0].text;frame.src=value;stage.append(frame);mountMotion()}
 }
 select.onchange=show;show();
 fetch('./quest-assets/home-templates.json').then(r=>r.json()).then(rows=>group('Anime.js templates',rows.map(x=>['t-'+x.path,x.title]))).catch(()=>{});
}
