import {projectAreas,projectArea,acceptsProjectFile,projectMime} from '../dist/project-sections.js';
import {projectExhibits} from '../dist/project-panel.js';
import assert from 'node:assert/strict';
import {Writable} from 'node:stream';
import handler,{published} from '../api/portfolio.js';
import {validate} from '../dist/quest-model.js';
import {devices,verifyKey} from '../lib/devices.js';
import {categoryFolders} from '../lib/drive-folders.js';

Object.assign(process.env,{SESSION_SECRET:'t'.repeat(48),GOOGLE_REFRESH_TOKEN:'fixture',DRIVE_STATE_ID:'workspace',PORTFOLIO_ORIGIN:'https://portfolio.example'});
const state={version:1,tracker:{version:1,habits:[],profile:{name:'Engineer',privateEmail:'secret',photo:'data:image/svg+xml,bad',githubUser:'bad/path'}},records:{files:[
 {id:'clip',name:'test.mp4',type:'video/mp4',shared:true,caption:'v1',link:'secret'},
 {id:'doc',name:'draft.pdf',type:'application/pdf',shared:false},
 {id:'zip',name:'skip.zip',type:'application/zip',shared:true},
 {id:'gone',type:'image/jpeg',shared:true,_deleted:true},
 {id:'link',type:'text/html',shared:true}
]}};
state.index=state.records.files.map(f=>({id:f.id,fileId:'secret-'+f.id}));
const pub=published(state);
assert.deepEqual(pub.gallery.map(f=>f.id),['clip']);
assert.deepEqual(pub.profile,{name:'Engineer'});
assert.deepEqual(validate(state.tracker).profile,pub.profile);
assert(!JSON.stringify(pub).includes('secret'));
const originalFetch=global.fetch,originalClock=Date.now;
let now=originalClock(),record,rev=1,deleted=false,reads=0;
Date.now=()=>now;
const json=obj=>Response.json(obj);
global.fetch=async (url,init={})=>{
 const u=new URL(url);
 if(u.hostname==='oauth2.googleapis.com')return json({access_token:'access',expires_in:3600});
 if(u.pathname.endsWith('/userinfo'))return json({email:'yashjoshi1827@gmail.com',verified_email:true});
 if(u.pathname.endsWith('/workspace'))return json(u.searchParams.has('alt')?state:{etag:'"1"'});
 if(u.pathname.endsWith('/secret-clip')){
  ++reads;assert.equal(init.headers.Range,'bytes=3-5');
  return new Response('abc',{status:206,headers:{'Content-Range':'bytes 3-5/8','Content-Length':'3'}});
 }
 if(u.searchParams.get('uploadType')==='multipart'){
  record=JSON.parse(init.body.split('\r\n')[7]);deleted=false;rev++;
  return json({id:'device1'});
 }
 if(u.pathname.endsWith('/device1')){
  if(deleted)return new Response(null,{status:404});
  if(init.method==='DELETE'){deleted=true;return new Response(null,{status:204})}
  if(init.method==='PUT'){
   if(init.headers['If-Match']!=='"'+rev+'"')return new Response(null,{status:412});
   record=JSON.parse(init.body);rev++;
  }
  return json(u.searchParams.has('alt')?record:{etag:'"'+rev+'"'});
 }
 if(u.searchParams.get('spaces')==='appDataFolder')return json({files:[{id:'device1'}]});
 throw Error('Unexpected Drive request');
};
async function req(action,method='GET',auth='',id){
 const output=[];
 const res=new Writable({write(chunk,enc,cb){output.push(chunk);cb()}});
 res.headers={};res.code=200;res.status=n=>{res.code=n;return res};res.setHeader=(k,v)=>res.headers[k]=v;res.json=x=>res.data=x;
 await handler({query:{action,id},method,headers:{authorization:'Bearer '+auth,range:'bytes=3-5'}},res);
 res.content=Buffer.concat(output).toString();return res;
}
try{
 for(const id of ['doc','zip','gone','link','missing'])assert.equal((await req('media','GET','',id)).code,404);
 assert.equal(reads,0);
 const video=await req('media','GET','','clip');
 assert.equal(video.code,206);assert.equal(video.headers['Content-Range'],'bytes 3-5/8');assert.equal(video.content,'abc');
 state.records.files[0].shared=false;
 assert.equal((await req('media','GET','','clip')).code,404);
 assert.equal(reads,1);
 const pair=async()=>(await devices('access','pair',{})).token;
 const first=await pair();now+=601000;
 assert.equal((await req('device-exchange','POST',first)).code,401);
 const code=await pair();
 assert.throws(()=>verifyKey('device',code));
 assert(!code.includes(record.hash));
 const duplicate=await Promise.all([1,2].map(()=>req('device-exchange','POST',code)));
 assert.deepEqual(duplicate.map(r=>r.code).sort(),[200,401]);
 const login=duplicate.find(r=>r.code===200).data;
 assert.equal((await req('device-exchange','POST',code)).code,401);
 assert.equal((await req('state','GET',login.token)).code,200);
 assert.equal((await req('pair','POST',login.token)).code,403);
 assert.equal((await req('revoke','POST',login.token)).code,403);
 assert.equal((await req('devices','GET',login.token)).code,403);
 now+=48*3600000;
 assert.equal((await req('state','GET',login.token)).code,401);
 const again=await req('device-refresh','POST',login.deviceKey);
 assert.equal(again.code,200);
 assert.equal((await req('state','GET',again.data.token)).code,200);
 await assert.rejects(devices('access','revoke',{id:'workspace'}));
 await devices('access','revoke',{id:'device1'});
 assert.equal((await req('device-refresh','POST',login.deviceKey)).code,401);
 now+=901000;
 assert.equal((await req('state','GET',again.data.token)).code,401);
 const folders=new Map();
 global.fetch=async (url,init)=>{
  if(init.method==='POST'){
   const data=JSON.parse(init.body);
   assert(!folders.has(data.appProperties.studioFolder));
   folders.set(data.appProperties.studioFolder,data.name);return json({id:data.name});
  }
  const q=new URL(url).searchParams.get('q');
  const name=[...folders.entries()].find(([k])=>q.includes(k))?.[1];
  return json({files:name?[{id:name}]:[]});
 };
 const links=await categoryFolders('fake');
 assert.equal(links.length,6);assert.deepEqual(await categoryFolders('fake'),links);assert.equal(folders.size,7);
 console.log('Passed simulated Drive tests for 48-hour renewal, one-time codes, revocation, folder reuse, profile filtering, video ranges and unpublishing.');
}finally{global.fetch=originalFetch;Date.now=originalClock}

const {changeGroup,reorderGroup,groups,folderPath}=await import('../dist/filing.js');
const group=(id,kind,parent='',domain='')=>({id,name:id,kind,parent,domain});
const tracker={version:1,habits:[],groups:[group('prototype','Projects'),group('analog','Notes','','ECE'),group('digital','Notes','','ECE'),group('two','Notes','analog'),group('one','Notes','analog')]};
const snapshot={tracker,records:{logs:[{id:'l1',published:{title:'Progress',project:'prototype'}}],files:[{id:'video',type:'video/mp4',shared:true,project:'prototype'}]},index:[{id:'video'}]};
assert(!published(snapshot).projectCatalog.some(p=>p.name==='prototype'));
changeGroup(tracker,'prototype',{name:'New prototype',listed:true,summary:'Test'});
changeGroup(tracker,'rc-car',{name:'Robotics project'});
assert(published(snapshot).projectCatalog.some(p=>p.name==='New prototype'));
assert.equal(groups(tracker).filter(g=>g.id==='rc-car').length,1);
assert.equal(published(snapshot).logs[0].published.project,'prototype');
reorderGroup(tracker,'one',-1);
assert.deepEqual(groups(validate(tracker)).filter(g=>g.parent==='analog').map(g=>g.id),['one','two']);
changeGroup(tracker,'two',{parent:'digital',name:'New unit'});
assert.deepEqual(folderPath({link:'two'},validate(tracker)),['Notes','ECE','digital','New unit','Reference notes']);
assert.throws(()=>changeGroup(tracker,'one',{parent:'prototype'}));
changeGroup(tracker,'prototype',{removed:true});
assert(!groups(validate(tracker)).some(g=>g.id==='prototype'));
assert.equal(published(snapshot).logs.length,0);
assert.equal(published(snapshot).gallery.length,0);
changeGroup(tracker,'prototype',{removed:false});
assert.equal(published(snapshot).logs[0].published.title,'Progress');
assert.equal(published(snapshot).gallery[0].id,'video');
console.log('Passed project visibility, archive, restore, linked journals, unit order and subject moves.');

const assets={reports:'plan.pdf',schematics:'control.kicad_sch',code:'firmware.ino',simulations:'test.slx',video:'demo.webm',other:'BOM.zip'};
const workspace={tracker:{personal:true,groups:[{id:'rover',name:'Rover',kind:'Projects',listed:true}]},index:[],records:{files:[]}};
for(const [area,name] of Object.entries(assets)){
 const f={name,id:area,project:'rover',type:projectMime({name}),projectDetail:'private observation',reportStatus:'submitted',revisionLabel:'private rev'};
 assert.equal(projectArea(f),area);
 f.projectArea=area;
 assert(acceptsProjectFile(area,f));
 assert.deepEqual(folderPath(f,workspace.tracker),['Projects','Rover',projectAreas[area].folder]);
 workspace.records.files.push(f);
 workspace.index.push({id:f.id,fileId:'private-'+area});
}
assert(!acceptsProjectFile('reports',{name:'firmware.ino'}));
assert(!acceptsProjectFile('video',{name:'image.png'}));
assert.equal(projectArea({projectArea:'schematics',name:'plan.pdf'}),'schematics');
assert.deepEqual(published(workspace).gallery,[]);
for(const f of workspace.records.files)f.shared=true;
const shared=published(workspace);
assert.deepEqual(shared.gallery.map(x=>x.projectArea).sort(),['code','reports','video']);
assert(!/private|submitted|revisionLabel|projectDetail/.test(JSON.stringify(shared)));
const markup=projectExhibits('rover',shared.gallery,(action,id)=>action+'?id='+id);
assert.match(markup,/Reports/);
assert.match(markup,/Video journal/);
assert.match(markup,/media\?id=video/);
assert.equal(projectExhibits('other',shared.gallery,()=>''),'');
workspace.records.files[0].shared=false;
assert(!published(workspace).gallery.some(f=>f.id==='reports'));
workspace.tracker.groups[0].listed=false;
assert(published(workspace).gallery.every(f=>!f.project));
workspace.tracker.groups[0].removed=true;
assert.equal(published(workspace).gallery.length,0);
console.log('Project grouping, private reports, Drive filing, source files and viewer sharing passed.');
