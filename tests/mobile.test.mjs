import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {gunzipSync} from 'node:zlib';
import {models} from '../dist/ece-models.js';
import {profile,projects,skills,paths} from '../dist/data.js';
const assets=new URL('../android/app/src/main/assets/',import.meta.url);
const load=(file)=>fs.readFileSync(new URL(file,assets));
const packaged=JSON.parse(load('portfolio.json'));
assert.deepEqual(packaged,{profile,projects,skills,paths});
assert.deepEqual(JSON.parse(fs.readFileSync(new URL('../dist/studio-catalog.json',import.meta.url))),packaged);
const localModels=JSON.parse(load('models.json'));
assert.equal(localModels.length,models.length);
for(const [i,m] of localModels.entries()){
 const curves=JSON.parse(gunzipSync(load('waves/'+i+'.gz')));
 const formula=models[i].at(-1);
 for(const row of [0,curves.length-1]){
  const setting=row===0?m.min:m.max;
  for(const index of [0,140,480]){
   const expected=Math.round(10000*(formula(m.end*index/480,setting)-m.lo)/(m.hi-m.lo));
   assert.equal(curves[row][index],expected,m.name);
  }
 }
}
const messages=[];
const origin='https://yashjoshiportfolio-zeta.vercel.app';
const window={addEventListener:(event,cb)=>{if(event==='message')window.listener=cb}};
class Anchor{click(){throw Error('Expected native export')}}
const data=Buffer.alloc(78011,99);
let finish;const done=new Promise(r=>finish=r);
const port={postMessage(body){const msg=JSON.parse(body);messages.push(msg);queueMicrotask(()=>{port.onmessage({data:'ok'});if(msg.op==='finish')finish()})}};
vm.runInNewContext(load('mobile-files.js').toString(),{window,top:window,location:{origin},document:{addEventListener(){}},HTMLAnchorElement:Anchor,Uint8Array,btoa,fetch:async()=>({blob:async()=>new Blob([data])})});
window.listener({data:'portfolio-native-files',ports:[port]});
const anchor=new Anchor();Object.assign(anchor,{tagName:'A',href:'blob:'+origin+'/fixture',download:'backup.json'});anchor.click();await done;
assert.equal(messages[0].name,'backup.json');
assert.deepEqual(Buffer.concat(messages.filter(x=>x.op==='chunk').map(x=>Buffer.from(x.data,'base64'))),data);
console.log('Mobile checked: shared catalog, 24 native models and full native export byte stream.');
