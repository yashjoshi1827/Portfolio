import {sample} from './study-models.js';

// Each row specifies one independently adjustable physical or numerical quantity.
const settings=[
 ['Source step (V)',1,12,5,.1,'The source applies a voltage through R. Measure Vout across C as it charges.'],
 ['Initial capacitor voltage (V)',1,12,5,.1,'The charged capacitor discharges through R with the supply disconnected.'],
 ['Series resistance (Ω)',10,200,50,1,'A 5 V step drives R and L in series. The same current flows through both components.'],
 ['Oscillation frequency (kHz)',.1,2,.6,.05,'Frequency controls the spacing of peaks. Decay controls the envelope.'],
 ['Capacitance (nF)',1,100,10,1,'R sits in series and C connects the output node to ground. High frequencies return through C.'],
 ['Capacitance (nF)',1,100,10,1,'C sits in series and R connects the output node to ground. C blocks DC at the output.'],
 ['Resonant frequency (kHz)',1,9,5,.1,'The series L and C cancel their reactances at resonance. Q sets the peak width.'],
 ['Input frequency (kHz)',.1,2,.5,.05,'One series diode feeds the load on positive half cycles. The model subtracts one forward drop.'],
 ['Input frequency (kHz)',.1,2,.5,.05,'Two bridge diodes conduct in series on each half cycle. Their drops add before the load.'],
 ['Input peak (V)',1,8,4,.1,'A symmetric limiter clips the positive and negative signal peaks at the selected levels.'],
 ['Input peak (V)',.1,3,1,.1,'Input resistance feeds the inverting node. Negative feedback sets gain magnitude. Output clips at ±5 V.'],
 ['Input frequency (kHz)',.25,3,1,.05,'The signal drives the positive input and the threshold drives the negative input.'],
 ['Carrier frequency (kHz)',1,5,2,.1,'The message changes carrier amplitude. Compare the output against its two envelope bounds.'],
 ['Carrier frequency (kHz)',1,5,2,.1,'The message changes instantaneous frequency while carrier amplitude stays fixed.'],
 ...Array.from({length:3},()=>['Carrier amplitude',.1,2,1,.1,'The bit pattern selects the symbol sent during each interval. Amplitude sets the transmitter output scale.']),
 ['Pulse frequency (kHz)',.25,3,1,.05,'Frequency sets the switching period. Duty cycle sets the fraction spent high.'],
 ['Input frequency (kHz)',.1,2,.8,.05,'The sampler captures the input at each clock edge and holds it until the next sample.'],
 ['Input frequency (kHz)',.1,2,.5,.05,'The quantizer rounds the input amplitude to the nearest available level.'],
 ['First tone (Hz)',5,30,20,1,'The two sources add. Their frequency separation sets the beat rate.'],
 ['Incident amplitude (V)',.2,2,1,.1,'The incident and reflected waves combine along a transmission line.'],
 ['Spacing (wavelengths)',.1,1,.5,.05,'Element spacing changes path differences across the array and can introduce extra lobes.'],
 ['Surface density (relative)',.1,2,1,.1,'The boundary density sets the surface value. Diffusion length sets its decay into the material.'],
 ['Waveform scale',.1,2,1,.1,'Odd harmonics add at the output. Overall scale changes amplitude without changing the harmonic ratios.'],
 ['Constant term',-4,4,0,.1,'The constant shifts the entire parabola vertically.'],
 ['Natural oscillation frequency (Hz)',.25,2,1,.05,'Oscillation frequency sets the motion rate inside the exponential decay envelope.'],
 ['Mean',2,6,4,.1,'Mean moves the density peak. Standard deviation controls its spread.'],
 ['Sending voltage (V)',180,260,230,1,'Loop resistance sits between supply and load. Load voltage falls by current times resistance.'],
 ['Phase peak (V)',100,350,325,1,'Three equal sources are separated by 120°. Selecting a phase moves the measurement probe.'],
 ['Natural frequency (rad/s)',1,6,3,.1,'Natural frequency sets the response timescale. Damping ratio controls relative overshoot.'],
 ['Copper resistivity (Ω·mm²/m)',.015,.025,.0172,.0001,'Length increases resistance. Width and copper thickness increase the conducting cross-section.'],
 ['Decay rate (/s)',.25,2,1,.05,'The exact solution decays exponentially. Euler takes finite steps using the slope at each step.']
];
export const settingFor=id=>settings[id];

export function output(id,x,k,part,bits,b,cap=1){
 const t=2*Math.PI;
 const sin=f=>Math.sin(t*f*x);
 switch(id){
 case 0:case 1:{const e=Math.exp(-x/(k*cap));return b*(id===0?1-e:e)}
 case 2:return 5000/b*(1-Math.exp(-b*x/k));
 case 3:return Math.exp(-k*x)*Math.cos(t*b*x);
 case 4:case 5:{const ratio=t*k*b*x/1000;return (id===4?1:ratio)/Math.hypot(1,ratio)}
 case 6:return x?1/Math.hypot(1,k*(x/b-b/x)):0;
 case 7:case 8:return Math.max(0,(id===7?k*sin(b):Math.abs(k*sin(b)))-(id===7?1:2)*[.7,.3,0][part]);
 case 9:return Math.max(-k,Math.min(k,b*sin(.5)));
 case 10:return Math.max(-5,Math.min(5,-k*b*sin(.5)));
 case 11:return sin(b)>k?5:0;
 case 12:return (1+k*sin(1/3))*sin(b);
 case 13:return Math.sin(t*b*x+k*sin(1/3));
 case 17:return (x*b)%1<k/100?3.3:0;
 case 18:return Math.sin(t*b*Math.floor(x*k)/k);
 case 19:{const levels=2**Math.round(k)-1;return 2*Math.round(levels*(1+sin(b))/2)/levels-1}
 case 20:return sin(b)+sin(b+k);
 case 22:{const a=Math.PI*b*Math.cos(x*Math.PI/180),n=Math.round(k);return Math.abs(Math.sin(a))<1e-9?1:Math.abs(Math.sin(n*a)/(n*Math.sin(a)))}
 case 25:return k*x*x+b;
 case 26:return Math.exp(-k*x)*Math.cos(t*b*x);
 case 27:return Math.exp(-.5*((x-b)/k)**2)/(k*Math.sqrt(t));
 case 28:return b-x*k;
 case 29:return b*Math.sin(t*k*x/1000-part*t/3);
 case 30:return sample(id,x*b/3,k,part,bits);
 case 31:return sample(id,x,k,part,bits)*b/.0172;
 case 32:return (1-k*b)**Math.floor(x/k);
 default:return b*sample(id,x,k,part,bits);
 }
}
export function companionTraces(id,k,b,part){
 if(id===0)return [['Across R',x=>b*Math.exp(-x/(k*part))],['Supply',()=>b]];
 if(id===18||id===19)return [['Analog input',x=>Math.sin(2*Math.PI*b*x)]];
 if(id===24)return [['Fundamental',x=>4*b/Math.PI*Math.sin(x)],['Square target',x=>b*Math.sign(Math.sin(x))]];
 if(id===12)return [['Upper envelope',x=>1+k*Math.sin(2*Math.PI*x/3)],['Lower envelope',x=>-1-k*Math.sin(2*Math.PI*x/3)]];
 if(id===20)return [['Tone 1',x=>Math.sin(2*Math.PI*b*x)],['Tone 2',x=>Math.sin(2*Math.PI*(b+k)*x)]];
 if(id===29)return [1,2].map(offset=>{const phase=(part+offset)%3;return ['Phase '+'ABC'[phase],x=>output(29,x,k,phase,'',b)]});
 return [];
}
