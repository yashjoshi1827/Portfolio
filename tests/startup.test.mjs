import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const entry=read('index.html');
assert.match(entry,/<noscript>[^]*<a [^>]*href="\/privacy\.html"/);
assert(!entry.replace(/<noscript>[^]*?<\/noscript>/g,'').includes('Privacy Policy'));
assert(entry.includes('href="#workspace"')&&entry.includes('src="startup.js"'));
for(const name of ['index.html','app.js'])for(const page of ['privacy','terms']){
 assert(read(name).includes('href="/'+page+'.html"'));
}
assert(read('sw.js').includes('"./startup.js"'));

const oldFetch=globalThis.fetch,oldLocation=globalThis.location;
let run=0;
async function open(session,search=''){
 const requests=[];
 globalThis.location={search};
 globalThis.fetch=async (src,options)=>{
  assert.equal(options.cache,'no-store');
  const action=src.split('action=')[1];
  requests.push(action);
  if(action==='session'&&session instanceof Error)throw session;
  return Response.json(action==='session'?session:{profile:{name:'Example'}});
 };
 const boot=await import('../dist/startup.js?test='+run++);
 return {boot,requests};
}
try{
 const guest=await open({admin:false});
 await guest.boot.initialSession();
 assert.deepEqual(guest.requests,['session','public']);
 assert.equal((await guest.boot.initialPublic('')).profile.name,'Example');
 assert.deepEqual(guest.requests,['session','public']);
 for(const info of [{admin:true},{status:'active',admin:true},{status:'pending'},{status:'connect'}]){
  const {boot,requests}=await open(info);
  assert.deepEqual(await boot.initialSession(),info);
  assert.deepEqual(requests,['session']);
  if(info.status==='active'){
   await boot.initialPublic('&mine=1');
   assert.deepEqual(requests,['session','public&mine=1']);
  }
 }
 for(const search of ['?view=example','?view=']){
  const {boot,requests}=await open({},search);
  assert.deepEqual(requests,[]);
  await boot.initialPublic('&'+search.slice(1));
  assert.deepEqual(requests,['public&'+search.slice(1)]);
 }
 const offline=await open(new Error('No connection'));
 await assert.rejects(offline.boot.initialSession(),/No connection/);
 assert.deepEqual(offline.requests,['session']);
}finally{
 globalThis.fetch=oldFetch;
 if(oldLocation===undefined)delete globalThis.location;
 else globalThis.location=oldLocation;
}
console.log('Startup passed for visitors, members, pending accounts, owner, viewer links and network failure.');
