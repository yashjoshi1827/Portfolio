import assert from 'node:assert/strict';
import {Writable} from 'node:stream';
import {createHash} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {neonConfig} from '@neondatabase/serverless';
import handler from '../api/portfolio.js';
import {ownerEmail} from '../lib/workspace-access.js';
import {personalHome,noteLibrary} from '../dist/workspace-sharing.js';

const origin='https://workspace.example';
Object.assign(process.env,{
 PORTFOLIO_ORIGIN:origin,SESSION_SECRET:'test'.repeat(12),GOOGLE_CLIENT_ID:'client',
 GOOGLE_CLIENT_SECRET:'test',GOOGLE_REFRESH_TOKEN:'owner-refresh',DRIVE_STATE_ID:'existing',
 DATABASE_URL:'postgresql://test:test@ep-test.example.neon.tech/test'
});
delete process.env.DRIVE_RECONNECT;
const db=new PGlite();
neonConfig.fetchFunction=async (_,init)=>{
 const {query,params}=JSON.parse(init.body);
 const result=await db.query(query,params,{rowMode:'array'});
 return Response.json(result);
};
const manifest={version:1,tracker:{version:1,habits:[],groups:[],profile:{name:'Creator'}},
 index:[],records:{logs:[],notes:[],files:[],goals:[],announcements:[]}};
const docs=new Map([['existing',{state:manifest,account:'owner',revision:1}]]);
let fileRevision='revision1',duringDownload=false;
const hash=value=>createHash('sha256').update(value).digest('hex');
globalThis.fetch=async (input,init={})=>{
 const url=new URL(input),p=url.searchParams;
 if(url.hostname==='oauth2.googleapis.com'){
  const account=(init.body.get('code')||init.body.get('refresh_token')).split('-')[0];
  return Response.json({access_token:account,expires_in:3600,refresh_token:account+'-refresh',
   scope:'openid email https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.appdata'});
 }
 assert.equal(url.hostname,'www.googleapis.com');
 const account=init.headers.Authorization.slice(7);
 if(url.pathname.endsWith('/userinfo'))return Response.json({
  email:account==='owner'?ownerEmail:account+'@example.test',verified_email:true,id:account
 });
 if(p.has('q')){
  assert.equal(p.get('spaces'),'appDataFolder');
  return Response.json({files:[...docs].filter(([,d])=>d.account===account&&d.name&&p.get('q').includes(d.name)).map(([id])=>({id}))});
 }
 if(p.get('uploadType')==='multipart'){
  const parts=init.body.split('\r\n'),meta=JSON.parse(parts[3]),id='doc'+docs.size;
  assert.deepEqual(meta.parents,['appDataFolder']);
  docs.set(id,{name:meta.name,account,revision:1,state:JSON.parse(parts[7])});
  return Response.json({id});
 }
 const id=url.pathname.split('/').pop();
 if(id==='lecture'){
  assert.equal(account,'member');
  if(p.get('alt')==='media'){
   if(duringDownload)fileRevision='revision2';
   return new Response('PDF bytes');
  }
  const memberId=[...docs].find(([,d])=>d.account===account)[0];
  return Response.json({headRevisionId:fileRevision,mimeType:'application/pdf',ownedByMe:true,
   spaces:['drive'],appProperties:{studioItem:hash(memberId+':pdf')}});
 }
 const doc=docs.get(id);
 assert.equal(doc?.account,account,'Private Drive access must stay in the correct account');
 if(p.get('alt')==='media')return Response.json(doc.state);
 assert.equal(p.get('fields'),'etag');
 if(init.method==='PUT'){
  assert.equal(init.headers['If-Match'],'"'+doc.revision+'"');
  doc.state=JSON.parse(init.body);
  doc.revision++;
 }
 return Response.json({etag:'"'+doc.revision+'"'});
};
async function api(session,action,method='GET',body,query={},expect=200){
 const headers={origin,cookie:Object.entries(session.cookies||{}).map(([k,v])=>k+'='+v).join('; ')};
 if(session.scope)headers['x-workspace']=session.scope;
 const bytes=[];
 const res=new Writable({write(chunk,encoding,next){bytes.push(chunk);next()}});
 Object.assign(res,{
  statusCode:200,
  status(n){this.statusCode=n;return this},
  setHeader(k,v){
   if(k==='Set-Cookie')for(const cookie of [v].flat()){
    const [key,value]=cookie.split(';')[0].split('=');
    (session.cookies??={})[key]=value;
   }
  },
  redirect(n,url){this.statusCode=n;this.data=url},
  json(data){this.data=data}
 });
 await handler({headers,method,query:{action,...query},body},res);
 assert.equal(res.statusCode,expect,action+' returned '+res.statusCode+' '+JSON.stringify(res.data?.error||res.data||'').slice(0,130));
 return res.data??Buffer.concat(bytes).toString();
}
async function signIn(account,session={},action='login'){
 const auth=await api(session,action,'GET',null,{},302);
 const state=new URL(auth).searchParams.get('state');
 const back=await api(session,'callback','GET',null,{state,code:account},303);
 assert.equal(back,origin+'/#tools/today');
 const current=await api(session,'session');
 session.scope=current.scope;
 return current;
}
const owner={},member={},other={},anon={};
const denied=(session,action,code=403)=>api(session,action,'GET',null,{},code);
assert.equal((await signIn('owner',owner)).owner,true);
assert.equal((await signIn('member',member)).status,'register');
await denied(member,'register');
await denied(member,'state');
await denied(member,'member-drive');
await api(member,'request-access','POST',{name:'Nova',realName:'A Student',email:'spoof@example.test'});
assert.equal((await api(member,'session')).status,'pending');
const {users}=await api(owner,'register');
assert.equal(users.length,1);
assert.equal(users[0].email,'member@example.test');
assert.equal(users[0].realName,'A Student');
await api(member,'review-account','POST',{id:users[0].id,decision:'approved'},{},403);
await api(owner,'review-account','POST',{id:users[0].id,decision:'approved'});
assert.equal((await api(member,'session')).status,'connect');
assert.equal((await signIn('member',member,'member-drive')).status,'active');
assert.equal((await signIn('other',other)).status,'register');
await denied({...member,scope:other.scope},'state',401);
await denied(other,'state');
const stored=await db.query('select * from personal_workspace_logins where account_id=$1',[member.scope]);
assert.deepEqual(Object.keys(stored.rows[0]).sort(),['account_id','email','google_credential','last_login']);
assert(!stored.rows[0].google_credential.includes('member-refresh'));
const {state,revision}=await api(member,'state');
assert.equal(state.tracker.profile.name,'Nova');
let rev=revision;
async function save(){
 rev=(await api(member,'state','PUT',{state,revision:rev})).revision;
}
const now=Date.now;
const start=now();
Date.now=()=>start;
const link=await api(member,'viewer-link','POST');
const personalLink=await api(owner,'viewer-link','POST');
const token=data=>new URL(data.url).searchParams.get('view');
assert.equal(link.expires,start+12*60*60*1000);
assert.notEqual(link.url,(await api(member,'viewer-link','POST')).url);
const view={view:token(link)},own={view:token(personalLink)};
const read=()=>api(anon,'public','GET',null,view);
assert.deepEqual((await read()).projectCatalog,[]);
assert.equal((await read()).watermark,'Creator');
assert(!('watermark' in await api(anon,'public','GET',null,own)));
await api(member,'state','PUT',{},view,403);
await api(anon,'public','GET',null,{view:'invalid'},410);
await api(anon,'state','GET',null,view,403);
state.tracker.groups.push({id:'first',name:'My project',kind:'Projects',listed:true,summary:'Original'});
state.tracker.groups.push({id:'second',name:'Private project',kind:'Projects'});
state.tracker.profile.name='New display name';
await save();
assert.equal((await api(owner,'register')).users[0].name,'New display name');
assert.deepEqual((await read()).projectCatalog.map(g=>g.name),['My project']);
state.tracker.groups[0].summary='New version';
state.tracker.groups[0].name='Renamed';
await save();
assert.equal((await read()).projectCatalog[0].summary,'New version');
assert.equal((await api(member,'public','GET',null,{mine:'1'})).projectCatalog[0].name,'Renamed');
state.tracker.groups[0].listed=false;
await save();
assert.deepEqual((await read()).projectCatalog,[]);
manifest.tracker.profile.name='Current owner name';
assert.equal((await read()).watermark,'Current owner name');
assert.equal((await api(member,'watermark')).watermark,'Current owner name');
state.records.notes.push({id:'essay',published:{title:'Essay',markdown:'Approved words',at:'2026-01-01'}});
state.records.files.push({id:'pdf',name:'Lecture.pdf',kind:'Notes',type:'application/pdf',shared:true,gallery:true});
state.index.push({id:'pdf',fileId:'lecture',visible:true});
await save();
const pdf={...view,id:'pdf'};
for(const action of ['media','pdf','note-file'])await api(anon,action,'GET',null,pdf,404);
for(const [id,kind] of [['essay','writing'],['pdf','file']]){
 await api(member,'submit-note','POST',{id,kind});
 const data=await read();
 assert.equal((kind==='file'?data.studyNotes:data.notes).length,0);
 const entry=(await api(owner,'register')).reviews.find(r=>r.id===id);
 await api(member,'review-note','POST',{...entry,decision:'approved'},{},403);
 const opened=await api(owner,'review-open','GET',null,entry);
 assert.equal(kind==='file'?opened:opened.markdown,kind==='file'?'PDF bytes':'Approved words');
 await api(owner,'review-note','POST',{...entry,decision:'approved'});
}
const feed=await read();
assert.equal(feed.studyNotes.length,1);
assert.equal(feed.notes.length,1);
assert.equal(feed.gallery.length,0);
assert.equal(feed.pdfs.length,0);
assert.doesNotMatch(JSON.stringify(feed),/example.test|A Student|Private project|fileId|google_credential|stateId/);
assert.equal(await api(anon,'note-file','GET',null,pdf),'PDF bytes');
assert.match(noteLibrary(feed.studyNotes,()=>'/note'),/Lecture.pdf/);
assert.doesNotMatch(personalHome({...feed.profile,skillsText:''},[],''),/GBPIET|Yash/);
duringDownload=true;
await api(anon,'note-file','GET',null,pdf,409);
await api(anon,'note-file','GET',null,pdf,409);
state.records.notes[0].published.markdown='Changed';
await save();
assert.deepEqual((await read()).notes,[]);
await api(member,'submit-note','POST',{id:'pdf',kind:'file',withdraw:true});
assert.deepEqual((await read()).studyNotes,[]);
Date.now=()=>link.expires-1;
assert.equal((await read()).profile.name,'New display name');
Date.now=()=>link.expires;
for(const action of ['public','media','pdf','note-file'])await api(anon,action,'GET',null,pdf,410);
await api(anon,'public','GET',null,own,410);
assert.equal((await api(anon,'public')).profile.name,'Current owner name');
Date.now=now;
await db.close();
console.log('Workspace approval, Drive isolation, Neon login storage, viewer updates, note review, watermark and 12-hour expiry passed.');
