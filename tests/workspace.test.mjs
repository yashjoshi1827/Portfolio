import assert from 'node:assert/strict';
import './usage.test.mjs';
import {Writable} from 'node:stream';
import {createHash} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {neonConfig} from '@neondatabase/serverless';
import handler from '../api/portfolio.js';
import {ownerEmail,checkMemberFiles} from '../lib/workspace-access.js';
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
const sent=[];
let expectedChallenge='';
let rejectMail=false,expireMember=false,wrongSender=false,challenge='';
const sendScope='https://www.googleapis.com/auth/gmail.send';
delete process.env.GMAIL_CLIENT_ID;
delete process.env.GMAIL_CLIENT_SECRET;
globalThis.fetch=async (input,init={})=>{
 const url=new URL(input),p=url.searchParams;
 if(url.hostname==='gmail.googleapis.com'){
  assert.equal(url.pathname,'/gmail/v1/users/me/messages/send');
  assert.equal(init.headers.Authorization,'Bearer owner');
  if(rejectMail==='timeout')throw Error('Timeout');
  if(rejectMail)return Response.json({},{status:403});
  const mime=Buffer.from(JSON.parse(init.body).raw,'base64url').toString();
  const [headers,body]=mime.split('\r\n\r\n');
  sent.push({headers,text:Buffer.from(body,'base64').toString()});
  return Response.json({id:'message1'});
 }
 if(url.hostname==='oauth2.googleapis.com'){
  if(init.body.get('client_id')==='gmail-client'){
   assert.equal(init.body.get('client_secret'),'gmail-secret');
   const code=init.body.get('code');
   if(code){
    assert.equal(init.body.get('redirect_uri'),origin+'/api/portfolio?action=gmail-callback');
    assert.equal(createHash('sha256').update(init.body.get('code_verifier')).digest('base64url'),challenge);
   }else assert.equal(init.body.get('refresh_token'),'mail-token-test');
   return Response.json({access_token:code==='wrong'||wrongSender?'other':'owner',
    ...(code?{refresh_token:'mail-token-test'}:{}),scope:code==='denied'?'openid email':'openid email '+sendScope});
  }
  if(init.body.has('code')){
   const verifier=init.body.get('code_verifier');
   assert.match(verifier,/^[\w-]{43}$/);
   assert.equal(createHash('sha256').update(verifier).digest('base64url'),expectedChallenge);
  }
  if(expireMember&&init.body.get('refresh_token')==='member-refresh')return Response.json({error:'invalid_grant'},{status:400});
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
async function api(session,action,method='GET',body,query={},expect=200,overrideHeaders={}){
 const headers={origin,cookie:Object.entries(session.cookies||{}).map(([k,v])=>k+'='+v).join('; ')};
 if(session.scope)headers['x-workspace']=session.scope;
 Object.assign(headers,overrideHeaders);
 const received=new Map();
 const bytes=[];
 const res=new Writable({write(chunk,encoding,next){bytes.push(chunk);next()}});
 Object.assign(res,{
  statusCode:200,
  status(n){this.statusCode=n;return this},
  setHeader(k,v){
   received.set(k,v);
   if(k==='Set-Cookie')for(const cookie of [v].flat()){
    for(const flag of ['Secure','HttpOnly','SameSite=Lax'])assert(cookie.includes(flag));
    const [key,value]=cookie.split(';')[0].split('=');
    (session.cookies??={})[key]=value;
   }
  },
  redirect(n,url){this.statusCode=n;this.data=url},
  json(data){this.data=data}
 });
 await handler({headers,method,query:{action,...query},body},res);
 assert.match(received.get('Cache-Control'),/no-store/);
 assert.equal(received.get('Cross-Origin-Resource-Policy'),'same-origin');
 assert.equal(received.get('Referrer-Policy'),'no-referrer');
 assert.match(received.get('X-Robots-Tag'),/noindex/);
 assert.equal(res.statusCode,expect,action+' returned '+res.statusCode+' '+JSON.stringify(res.data?.error||res.data||'').slice(0,130));
 return res.data??Buffer.concat(bytes).toString();
}
async function signIn(account,session={},action='login'){
 const auth=await api(session,action,'GET',null,{},302);
 assert(!new URL(auth).searchParams.get('scope').includes('gmail'));
 const params=new URL(auth).searchParams,state=params.get('state');
 assert.match(state,/^[\w-]{43}$/);
 assert.equal(params.get('code_challenge_method'),'S256');
 expectedChallenge=params.get('code_challenge');
 assert.match(expectedChallenge,/^[\w-]{43}$/);
 assert(!params.has('code_verifier'));
 assert.equal(params.get('scope'),action==='member-drive'?'openid email https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.appdata':'openid email');
 assert(!session.cookies.oauth.includes(state));
 const back=await api(session,'callback','GET',null,{state,code:account},303);
 assert.equal(back,origin+'/#tools/today');
 assert(!session.cookies.oauth);
 const current=await api(session,'session');
 session.scope=current.scope;
 return current;
}
const owner={},member={},other={},anon={};
const temporary={};
const fresh=async()=>(new URL(await api(temporary,'login','GET',null,{},302))).searchParams.get('state');
const android={'x-workspace-android':'4.1'};
async function androidFlow(session,action='login',result='owner'){
 const sender=action==='gmail-connect',endpoint=sender?'gmail-callback':'callback';
 const begin=await api(session,action,sender?'POST':'GET',sender?{}:null,{},sender?200:302,android);
 const options=new URL(sender?begin.url:begin).searchParams,state=options.get('state');
 assert.match(state,/^pw41\.[\w-]{43}$/);
 if(sender)challenge=options.get('code_challenge');else expectedChallenge=options.get('code_challenge');
 const browser={};
 const forward=await api(browser,endpoint,'GET',null,{state,code:result},303);
 assert(!browser.cookies);
 assert(forward.startsWith(origin+'/mobile/open#return=')&&!forward.includes('code='));
 const fragment=new URLSearchParams(new URL(forward).hash.slice(1));
 assert.equal(fragment.get('state'),state);
 const headers={...android,'x-workspace-return':fragment.get('return')};
 await api(session,endpoint,'GET',null,{},400,{...headers,'x-workspace-return':'invalid'});
 if(!sender)assert.match(await api({},endpoint,'GET',null,{},303,headers),/drive=timeout/);
 const dest=await api(session,endpoint,'GET',null,{},303,headers);
 assert.match(await api(session,endpoint,'GET',null,{},303,headers),/timeout/);
 return dest;
}
const replay=async(session,state)=>assert.equal(await api(session,'callback','GET',null,{state,code:'unused'},303),origin+'/#workspace/settings?drive=timeout');
const earlier=await fresh(),later=await fresh();
assert.notEqual(later,earlier);
await replay(temporary,earlier);
await replay({},later);
const aging=await fresh(),realClock=Date.now;
try{
 Date.now=()=>realClock()+601000;
 await replay(temporary,aging);
}finally{Date.now=realClock}
const accountBound=await fresh();
await replay({cookies:{...temporary.cookies,admin:'changed-session'}},accountBound);
const denied=(session,action,code=403)=>api(session,action,'GET',null,{},code);
assert.equal((await signIn('owner',owner)).owner,true);
await api(owner,'logout','POST',{}, {},403,{origin:undefined});
await api(owner,'logout','POST',{}, {},403,{origin:'https://another.example'});
assert.equal((await api(owner,'session')).owner,true);
assert.equal((await signIn('member',member)).status,'register');
await denied(member,'register');
await denied(member,'state');
await denied(member,'member-drive');
await api(member,'request-access','POST',{name:'Nova',realName:'A Student',email:'spoof@example.test'});
assert.equal((await api(member,'session')).status,'pending');
await denied(member,'state');
await denied(member,'member-drive');
await api(member,'viewer-link','POST',{}, {},403);
const {users}=await api(owner,'register');
assert.equal(users.length,1);
assert.equal(users[0].email,'member@example.test');
assert.equal(users[0].realName,'A Student');
await api(member,'review-account','POST',{id:users[0].id,decision:'approved'},{},403);
await api(owner,'review-account','POST',{id:users[0].id,decision:'approved'});
const id=users[0].id;
const credentials={loginId:'Nova_22',password:'thirteen tiny green stars'};
const login=(session,body=credentials,status=200)=>api(session,'password-login','POST',body,{},status);
assert.equal((await api(member,'session')).status,'setup');
await denied(member,'member-drive');
await api(member,'set-password','POST',{...credentials,password:'tiny'},{},400);
const before=structuredClone(member);
assert.deepEqual(await api(member,'set-password','POST',credentials),{loginId:'nova_22'});
await denied(before,'state',401);
delete member.scope;
await login(member,{...credentials,password:'a totally incorrect password'},403);
await login(member,{...credentials,loginId:'NOVA_22'});
member.scope=id;
assert.equal((await api(member,'session')).status,'connect');
assert.equal((await signIn('member',member,'member-drive')).status,'active');
assert.equal((await signIn('other',other)).status,'register');
await denied({...member,scope:other.scope},'state',401);
await denied(other,'state');
// Only the current approved member can choose sharing or record activity.
const usage=async()=> (await api(owner,'register')).users.find(u=>u.id===id).usage;
const pref=(s,enabled,expect=200)=>api(s,'usage-sharing','POST',{enabled},{},expect);
const touch=(s,expect=200)=>api(s,'usage-day','POST',{},{},expect);
assert.equal((await api(member,'session')).usageSharing,null);
assert.equal(await usage(),null);
assert.deepEqual(await touch(member),{enabled:false});
await touch(owner,403);
await touch(anon,403);
await touch(other,403);
await touch({...member,scope:other.scope},401);
await pref(owner,true,403);
await api(member,'usage-sharing','POST',{enabled:true,id:other.scope},{},400);
await api(member,'usage-sharing','POST',{enabled:'true'},{},400);
await api(member,'usage-day','POST',{date:'2026-01-23'},{},400);
await api(member,'usage-day','GET',null,{},405);
await api(member,'usage-day','POST',{}, {},403,{origin:'https://another.example'});
await api(member,'usage-day','POST',{}, {},403,{'x-workspace':undefined});
assert.deepEqual(await pref(member,true),{enabled:true});
assert.equal((await api(member,'session')).usageSharing,true);
await api(member,'state');
await api(member,'watermark');
assert.equal((await usage()).active30,0);
assert.equal((await usage()).login30,0);
await login({},credentials);
await login({},credentials);
assert.equal((await usage()).login30,1);
assert.equal((await usage()).active30,0);
assert.deepEqual(await touch(member),{enabled:true});
const directoryDoc=[...docs.values()].find(d=>d.state.users);
const beforeDuplicate=directoryDoc.revision;
await touch(member);
assert.equal(directoryDoc.revision,beforeDuplicate);
const summary=await usage();
assert.equal(summary.active30,1);
assert.equal(summary.streak,1);
assert.equal(summary.week.at(-1).signed,true);
assert.equal(summary.week.at(-1).used,true);
assert.deepEqual(Object.keys(summary).sort(),['active30','active7','coveredDays','lastActive','lastLogin','login30','login7','loginStreak','streak','week']);
assert.doesNotMatch(JSON.stringify(summary),/password|display|tracker|ipAddress|userAgent|@|T\d\d:/);
assert(!('usage' in await api(member,'session')));
assert(!('usage' in (await api(member,'state')).state));
assert.deepEqual(await pref(member,false),{enabled:false});
assert.equal(await usage(),null);
assert.equal(directoryDoc.state.users.find(r=>r.id===id).usage,false);
await touch(member);
await login({},credentials);
assert.equal(await usage(),null);
await pref(member,true);
await touch(member);
assert.equal((await usage()).login30,0);
console.log('Owner-only activity, inactive defaults, scoped opt-in, no retrospective data and erasure passed.');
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
await api(member,'usage-day','POST',{},view,403);
assert.doesNotMatch(JSON.stringify(await read()),/usageSharing|active30|login30|lastActive|"usage"/);
assert.deepEqual((await read()).projectCatalog,[]);
assert.equal((await read()).watermark,'Creator');
assert(!('watermark' in await api(anon,'public','GET',null,own)));
await api(member,'state','PUT',{},view,403);
await api(anon,'public','GET',null,{view:'invalid'},410);
await api(anon,'state','GET',null,view,403);
state.tracker.groups.push({id:'first',name:'My project',kind:'Projects',listed:true,summary:'Original'});
state.tracker.groups.push({id:'second',name:'Private project',kind:'Projects'});
state.tracker.profile.name='New display name';
state.tracker.planner={version:1,entries:[{id:'evt',task:false,category:'Study',day:'2026-12-23',name:'Private study slot',at:900,to:960}],minutes:25,days:{'2026-12-23':{mood:3,workout:35,exercise:'Private workout',steps:1200}}};
state.tracker.tasks=[{id:'task1',name:'Private task example',start:'2026-01-01',done:''}];
await save();
assert.equal((await api(member,'state')).state.tracker.tasks[0].name,'Private task example');
assert.deepEqual((await api(member,'state')).state.tracker.planner,state.tracker.planner);
assert.doesNotMatch(JSON.stringify(await read()),/Private workout|Private study slot|Private task example|"planner"|"mood"/);
delete state.tracker.planner;
delete state.tracker.tasks;
await save();
assert.equal((await api(member,'state')).state.tracker.tasks.length,1);
assert.equal((await api(member,'state')).state.tracker.planner.days['2026-12-23'].mood,3);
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
assert.doesNotMatch(JSON.stringify(feed),/example.test|A Student|Private project|Private task example|fileId|google_credential|stateId/);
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
const auth=await db.query('select * from personal_workspace_auth where account_id=$1',[id]);
assert.equal(auth.rows[0].login_id,'nova_22');
assert(!JSON.stringify(auth.rows).includes(credentials.password));
assert(!JSON.stringify(await api(owner,'register')).includes('password_hash'));
const googleOnly={};
assert.equal((await signIn('member',googleOnly)).status,'password');
await denied(googleOnly,'state');
await touch(googleOnly,403);
await pref(googleOnly,true,403);
await denied(googleOnly,'member-drive');
await api(googleOnly,'public','GET',null,{mine:'1'},403);
await api(googleOnly,'set-password','POST',credentials,{},403);
await api(other,'set-password','POST',credentials,{},403);
await api(other,'request-access','POST',{name:'Other',realName:'Other Member'});
await api(owner,'review-account','POST',{id:other.scope,decision:'approved'});
await api(other,'set-password','POST',credentials,{},409);
const control=(operation,session=owner,expect=200)=>api(session,'manage-account','POST',{id,operation},{},expect);
await control('pause',member,403);
const request={id,amount:'89.50',url:'https://pay.example/request',due:'2027-01-21',email:'forged@example.com'};
const mail=(session,expect=200,body=request)=>api(session,'payment-request','POST',body,{},expect);
await mail(owner,503);
assert.equal((await api(owner,'register')).gmail.configured,false);
process.env.GMAIL_CLIENT_ID='gmail-client';
process.env.GMAIL_CLIENT_SECRET='gmail-secret';
await mail(owner,409);
await mail(member,403);
for(const op of ['gmail-connect','gmail-disconnect']){
 await api(member,op,'POST',{}, {},403);
 await api(anon,op,'POST',{}, {},403);
}
await api(member,'gmail-callback','GET',null,{},403);
async function begin(){
 const {url}=await api(owner,'gmail-connect','POST',{});
 const options=new URL(url).searchParams;
 assert.equal(options.get('login_hint'),ownerEmail);
 assert.equal(options.get('scope'),'openid email '+sendScope);
 assert.equal(options.get('access_type'),'offline');
 assert.equal(options.get('client_id'),'gmail-client');
 assert.equal(options.get('code_challenge_method'),'S256');
 assert(!url.includes('gmail-secret'));
 challenge=options.get('code_challenge');
 return options.get('state');
}
const finish=(state,code='owner',session=owner)=>api(session,'gmail-callback','GET',null,{state,code},303);
const outcome=key=>origin+'/#workspace/register?gmail='+key;
assert.equal(await finish('invalid'),outcome('timeout'));
const stale=await begin();
const switched={};
await signIn('owner',switched);
switched.cookies.gmail_oauth=owner.cookies.gmail_oauth;
assert.equal(await finish(stale,'owner',switched),outcome('timeout'));
assert.equal(await finish(await begin(),'wrong'),outcome('owner'));
assert.equal(await finish(await begin(),'denied'),outcome('permission'));
const good=await begin();
assert.equal(await finish(good),outcome('connected'));
assert.equal(await finish(good),outcome('timeout'));
const dashboard=await api(owner,'register');
assert.equal(dashboard.gmail.connected,true);
assert(!JSON.stringify(dashboard).includes('gmailGrant'));
assert(!JSON.stringify([...docs.values()]).includes('mail-token-test'));
assert.equal(sent.length,0);
await mail(owner,400,{...request,url:'javascript:bad'});
await mail(owner,400,{...request,amount:'-100'});
wrongSender=true;
await mail(owner,502);
wrongSender=false;
rejectMail=true;
await mail(owner,502);
rejectMail=false;
assert.equal((await mail(owner)).accepted,true);
assert.equal((await mail(owner)).duplicate,true);
assert.equal(sent.length,1);
assert(sent[0].headers.includes('From: Personal Workspace <'+ownerEmail+'>'));
assert(sent[0].headers.includes('Reply-To: '+ownerEmail));
assert(sent[0].headers.includes('To: member@example.test'));
assert(!sent[0].headers.includes('forged'));
assert.match(sent[0].text,/89\.50/);
assert(sent[0].text.includes(request.url));
assert(!JSON.stringify(await read()).includes('89.50'));
rejectMail='timeout';
await mail(owner,409,{...request,amount:'100'});
rejectMail=false;
await mail(owner,409,{...request,amount:'100'});
await mail(owner,200,{...request,amount:'110'});
assert.equal((await mail(owner)).duplicate,true);
assert.equal(sent.length,2);
const bank={holder:'Test Member',account:'001234567891',bank:'Example Bank',ifsc:'TEST0123456'};
const flex={...request,url:'',upi:'example@bank'};
for(const invalid of [{upi:''},{upi:'a@b\r\nBcc: abc@example.org'},{bank:'Example Bank'},{...bank,ifsc:'oops'}])await mail(owner,400,{...flex,...invalid});
await mail(member,403,flex);
await mail(owner,200,flex);
assert(sent.at(-1).text.includes('example@bank')&&!sent.at(-1).text.includes('Payment link'));
await mail(owner,200,{...flex,upi:'',...bank});
assert(sent.at(-1).text.includes(bank.account)&&!sent.at(-1).text.includes('UPI ID'));
await mail(owner,200,{...flex,...bank});
assert(sent.at(-1).text.includes('example@bank')&&sent.at(-1).text.includes(bank.ifsc));
assert((await mail(owner,200,{...flex,...bank})).duplicate);
assert.equal(sent.length,5);
const device={};
assert.equal(await androidFlow(device),origin+'/#tools/today');
assert.equal(await androidFlow(device,'gmail-connect'),outcome('connected'));
console.log('Android Google and sender returns require a sealed response and the initiating app cookie.');
assert(!JSON.stringify([...docs.values()]).includes(bank.account));
await api(owner,'gmail-disconnect','POST',{});
assert.equal((await api(owner,'register')).gmail.connected,false);
await mail(owner,409,{...request,amount:'120'});
const originalId=(await api(member,'state')).state.tracker.profile.name;
expireMember=true;
await denied(member,'state',409);
assert.equal((await api(member,'session')).status,'connect');
expireMember=false;
assert.equal((await signIn('member',member,'member-drive')).status,'active');
assert.equal((await api(member,'state')).state.tracker.profile.name,originalId);
console.log('OAuth state lifetime, flow binding, PKCE, origin, cookie and cache controls passed.');
console.log('Owner-only Gmail OAuth, protected credentials, payment emails, ambiguous retries and Drive reconnection passed.');
// A revoked cookie cannot be replayed. Other devices retain their sessions.
const otherOwner={},otherMember={};
await signIn('owner',otherOwner);
await login(otherMember);
otherMember.scope=id;
await api(otherOwner,'logout','POST',{}, {},403,{'sec-fetch-site':'cross-site'});
await api(otherOwner,'logout','DELETE',{}, {},405);
for(const device of [otherOwner,otherMember]){
 const old=structuredClone(device);
 await api(device,'logout','POST');
 assert.equal(device.cookies.admin,'');
 await denied(structuredClone(old),'state',401);
 await api(structuredClone(old),'viewer-link','POST',{}, {},401);
 await api(structuredClone(old),'revoke-viewers','POST',{}, {},401);
 const signedOut=await api(structuredClone(old),'session');
 assert.equal(signedOut.admin,false);
 assert.equal(signedOut.scope,null);
 assert(!signedOut.email);
 await api(structuredClone(old),'logout','POST');
 await api(structuredClone(old),'public');
}
const expired=await db.query('SELECT * FROM personal_workspace_revocations');
assert.equal(expired.rows.length,2);
for(const record of expired.rows){
 assert.deepEqual(Object.keys(record).sort(),['expires_at','token_digest']);
 assert.match(record.token_digest,/^[a-f0-9]{64}$/);
}
const realFetch=neonConfig.fetchFunction;
try{
 neonConfig.fetchFunction=async()=>{throw Error('storage error')};
 await denied(owner,'state',503);
 await api(owner,'logout','POST',{}, {},503);
 await api(anon,'public');
}finally{neonConfig.fetchFunction=realFetch}
assert.equal((await api(owner,'session')).owner,true);
await api(member,'state');
await api(member,'state','PUT',{state,revision:['"1"']},{},400);
await api(member,'state','PUT',{state,revision:'"bad\r\nheader"'},{},400);
const makeViewer=async s=>({view:token(await api(s,'viewer-link','POST'))});
const mine=await makeViewer(owner),first=await makeViewer(member),second=await makeViewer(member);
await api(anon,'revoke-viewers','POST',{}, {},401);
await api(member,'revoke-viewers','POST',{}, first,403);
await api(member,'revoke-viewers','GET',null,{},405);
await api(member,'revoke-viewers','POST',{}, {},403,{origin:'https://different.example'});
await api({...member,scope:'owner'},'revoke-viewers','POST',{}, {},401);
await api(anon,'public','GET',null,first);
await api(member,'revoke-viewers','POST',{account:'owner'});
for(const old of [first,second]){
 for(const op of ['public','pdf','media','note-file'])await api(anon,op,'GET',null,old,410);
}
await api(anon,'public','GET',null,mine);
const renewed=await makeViewer(member);
await api(owner,'revoke-viewers','POST',{account:id});
await api(anon,'public','GET',null,mine,410);
await api(anon,'public','GET',null,renewed);
await api(anon,'public','GET',null,await makeViewer(owner));
await api(anon,'public');
console.log('Server sign-out, independent devices, unavailable storage, scope checks and early viewer revocation passed.');
const revoked={view:token(await api(member,'viewer-link','POST'))};
await control('pause');
assert.equal(await usage(),null);
await touch(member,401);
await denied(member,'state',401);
await login({},credentials,403);
const blocked={};
assert.equal((await signIn('member',blocked)).status,'paused');
await api(blocked,'request-access','POST',{name:'Again',realName:'Test'},{},409);
await api(blocked,'set-password','POST',credentials,{},403);
await api(anon,'public','GET',null,revoked,403);
await control('resume');
await denied(member,'state',401);
await api(anon,'public','GET',null,revoked,410);
await login(member);
await api(member,'state');
await control('discontinue');
await denied(member,'state',401);
await login({},credentials,403);
await control('resume');
await login(member);
const item={id:'file1',fileId:'drive1',visible:true};
const prior={index:[item]};
for(const index of [[{...item,visible:'true'}],[{...item,fileId:'state'}],[{...item,fileId:['drive1']}],[item,{...item,id:'file2'}]]){
 await assert.rejects(()=>checkMemberFiles('token','state',{index},prior),e=>e.status===400);
}
const beforeResetLink=await makeViewer(member);
await control('reset');
await api(anon,'public','GET',null,beforeResetLink,410);
await denied(member,'state',401);
await login({},credentials,403);
const reset={};
assert.equal((await signIn('member',reset)).status,'reset');
const changed={...credentials,password:'one new memorable passphrase'};
await api(reset,'set-password','POST',changed);
await login({},credentials,403);
await login(member,changed);
const recover={};
assert.equal((await signIn('member',recover,'recover')).status,'reset');
const beforeRecovery=await makeViewer(member);
await api(recover,'set-password','POST',{...credentials,password:'short'}, {},400);
await api(anon,'public','GET',null,beforeRecovery);
await api(recover,'set-password','POST',credentials);
await api(anon,'public','GET',null,beforeRecovery,410);
await denied(member,'state',401);
await login(member);
const activeLink={view:token(await api(member,'viewer-link','POST'))};
await control('delete');
await denied(member,'state',401);
await login({},credentials,403);
await api(anon,'public','GET',null,activeLink,403);
for(const table of ['personal_workspace_auth','personal_workspace_logins'])
 assert.equal((await db.query('select * from '+table+' where account_id=$1',[id])).rows.length,0);
assert(!(await api(owner,'register')).users.some(u=>u.id===id));
assert([...docs.values()].some(d=>d.account==='member'&&d.state.tracker.profile.name==='New display name'));
assert.equal((await signIn('member',{})).status,'register');
for(let i=0;i<9;i++)await login({},{...credentials,loginId:'missing'},i<8?403:429);
await db.close();
console.log('Required passwords, Google recovery, owner controls, payment requests, rate limits and revoked access passed.');
console.log('Workspace approval, Drive isolation, Neon login storage, viewer updates, note review, watermark and 12-hour expiry passed.');
