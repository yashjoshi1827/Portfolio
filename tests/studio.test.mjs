import assert from 'node:assert/strict';
import handler,{published} from '../api/portfolio.js';

import {profile} from '../dist/data.js';
import {readFileSync} from 'node:fs';
const state={version:1,index:[],tracker:{habits:[]},records:{goals:[{title:'Private goal'}],notes:[{id:'note',title:'Private draft',published:{title:'Approved title',markdown:'Approved body',internal:'private'}}],logs:[],announcements:[],files:[{id:'draft',type:'application/pdf',gallery:true},{id:'public',type:'application/pdf',gallery:true,shared:true,name:'Published paper'},{id:'deleted',type:'application/pdf',gallery:true,shared:true,_deleted:true}]}};
assert.equal(profile.cgpa,'7.89');const pub=published(state);assert.deepEqual(pub.pdfs.map(x=>x.id),['public']);assert.ok(!JSON.stringify(pub).includes('Private'));assert.equal(pub.notes[0].published.internal,undefined);
async function simulate(action,method='GET',id){
 const res={code:200,setHeader(){},status(n){this.code=n;return this},json(v){this.data=v}};await handler({query:{action,id},method,headers:{}},res);return res;
}
for(const [action,method] of [['state','GET'],['state','PUT'],['attachment','GET'],['upload','POST'],['pair','POST'],['mobile','GET']])assert.equal((await simulate(action,method)).code,401);
Object.assign(process.env,{GOOGLE_REFRESH_TOKEN:'fixture',DRIVE_STATE_ID:'manifest'});
const previous=globalThis.fetch;
try{
 globalThis.fetch=async u=>{u=String(u);if(u.includes('oauth2.googleapis.com/token'))return Response.json({access_token:'mock',expires_in:3600});if(u.includes('/userinfo'))return Response.json({email:'yashjoshi1827@gmail.com',verified_email:true});if(u.includes('fields=etag'))return Response.json({etag:'"v1"'});if(u.includes('/manifest?alt=media'))return Response.json(state);throw Error('Unexpected upstream read')};
 assert.equal((await simulate('pdf','GET','draft')).code,404);assert.equal((await simulate('pdf','GET','deleted')).code,404);
 assert.equal((await simulate('public')).data.pdfs.length,1);
}finally{globalThis.fetch=previous}
console.log('Studio checked: grades, private-state authorization and public PDF filtering.');

const {storeGrant,beginUpload}=await import('../lib/drive-folders.js');
const meta={name:'Class 1.pdf',id:'unique',type:'application/pdf',path:['Notes','ECE','Antenna','Unit 1']};
try {
 let grant, parent, names=[];
 const safeUpload='https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=test';
 let location=safeUpload;
 globalThis.fetch=async (u,init)=>{
   const url=new URL(u);
   if(url.hostname==='oauth2.googleapis.com'){
     assert.equal(init.body.get('refresh_token'),'private-test-grant');
     return Response.json({access_token:'folders',expires_in:3600});
   }
   if(url.searchParams.has('q'))return Response.json({files:grant&&url.searchParams.get('q').startsWith('name =')?[{id:'grant'}]:[]});
   if(init.method==='PATCH'){grant=init.body;return Response.json({id:'grant'})}
   if(url.searchParams.get('alt')==='media')return new Response(grant);
   const data=JSON.parse(init.body);
   if(data.name.startsWith('studio-grant-'))return Response.json({id:'grant'});
   if(data.mimeType==='application/vnd.google-apps.folder'){
     assert.equal(data.parents[0],parent);
     assert.equal(init.headers.Authorization,'Bearer folders');
     names.push(data.name);
     parent='folder-'+names.length;
     return Response.json({id:parent});
   }
   assert.equal(data.parents[0],parent);
   assert.equal(init.redirect,'error');
   return new Response('',{headers:{location}});
 };
 parent='appDataFolder';
 for(location of ['invalid',safeUpload.replace('https:','http:'),safeUpload.replace('googleapis.com','example.org'),safeUpload.split('?')[0]]){
  await assert.rejects(()=>beginUpload('original',meta),/Could not start Drive upload/);
 }
 location=safeUpload;
 assert.equal((await beginUpload('original',meta)).visible,false);
 await storeGrant('original',{refresh_token:'private-test-grant',scope:'https://www.googleapis.com/auth/drive.file'});
 assert.ok(!grant.includes('private-test-grant'));
 parent='root';
 assert.equal((await beginUpload('original',meta)).visible,true);
 assert.deepEqual(names,['Portfolio Studio',...meta.path]);
}finally{globalThis.fetch=previous}
console.log('Drive folders checked with simulated requests for private and visible uploads.');
