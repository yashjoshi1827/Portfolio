// Each model returns its vertical-axis value at x for the selected parameter.
const tau=2*Math.PI;
const sine=x=>Math.sin(tau*x);
const bit=x=>[1,0,1,1,0,0,1,0][Math.min(7,Math.floor(x))];
const sinc=x=>Math.abs(x)<1e-8?1:Math.sin(x)/x;
const models=[
 ['RC charging','Time (ms)','Capacitor voltage (V)','Time constant (ms)',1,12,4,30,0,5,(x,k)=>5*(1-Math.exp(-x/k))],
 ['RC discharge','Time (ms)','Capacitor voltage (V)','Time constant (ms)',1,12,4,30,0,5,(x,k)=>5*Math.exp(-x/k)],
 ['RL step response','Time (ms)','Current (mA)','Inductance (mH)',10,100,40,8,0,100,(x,k)=>100*(1-Math.exp(-50*x/k))],
 ['RLC ring-down','Time (ms)','Normalized voltage','Decay rate (/ms)',0.05,1,.2,10,-1,1,(x,k)=>Math.exp(-k*x)*Math.cos(tau*x*.6)],
 ['RC low-pass','Frequency (kHz)','Gain (V/V)','Cutoff (kHz)',1,10,3,20,0,1,(x,k)=>1/Math.hypot(1,x/k)],
 ['RC high-pass','Frequency (kHz)','Gain (V/V)','Cutoff (kHz)',1,10,3,20,0,1,(x,k)=>x/Math.hypot(k,x)],
 ['Series resonance','Frequency (kHz)','Normalized current','Quality factor',1,15,4,10,0,1,(x,k)=>x?1/Math.hypot(1,k*(x/5-5/x)):0],
 ['Half-wave rectifier','Time (ms)','Output (V)','Input peak (V)',1,5,3,6,0,5,(x,k)=>Math.max(0,k*sine(x/2)-.7)],
 ['Bridge rectifier','Time (ms)','Output (V)','Input peak (V)',2,8,5,6,0,8,(x,k)=>Math.max(0,Math.abs(k*sine(x/2))-1.4)],
 ['Diode clipper','Time (ms)','Output (V)','Clamp level (V)',.5,4,2,6,-4,4,(x,k)=>Math.max(-k,Math.min(k,4*sine(x/2)))],
 ['Inverting amplifier','Time (ms)','Output (V)','Gain magnitude',1,12,3,6,-5,5,(x,k)=>Math.max(-5,Math.min(5,-k*sine(x/2)))],
 ['Comparator','Time (ms)','Output (V)','Threshold (V)',-1,1,.3,5,0,5,(x,k)=>sine(x)>k?5:0],
 ['Amplitude modulation','Time (ms)','Amplitude','Modulation index',0,1,.6,6,-2,2,(x,k)=>(1+k*sine(x/3))*sine(2*x)],
 ['Frequency modulation','Time (ms)','Amplitude','Modulation index',0,6,2,6,-1,1,(x,k)=>Math.sin(tau*2*x+k*sine(x/3))],
 ['Binary ASK','Bit intervals','Amplitude','Carrier cycles / bit',1,5,2,7.999,-1,1,(x,k)=>bit(x)*sine(k*x)],
 ['Binary FSK','Bit intervals','Amplitude','Mark cycles / bit',2,6,3,7.999,-1,1,(x,k)=>sine((bit(x)?Math.round(k):1)*x)],
 ['Binary PSK','Bit intervals','Amplitude','Carrier cycles / bit',1,5,2,7.999,-1,1,(x,k)=>(bit(x)?1:-1)*sine(Math.round(k)*x)],
 ['PWM generator','Time (ms)','Output (V)','Duty cycle (%)',5,95,50,5,0,3.3,(x,k)=>x%1<k/100?3.3:0],
 ['Sample and hold','Time (ms)','Held amplitude','Sample rate (kHz)',.5,12,4,5,-1,1,(x,k)=>sine(Math.floor(x*k)/k*.8)],
 ['PCM quantizer','Time (ms)','Quantized amplitude','Resolution (bits)',1,8,3,4,-1,1,(x,k)=>{const n=2**Math.round(k)-1;return 2*Math.round(n*(1+sine(x/2))/2)/n-1}],
 ['Two-tone beating','Time (s)','Sum amplitude','Tone separation (Hz)',1,8,3,1,-2,2,(x,k)=>sine(20*x)+sine((20+k)*x)],
 ['Standing wave envelope','Distance (wavelengths)','Voltage magnitude','Reflection magnitude',0,1,.5,2,0,2,(x,k)=>Math.sqrt(1+k*k+2*k*Math.cos(2*tau*x))],
 ['Broadside array','Angle from array axis (°)','Normalized field','Elements',2,16,4,180,0,1,(x,k)=>{const n=Math.round(k),a=Math.PI/2*Math.cos(x*Math.PI/180);return Math.abs(sinc(n*a)/sinc(a))}],
 ['Diffusion profile','Depth (µm)','Relative excess density','Diffusion length (µm)',1,15,5,30,0,1,(x,k)=>Math.exp(-x/k)]
];
export function bench(){
 return '<section class="section" id="simulator"><div class="eyebrow">ECE simulation bench</div><h2>Explore a circuit or signal</h2><div class="panel bench-controls"><label>Experiment<select data-model>'+models.map(([name],i)=>'<option value="'+i+'">'+name+'</option>').join('')+'</select></label><label><span data-parameter></span><input data-knob type="range"></label><output data-value></output><svg viewBox="0 0 640 210" role="img" aria-label="Simulation response" style="width:100%;display:block"><path d="M50 10V172H625 M50 91H625" fill="none" stroke="#59657a"/><path data-wave fill="none" stroke="#69e8ef" stroke-width="2"/><g fill="currentColor" font-size="12"><text x="4" y="20" data-hi></text><text x="4" y="171" data-lo></text><text x="50" y="195">0</text><text x="620" y="195" text-anchor="end" data-end></text></g></svg><p data-readout></p></div></section>';
}
export function mountBench(){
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
