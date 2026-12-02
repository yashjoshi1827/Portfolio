import assert from 'node:assert/strict';
import handler,{published} from '../api/portfolio.js';
import {models} from '../dist/ece-models.js';
import {profile} from '../dist/data.js';
import {readFileSync} from 'node:fs';
const state={version:1,index:[],tracker:{habits:[]},records:{goals:[{title:'Private goal'}],notes:[{id:'note',title:'Private draft',published:{title:'Approved title',markdown:'Approved body',internal:'private'}}],logs:[],announcements:[],files:[{id:'draft',type:'application/pdf',gallery:true},{id:'public',type:'application/pdf',gallery:true,shared:true,name:'Published paper'},{id:'deleted',type:'application/pdf',gallery:true,shared:true,_deleted:true}]}};
assert.equal(profile.cgpa,'7.89');assert.equal(models.length,24);
for(const model of models){const f=model.at(-1);for(const value of [model[4],model[5]])for(let n=0;n<101;n++)assert.ok(Number.isFinite(f(model[7]*n/100,value)),model[0]);}
const pub=published(state);assert.deepEqual(pub.pdfs.map(x=>x.id),['public']);assert.ok(!JSON.stringify(pub).includes('Private'));assert.equal(pub.notes[0].published.internal,undefined);
for(const {path} of JSON.parse(readFileSync(new URL('../dist/quest-assets/home-templates.json',import.meta.url))))assert.ok(readFileSync(new URL('../dist/'+path.split('#')[0],import.meta.url)).length);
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
console.log('Studio checked: grades, ECE model boundaries, template assets, private-state authorization and public PDF filtering.');
