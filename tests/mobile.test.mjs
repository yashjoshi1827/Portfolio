import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';


import {profile,projects,skills,paths} from '../dist/data.js';
const assets=new URL('../android/app/src/main/assets/',import.meta.url);
const load=(file)=>fs.readFileSync(new URL(file,assets));
const packaged=JSON.parse(load('portfolio.json'));
assert.deepEqual(packaged,{profile,projects,skills,paths});
assert.deepEqual(JSON.parse(fs.readFileSync(new URL('../dist/studio-catalog.json',import.meta.url))),packaged);
assert.ok(!fs.existsSync(new URL('study.html',assets)));
assert.ok(!fs.existsSync(new URL('waves',assets)));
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
console.log('Mobile checked: shared catalog, simulation removal and full native export byte stream.');

const studio=fs.readFileSync(new URL('../android/app/src/main/java/dev/yash/portfolio/Studio.java',import.meta.url),'utf8');
const {workspaceMenu,toolsMenu}=await import('../dist/tool-routes.js');
for(const [key] of workspaceMenu)assert.ok(studio.includes('"workspace'+(key?'/'+key:'')+'"'),key);
for(const [key] of toolsMenu)assert.ok(studio.includes('"tools/'+key+'"'),key);
for(const guard of ['setAllowFileAccess(false)','setAllowContentAccess(false)','MIXED_CONTENT_NEVER_ALLOW','setSafeBrowsingEnabled(true)','setAcceptThirdPartyCookies(page,false)','password.setSaveEnabled(false)','response.setResponseHeaders','protect(doc)','protect(web)'])assert(studio.includes(guard),guard);
assert.ok(studio.includes('StudioTheme/')&&studio.includes('window.studioTheme'));
assert.ok(studio.includes('PRODUCTIVITY')&&!studio.includes('DAILY TOOLS'));
