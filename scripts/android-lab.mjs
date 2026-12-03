import {build} from 'esbuild';
import fs from 'node:fs';
const assets=new URL('../android/app/src/main/assets/',import.meta.url);
const result=await build({stdin:{contents:`import {bench,mountBench} from './dist/simulations.js';document.body.innerHTML=bench(true);mountBench(Number(location.hash.slice(1))||0)`,resolveDir:process.cwd()},bundle:true,write:false,format:'iife'});
const css=fs.readFileSync(new URL('../dist/study.css',import.meta.url),'utf8');
fs.writeFileSync(new URL('study.html',assets),`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Simulation lab</title><style>html{color-scheme:dark;background:#101b25}body{margin:0}.study.wide{border:0;border-radius:0}${css}</style><body><script>${result.outputFiles[0].text}</script></body></html>`);
