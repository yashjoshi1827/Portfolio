import fs from 'node:fs';
import zlib from 'node:zlib';
import {models} from '../dist/ece-models.js';
import {profile,skills,projects,paths} from '../dist/data.js';
const out=new URL('../android/app/src/main/assets/',import.meta.url);
fs.mkdirSync(out,{recursive:true});fs.writeFileSync(new URL('portfolio.json',out),JSON.stringify({profile,skills,projects,paths}));
fs.mkdirSync(new URL('waves/',out),{recursive:true});
const rows=models.map(([name,x,y,control,min,max,initial,end,lo,hi,f],index)=>{
 const steps=/bits|cycles|Elements/.test(control)?max-min:100;
 const waves=Array.from({length:steps+1},(_,step)=>Array.from({length:481},(_,i)=>Math.round(10000*(f(end*i/480,min+(max-min)*step/steps)-lo)/(hi-lo))));
 fs.writeFileSync(new URL(`waves/${index}.gz`,out),zlib.gzipSync(JSON.stringify(waves)));
 return {name,x,y,control,min,max,initial,end,lo,hi};
});
fs.writeFileSync(new URL('models.json',out),JSON.stringify(rows));
