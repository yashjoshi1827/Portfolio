import assert from 'node:assert/strict';
import handler from '../api/portfolio.js';
import {folderPath} from '../dist/filing.js';
import {createHash} from 'node:crypto';

const origin='https://portfolio.example';
Object.assign(process.env,{PORTFOLIO_ORIGIN:origin+'/',DRIVE_STATE_ID:'original',SESSION_SECRET:'s'.repeat(48),GOOGLE_CLIENT_ID:'client',GOOGLE_CLIENT_SECRET:'secret',GOOGLE_REFRESH_TOKEN:'old'});
delete process.env.DRIVE_RECONNECT;
const tracker={version:1,habits:[],groups:[
 {id:'s',kind:'Notes',domain:'ECE',name:'Antennas'},
 {id:'u',kind:'Notes',parent:'s',name:'Unit 1'},
 {id:'p',kind:'Study Material',name:'VLSI'},
 {id:'app',kind:'Software',name:'MATLAB'},
 {id:'topic',kind:'Software',name:'Control',parent:'app'}
]};
const file={name:'Theory.pdf',type:'application/pdf',id:'lesson',link:'u',kind:'Notes',noteDate:'2026-12-09'};
const state={version:1,tracker,index:[{id:'lesson',fileId:'appdata',visible:false}],records:{notes:[],announcements:[],goals:[],logs:[],files:[file]}};
assert.deepEqual(folderPath(file,tracker),['Notes','ECE','Antennas','Unit 1','Daily notes','2026-12']);
assert.deepEqual(folderPath({...file,final:true},tracker),['Notes','ECE','Antennas','Unit 1','Compiled']);
assert.deepEqual(folderPath({...file,noteDate:null},tracker),['Notes','ECE','Antennas','Unit 1','Reference notes']);
assert.deepEqual(folderPath({link:'topic',name:'code.zip'},tracker),['Software','MATLAB','Control','Archives']);
assert.deepEqual(folderPath({link:'p',url:'https://example.org'},tracker),['Study Material','VLSI','Links']);
assert.deepEqual(folderPath({project:'rc-car',type:'video/mp4'},tracker),['Projects','RC Car','Videos']);
assert.deepEqual(folderPath({gallery:true,type:'application/pdf'},tracker),['Articles','PDFs']);
let challenge;
let cookies={},grant,owner=true,scope=true,workspace=true,transfers=0,updates=0,managed=true,created=[];
const before=globalThis.fetch;
const json=Response.json.bind(Response);
globalThis.fetch=async (input,init={})=>{
 const u=new URL(input),method=init.method||'GET',args=u.searchParams;
 if(u.hostname==='oauth2.googleapis.com'){
  const refresh=init.body.get('refresh_token');
  if(!refresh){
   assert.equal(createHash('sha256').update(init.body.get('code_verifier')).digest('base64url'),challenge);
  }
  if(refresh==='old')return json({error:'invalid_grant'},{status:400});
  if(refresh)assert.equal(refresh,'new-private-grant');
  return json({access_token:'new-access',expires_in:3600,refresh_token:'new-private-grant',scope:scope?'openid email https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/drive.file':'openid email'});
 }
 if(u.hostname==='www.googleapis.com'&&args.get('upload_id')==='test'){
  assert.equal(init.redirect,'error');
  assert.equal(method,'PUT');assert.equal(await new Response(init.body).text(),'older PDF');transfers++;return json({id:'visible-copy'});
 }
 assert.equal(init.headers.Authorization,'Bearer new-access');
 if(u.pathname.endsWith('/userinfo'))return json({email:owner?'yashjoshi1827@gmail.com':'nobody@example.com',verified_email:true});
 if(args.has('q')){
  const q=args.get('q');
  if(q.startsWith('name ='))return json({files:grant?[{id:'grant'}]:[]});
  if(q.includes('studioItem'))return json({files:transfers?[{id:'visible-copy'}]:[]});
  const existing=created.find(d=>q.includes(d.appProperties.studioFolder));
  return json({files:existing?[{id:existing.id}]:[]});
 }
 if(args.get('fields')==='etag')return json({etag:'"v1"'});
 if(u.pathname.endsWith('/original'))return args.has('alt')?json(state):json({id:'original',spaces:['appDataFolder'],trashed:!workspace});
 if(u.pathname.endsWith('/grant')){
  if(method==='PATCH'){grant=init.body;return json({id:'grant'})}
  return new Response(grant);
 }
 if(u.pathname.endsWith('/appdata'))return args.has('alt')?new Response('older PDF'):json({name:file.name,spaces:['appDataFolder']});
 if(u.pathname.endsWith('/visible-copy')){
  if(method==='PATCH'){
   assert.equal(args.get('removeParents'),'previous');
   assert.equal(args.get('addParents'),created.at(-1).id);
   updates++;return json({id:'visible-copy'});
  }
  return json({parents:['previous'],appProperties:{studioItem:createHash('sha256').update('original:lesson').digest('hex')}});
 }
 if(u.pathname.endsWith('/previous'))return json({appProperties:managed?{studioFolder:'managed'}:{}});
 if(args.get('uploadType')==='resumable')return new Response('',{headers:{location:'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=test'}});
 if(method==='POST'){
  const data=JSON.parse(init.body);
  if(data.name.startsWith('studio-grant-'))return json({id:'grant'});
  data.id='dir-'+created.length;created.push(data);
  return json({id:data.id});
 }
 throw Error('Unexpected mock call '+u.pathname);
};
async function request(action,query={},body,jar=cookies){
 const headers={origin,cookie:Object.entries(jar).map(([k,v])=>k+'='+v).join('; ')};
 const result={code:200,setHeader(k,v){
  if(k==='Set-Cookie')for(const row of [v].flat()){const [key,value]=row.split(';')[0].split('=');jar[key]=value}
 },redirect(code,url){this.code=code;this.url=url},status(n){this.code=n;return this},json(data){this.data=data}};
 await handler({headers,method:body?'POST':'GET',query:{action,...query},body},result);
 return result;
}
async function consent(wrong=false){
 const first=await request('folders');
 const params=new URL(first.url).searchParams;
 assert.equal(params.get('code_challenge_method'),'S256');
 challenge=params.get('code_challenge');
 assert.match(challenge,/^[\w-]{43}$/);
 assert.equal(params.get('redirect_uri'),origin+'/api/portfolio?action=callback');
 const result=await request('callback',{code:'fixture',state:wrong?'not-valid':params.get('state')});
 assert.equal(result.code,303);return result.url.split('drive=')[1];
}
try{
 assert.equal((await request('public')).code,502);
 assert.equal(await consent(true),'timeout');
 owner=false;assert.equal(await consent(),'owner');assert.ok(!cookies.admin);
 owner=true;scope=false;assert.equal(await consent(),'permission');assert.equal(grant,undefined);
 scope=true;workspace=false;assert.equal(await consent(),'workspace');assert.equal(grant,undefined);
 workspace=true;assert.equal(await consent(),'renewed');assert.ok(grant&&!grant.includes('new-private-grant'));
 assert.equal(created[0].name,'Portfolio Studio');
 assert.equal((await request('folders-status')).data.repair,true);
 assert.equal((await request('repair-value',{},{},{})).code,403);
 const recovery=(await request('repair-value',{},{})).data.value;
 assert.ok(recovery&&!recovery.includes('new-private-grant'));
 process.env.DRIVE_RECONNECT=recovery;
 cookies={};
 assert.equal((await request('public')).code,200);
 assert.equal(await consent(),'connected');
 assert.equal((await request('folders-status')).data.repair,false);
 const organize=(revision='"v1"')=>request('arrange',{},{id:file.id,revision});
 assert.equal((await organize('"new"')).code,409);
 assert.equal((await organize()).data.fileId,'visible-copy');
 assert.deepEqual(created.map(d=>d.name),['Portfolio Studio',...folderPath(file,tracker)]);
 assert.equal((await organize()).data.fileId,'visible-copy');
 assert.equal(transfers,1);
 state.index[0]={id:file.id,visible:true,fileId:'visible-copy'};
 managed=false;assert.equal((await organize()).data.skipped,true);assert.equal(updates,0);
 managed=true;assert.equal((await organize()).data.fileId,'visible-copy');assert.equal(updates,1);
 assert.equal((await request('arrange',{},{id:file.id,revision:'"v1"'},{})).code,401);
 console.log('Drive recovery and arrangement passed using simulated OAuth, workspace, copy and refile responses.');
}finally{globalThis.fetch=before}
