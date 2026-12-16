import {folderAccess,storeGrant,beginUpload} from '../lib/drive-folders.js';
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
const owner='yashjoshi1827@gmail.com', google='https://www.googleapis.com', drive=google+'/drive/v3/files/';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const keys=['logs','notes','announcements'];
export function published(s){
 const result={};
 const allowed={logs:['title','project','objective','work','results','problems','next','at'],notes:['title','category','project','markdown','at'],announcements:['title','body','at']};
 for(const key of keys)result[key]=(s.records?.[key]||[]).filter(x=>!x._deleted&&x.published&&typeof x.published==='object').map(x=>({id:x.id,updated:x.published.at,published:Object.fromEntries(allowed[key].filter(k=>typeof x.published[k]==='string').map(k=>[k,x.published[k]]))}));
 result.pdfs=(s.records?.files||[]).filter(x=>!x._deleted&&x.gallery&&x.shared===true&&x.type==='application/pdf').map(({id,name,project,progress})=>({id,name,project,progress}));
 return result;
}
function sign(type,life){
 const key=process.env.SESSION_SECRET;if(!key||key.length<32)throw fail(503,'Configure the session secret.');
 const body=[type,Date.now()+life,randomBytes(16).toString('hex')].join('.');
 return body+'.'+createHmac('sha256',key).update(body).digest('hex');
}
function valid(value,type){
 if(typeof value!=='string'||!process.env.SESSION_SECRET)return false;
 const [t,exp,nonce,mac,...rest]=value.split('.');if(rest.length||t!==type||!/^\d+$/.test(exp)||+exp<Date.now()||!/^\w{32}$/.test(nonce)||!/^\w{64}$/.test(mac||''))return false;
 const expected=createHmac('sha256',process.env.SESSION_SECRET).update([t,exp,nonce].join('.')).digest('hex');return timingSafeEqual(Buffer.from(mac),Buffer.from(expected));
}
const cookie=(name,value,age)=>name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const authURL='https://oauth2.googleapis.com/token';
async function jsonResponse(r){if(!r.ok)throw fail(502,'Google Drive could not complete the request.');return r.json()}
let cached;
async function token(){
 if(cached&&cached.until>Date.now())return cached.token;
 const {GOOGLE_CLIENT_ID:client_id,GOOGLE_CLIENT_SECRET:client_secret,GOOGLE_REFRESH_TOKEN:refresh_token}=process.env;
 if(!refresh_token||!process.env.DRIVE_STATE_ID)throw fail(503,'Owner Drive storage has not been connected.');
 const data=await jsonResponse(await fetch(authURL,{method:'POST',body:new URLSearchParams({grant_type:'refresh_token',client_id,client_secret,refresh_token})}));
 const who=await jsonResponse(await fetch(google+'/oauth2/v2/userinfo',{headers:{Authorization:'Bearer '+data.access_token}}));
 if(who.email!==owner||!who.verified_email)throw fail(403,'Storage must belong to the portfolio owner.');
 cached={token:data.access_token,until:Date.now()+Math.max(0,data.expires_in-60)*1000};return cached.token;
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
 const config=process.env,action=String(req.query.action||'public'),method=req.method;
 const cookies=Object.fromEntries((req.headers.cookie||'').split(';').map(v=>v.trim().split('=')));
 const admin=valid(cookies.admin,'admin')||valid(cookies.admin,'companion')||valid((req.headers.authorization||'').replace(/^Bearer /,''),'phone');
 const origin=config.PORTFOLIO_ORIGIN,callback=origin+'/api/portfolio?action=callback';
 try{
 if(method!=='GET'&&req.headers.origin&&req.headers.origin!==origin)throw fail(403,'Invalid origin.');
 if(action==='session'&&method==='GET')return res.json({admin,configured:Boolean(origin&&config.GOOGLE_CLIENT_ID&&config.DRIVE_STATE_ID&&config.GOOGLE_REFRESH_TOKEN)});
 if((action==='login'||action==='folders')&&method==='GET'){
  const folders=action==='folders';
  if(folders&&!valid(cookies.admin,'admin'))throw fail(401,'Sign in on the website first.');
  if(!origin||!config.GOOGLE_CLIENT_ID)throw fail(503,'Configure owner sign-in on Vercel first.');
  const state=sign(folders?'folders':'state',600000);res.setHeader('Set-Cookie',cookie('oauth',state,600));
  return res.redirect(302,'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:config.GOOGLE_CLIENT_ID,redirect_uri:callback,response_type:'code',scope:folders?'openid email https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.appdata':'openid email',state,login_hint:owner,prompt:folders?'consent':'select_account',...(folders?{access_type:'offline'}:{})}));
 }
 if(action==='callback'&&method==='GET'){
  const folders=valid(req.query.state,'folders')&&valid(cookies.admin,'admin');
  if((!folders&&!valid(req.query.state,'state'))||cookies.oauth!==req.query.state)throw fail(403,'Sign-in expired. Try again.');
  const data=await jsonResponse(await fetch(authURL,{method:'POST',body:new URLSearchParams({grant_type:'authorization_code',code:req.query.code||'',client_id:config.GOOGLE_CLIENT_ID,client_secret:config.GOOGLE_CLIENT_SECRET,redirect_uri:callback})}));
  const who=await jsonResponse(await fetch(google+'/oauth2/v2/userinfo',{headers:{Authorization:'Bearer '+data.access_token}}));
  if(who.email!==owner||!who.verified_email)throw fail(403,'This Google account has viewer access only.');
  if(folders){
   await storeGrant(await token(),data);
   res.setHeader('Set-Cookie',cookie('oauth','',0));
   return res.redirect(302,origin+'/#workspace/settings?organized=1');
  }
  res.setHeader('Set-Cookie',[cookie('oauth','',0),cookie('admin',sign('admin',43200000),43200)]);return res.redirect(302,origin+'/#tools/today');
 }
 if(action==='logout'&&method==='POST'){res.setHeader('Set-Cookie',cookie('admin','',0));return res.json({ok:true})}
 const publicGet=method==='GET'&&['public','pdf'].includes(action);
 if(!publicGet&&!admin)throw fail(401,'Sign in as the owner.');
 if(action==='mobile'&&method==='GET'){
  const key=(req.headers.authorization||'').replace(/^Bearer /,'');if(!valid(key,'phone'))throw fail(401,'Pair this device first.');
  const route=['tools/today','tools/notebook','workspace/files'].includes(req.query.route)?req.query.route:'workspace';
  const age=Math.min(3600,Math.floor((Number(key.split('.')[1])-Date.now())/1000));res.setHeader('Set-Cookie',cookie('admin',sign('companion',age*1000),age));return res.redirect(302,origin+'/#'+route);
 }
 if(action==='pair'&&method==='POST'&&valid(cookies.admin,'admin'))return res.json({token:sign('phone',43200000)});
 const access=await token(),headers={Authorization:'Bearer '+access},id=config.DRIVE_STATE_ID;
 const meta=google+'/drive/v2/files/'+encodeURIComponent(id);
 const etag=async()=>(await jsonResponse(await fetch(meta+'?fields=etag',{headers}))).etag;
 const latest=async()=>{for(let i=0;i<3;i++){const revision=await etag();const state=await jsonResponse(await fetch(drive+encodeURIComponent(id)+'?alt=media',{headers}));if(revision===await etag())return {state,revision}}throw fail(409,'Workspace changed while loading. Retry.');};
 if(method==='GET'&&['state','public'].includes(action)){
  const {state,revision}=await latest();return res.json(action==='public'?published(state):{state,revision});
 }
 if(method==='PUT'&&action==='state'){
  const {state,revision}=req.body||{};
  if(!revision||revision==='*'||!/^"[^"]+"$/.test(revision)||state?.version!==1||!Array.isArray(state.index)||!Array.isArray(state.tracker?.habits)||!['files','notes','goals','logs','announcements'].every(k=>Array.isArray(state.records?.[k])))throw fail(400,'Invalid workspace or revision.');
  const r=await fetch(google+'/upload/drive/v2/files/'+encodeURIComponent(id)+'?uploadType=media&fields=etag',{method:'PUT',headers:{...headers,'If-Match':revision,'Content-Type':'application/json'},body:JSON.stringify(state)});
  if(r.status===412)throw fail(409,'Another device saved changes. Export your local edits before loading the latest version.');
  const savedRevision=(await jsonResponse(r)).etag;return res.json({revision:savedRevision});
 }
 if(action==='folders-status'&&method==='GET')return res.json({connected:Boolean(await folderAccess(access))});
 if(action==='upload'&&method==='POST')return res.json(await beginUpload(access,req.body||{},req.headers.origin?origin:null));
 if(['pdf','attachment'].includes(action)&&method==='GET'){
  const {state}=await latest(),key=String(req.query.id||'');
  if(action==='pdf'&&!published(state).pdfs.some(x=>x.id===key))throw fail(404,'PDF unavailable.');
  const match=state.index.find(x=>x.id===key);if(!match)throw fail(404,'File unavailable.');
  const r=await fetch(drive+encodeURIComponent(match.fileId)+'?alt=media',{headers:match.visible?{Authorization:'Bearer '+await folderAccess(access)}:headers});if(!r.ok)throw fail(502,'Attachment unavailable.');
  res.setHeader('Content-Type',action==='pdf'?'application/pdf':'application/octet-stream');res.setHeader('Content-Security-Policy',"default-src 'none'; sandbox");return await pipeline(Readable.fromWeb(r.body),res);
 }
 throw fail(404,'Unknown operation.');
 }catch(e){if(!res.headersSent)res.status(e.status||500).json({error:e.status?e.message:'Request failed.'});}
}
