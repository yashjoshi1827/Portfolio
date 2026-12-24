import './scan-assets.mjs';
import './reader.mjs';
import fs from 'node:fs';
import {profile,skills,projects,paths} from '../dist/data.js';
const out=new URL('../android/app/src/main/assets/',import.meta.url);
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(new URL('portfolio.json',out),JSON.stringify({profile,projects,skills,paths}));
const dist=new URL('../dist/',import.meta.url);
const manifest=fs.readFileSync(new URL('sw.js',dist),'utf8').split('const ASSETS=')[1].split(';')[0];
const files=JSON.parse(manifest).filter(file=>file!=='./');
for(const file of [...files,'privacy.html','terms.html','quest-assets/playfair-display-LICENSE.txt','vendor/reader','vendor/scan','vendor/pdf-lib-LICENSE.md','quest-assets/dm-sans-LICENSE.txt','quest-assets/space-mono-LICENSE.txt']){
 fs.cpSync(new URL(file,dist),new URL(file,new URL('desk/',out)),{recursive:true});
}
// Apply the same response policy to locally served WebView documents.
const config=JSON.parse(fs.readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
const headers=config.headers.find(rule=>rule.source==='/(.*)').headers;
fs.writeFileSync(new URL('desk/security.json',out),JSON.stringify(Object.fromEntries(headers.map(h=>[h.key,h.value]))));
// aapt expands .gz files and strips their suffix. Keep compressed data intact for the worker.
for(const code of ['eng','hin']){
 const source=new URL('desk/vendor/scan/'+code+'.traineddata.gz',out);
 fs.renameSync(source,new URL(code+'.traineddata.bin',source));
}
