import {models} from './ece-models.js';

export const subjects=['Mathematics','Theoretical Physics','Communication Systems','Power Systems','Control Systems','Analog and Digital Circuits','PCB Designing','MATLAB Simulations and Others'];
const tau=2*Math.PI;
const extra=[
 [0,'Fourier synthesis','Phase (rad)','Amplitude','Odd harmonics',1,15,3,tau,-1.4,1.4,(x,n)=>Array.from({length:n},(_,i)=>4/Math.PI*Math.sin((2*i+1)*x)/(2*i+1)).reduce((a,b)=>a+b,0),'Add odd harmonics and watch the corners of a square wave emerge.'],
 [0,'Polynomial family','x','y','Quadratic coefficient',-2,2,1,2,-8,8,(x,k)=>k*x*x,'Change the curvature and probe the value at a fixed x.'],
 [1,'Damped oscillator','Time (s)','Displacement (m)','Damping rate (/s)',0,3,.5,6,-1,1,(x,k)=>Math.exp(-k*x)*Math.cos(tau*x),'Observe how quickly energy leaves an oscillating system.'],
 [2,'Gaussian random variable','Value','Probability density','Standard deviation',.3,2,1,8,0,1.4,(x,k)=>Math.exp(-.5*((x-4)/k)**2)/(k*Math.sqrt(tau)),'Spread probability around a fixed mean of four. The area over the full real line stays one.'],
 [3,'Feeder voltage drop','Load current (A)','Load voltage (V)','Loop resistance (Ω)',.1,3,1,30,120,240,(x,k)=>230-x*k,'Follow a 230 V DC feeder as load current increases.'],
 [3,'Three-phase supply','Time (ms)','Phase voltage (V)','Frequency (Hz)',40,65,50,40,-350,350,(x,k)=>325*Math.sin(tau*k*x/1000),'Switch phases to inspect the 120° electrical separation.'],
 [4,'Second-order step','Time (s)','Normalized output','Damping ratio',.1,.95,.4,6,0,2,(x,z)=>1-Math.exp(-3*z*x)*(Math.cos(3*Math.sqrt(1-z*z)*x)+z/Math.sqrt(1-z*z)*Math.sin(3*Math.sqrt(1-z*z)*x)),'Raise the damping ratio and compare overshoot against the reference trace.'],
 [6,'Copper trace resistance','Trace length (mm)','Resistance (mΩ)','Track width (mm)',.15,2,.5,100,0,680,(x,w)=>.0172*x/(w*.035),'Change trace width or copper weight and measure end-to-end resistance at room temperature.'],
 [7,'Euler solver','Time (s)','State estimate','Integration step (s)',.05,.8,.25,4,0,1,(x,h)=>(1-h)**Math.floor(x/h),'Explore forward Euler integration of dy/dt = −y with y(0) = 1. Compare the staircase to the exact solution.']
];
const hints=['Increase the time constant to slow capacitor charging.','Compare the time required to discharge the capacitor.','Increase inductance and inspect the slower current rise.','Increase decay to suppress later oscillations.','Raise cutoff to pass more high-frequency content.','Raise cutoff to attenuate a wider low-frequency band.','Increase Q to narrow the resonant peak.','Swap diode material to change forward drop.','Compare the two conducting diode drops across a bridge.','Move the clamp level and inspect the flat peaks.','Increase gain until the output reaches its supply rails.','Move the threshold and measure the high interval.','Increase modulation depth and inspect the envelope.','Increase index and inspect the spacing of carrier cycles.','Edit the bits and watch the carrier switch on and off.','Edit the bits and compare mark and space frequencies.','Flip one bit and inspect the carrier phase reversal.','Change duty cycle to widen the high pulse.','Reduce sample rate and inspect the held levels.','Decrease resolution to expose quantization steps.','Separate the two tones to speed up the beats.','Raise reflection magnitude to deepen the standing-wave minima.','Increase the number of elements to narrow the main lobe.','Increase diffusion length to extend the carrier profile.'];
export const catalog=models.map((model,i)=>({id:i,model,subject:i<12||i===17?5:i===20||i===21||i===23?1:2,hint:hints[i]})).concat(extra.map(([subject,...row],i)=>({id:i+models.length,subject,model:row.slice(0,-1),hint:row.at(-1)})));
export function choices(id){
 if([7,8].includes(id))return ['Silicon · 0.70 V','Schottky · 0.30 V','Ideal diode'];
 if([0,1].includes(id))return ['1 µF capacitor','2.2 µF capacitor','4.7 µF capacitor'];
 if(id===29)return ['Phase A','Phase B','Phase C'];
 if(id===31)return ['35 µm copper','70 µm copper'];
 return [];
}
export function sample(id,x,k,part,bits){
 if(id===0||id===1){const t=k*[1,2.2,4.7][part];return 5*(id===0?1-Math.exp(-x/t):Math.exp(-x/t))}
 if(id===7||id===8){const input=k*Math.sin(Math.PI*x),drop=[.7,.3,0][part];return Math.max(0,id===7?input-drop:Math.abs(input)-2*drop)}
 if(id>=14&&id<=16){const bit=Number(bits[Math.min(bits.length-1,Math.floor(x))]);const wave=Math.sin(tau*k*x);return id===14?bit*wave:id===15?Math.sin(tau*(bit?k:1)*x):(bit?1:-1)*wave}
 if(id===29)return 325*Math.sin(tau*k*x/1000-part*tau/3);
 return catalog[id].model.at(-1)(x,k)/(id===31&&part===1?2:1);
}
