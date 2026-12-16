import {publicProjects} from '../dist/filing.js';
import {devices,verifyKey} from '../lib/devices.js';
import {publicGallery,cleanProfile,removedProjects} from '../dist/presentation.js';
import {seal,unseal} from '../lib/recovery.js';
import {folderAccess,storeGrant,beginUpload,rootFolder,categoryFolders,arrangeFile} from '../lib/drive-folders.js';
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
const owner='yashjoshi1827@gmail.com', google='https://www.googleapis.com', drive=google+'/drive/v3/files/';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const keys=['logs','notes','announcements'];
export function published(s){
 const hidden=removedProjects(s);
 const result={projectCatalog:publicProjects(s.tracker),gallery:publicGallery(s),profile:cleanProfile(s.tracker?.profile)};
 const allowed={logs:['title','project','objective','work','results','problems','next','at'],notes:['title','category','project','markdown','at'],announcements:['title','body','at']};
 for(const key of keys)result[key]=(s.records?.[key]||[]).filter(x=>!x._deleted&&!hidden.has(x.published?.project)&&x.published&&typeof x.published==='object').map(x=>({id:x.id,updated:x.published.at,published:Object.fromEntries(allowed[key].filter(k=>typeof x.published[k]==='string').map(k=>[k,x.published[k]]))}));
 result.pdfs=(s.records?.files||[]).filter(x=>!x._deleted&&!hidden.has(x.project||x.link)&&x.gallery&&x.shared===true&&x.type==='application/pdf').map(({id,name,project,progress})=>({id,name,project,progress}));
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
async function jsonResponse(r){
 if(!r.ok){
  if(r.status===404)throw fail(502,'Drive could not find the workspace. Check DRIVE_STATE_ID and the owner account. Do not create a second workspace.');
  if(r.status===403)throw fail(502,'Google denied workspace access. Check Drive API access and reconnect with the owner account.');
  throw fail(502,'Drive could not read or save the workspace. Retry from Drive settings.');
 }
 return r.json();
}
async function exchange(params){
 const r=await fetch(authURL,{method:'POST',body:new URLSearchParams({...params,client_id:process.env.GOOGLE_CLIENT_ID,client_secret:process.env.GOOGLE_CLIENT_SECRET})});
 const data=await r.json();
 if(!r.ok||!data.access_token){
  const code=data.error==='invalid_grant'?'expired':data.error==='invalid_client'?'client':'exchange';
  throw Object.assign(fail(502,code==='client'?'Check the Google client ID and secret on Vercel.':code==='expired'?'Google authorization expired. Choose Reconnect Drive in Setup & export.':'Google sign-in is temporarily unavailable. Please retry.'),{code});
 }
 return data;
}
async function verifyOwner(access){
 const response=await fetch(google+'/oauth2/v2/userinfo',{headers:{Authorization:'Bearer '+access}});
 if(!response.ok)throw Object.assign(fail(502,'Google could not verify the owner email. Reconnect Drive.'),{code:'identity'});
 const who=await response.json();
 if(who.email!==owner||!who.verified_email)throw Object.assign(fail(403,'Use the verified portfolio owner account.'),{code:'owner'});
}
let cached;
async function token(override){
 const sealed=override||process.env.DRIVE_RECONNECT;
 const source=sealed||process.env.GOOGLE_REFRESH_TOKEN;
 if(!source||!process.env.DRIVE_STATE_ID)throw fail(503,'Owner Drive storage has not been connected.');
 if(cached?.source===source&&cached.until>Date.now())return cached.token;
 let refresh_token;
 try{refresh_token=sealed?unseal(sealed):source}catch{throw fail(502,'The saved connection no longer matches this workspace. Reconnect Drive.')}
 const data=await exchange({grant_type:'refresh_token',refresh_token});
 await verifyOwner(data.access_token);
 cached={source,token:data.access_token,until:Date.now()+Math.max(0,data.expires_in-90)*1000};return cached.token;
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
 const config=process.env,action=String(req.query.action||'public'),method=req.method;
 const cookies=Object.fromEntries((req.headers.cookie||'').split(';').map(v=>v.trim().split('=')));
 const admin=valid(cookies.admin,'admin')||valid(cookies.admin,'companion')||valid((req.headers.authorization||'').replace(/^Bearer /,''),'phone');
 const recovery=valid(cookies.admin,'admin')&&cookies.drive_repair!==config.DRIVE_RECONNECT?cookies.drive_repair:undefined;
 const origin=config.PORTFOLIO_ORIGIN?.trim().replace(/\/+$/,''),callback=origin+'/api/portfolio?action=callback';
 try{
 const phoneOrigin='https://yashjoshiportfolio-zeta.vercel.app';
 const mobileHost=req.headers.origin===phoneOrigin&&'https://'+req.headers.host===phoneOrigin;
 if(method!=='GET'&&req.headers.origin&&req.headers.origin!==origin&&!mobileHost)throw fail(403,'Invalid origin.');
 if(action==='session'&&method==='GET')return res.json({admin,owner:valid(cookies.admin,'admin'),configured:Boolean(origin&&config.GOOGLE_CLIENT_ID&&config.DRIVE_STATE_ID&&(config.GOOGLE_REFRESH_TOKEN||config.DRIVE_RECONNECT))});
 if((action==='login'||action==='folders')&&method==='GET'){
  const folders=action==='folders';
  // The Android browser has a separate cookie jar. Always verify the Google owner on return.
  if(origin&&req.headers.host&&req.headers.host!==new URL(origin).host)return res.redirect(302,origin+'/api/portfolio?action='+action);
  if(!origin||!config.GOOGLE_CLIENT_ID)throw fail(503,'Configure owner sign-in on Vercel first.');
  const state=sign(folders?'folders':'state',600000);res.setHeader('Set-Cookie',cookie('oauth',state,600));
  return res.redirect(302,'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:config.GOOGLE_CLIENT_ID,redirect_uri:callback,response_type:'code',scope:folders?'openid email https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.appdata':'openid email',state,login_hint:owner,prompt:folders?'consent':'select_account',...(folders?{access_type:'offline'}:{})}));
 }
 if(action==='callback'&&method==='GET'){
  const folders=valid(req.query.state,'folders');
  const landing=reason=>res.redirect(303,origin+'/#workspace/settings?drive='+reason);
  res.setHeader('Referrer-Policy','no-referrer');
  if((!folders&&!valid(req.query.state,'state'))||cookies.oauth!==req.query.state)return landing('timeout');
  res.setHeader('Set-Cookie',cookie('oauth','',0));
  if(req.query.error||!req.query.code)return landing('cancelled');
  try{
   const data=await exchange({grant_type:'authorization_code',code:req.query.code,redirect_uri:callback});
   await verifyOwner(data.access_token);
   const next=[cookie('oauth','',0),cookie('admin',sign('admin',43200000),43200)];
   res.setHeader('Set-Cookie',next);
   if(!folders)return res.redirect(303,origin+'/#tools/today');
   const scopes=(data.scope||'').split(' ');
   if(!data.refresh_token||!['drive.file','drive.appdata'].every(s=>scopes.includes('https://www.googleapis.com/auth/'+s)))return landing('permission');
   if(!config.DRIVE_STATE_ID)return landing('workspace');
   const check=async access=>{
    const r=await fetch(drive+encodeURIComponent(config.DRIVE_STATE_ID)+'?fields=id,trashed,spaces',{headers:{Authorization:'Bearer '+access}});
    if(!r.ok)return false;
    const f=await r.json();
    return f.id===config.DRIVE_STATE_ID&&!f.trashed&&f.spaces?.includes('appDataFolder');
   };
   // Never make reconnect depend on a working *old* refresh token.
   if(!await check(data.access_token))return landing('workspace');
   const renewed=seal(data.refresh_token);
   const access=await token(renewed);
   if(!await check(access))return landing('workspace');
   let healthy=false;
   try{healthy=await check(await token())}catch{}
   next.push(cookie('drive_repair',healthy?'':renewed,healthy?0:43200));
   res.setHeader('Set-Cookie',next);
   await storeGrant(access,data);
   await rootFolder(access);
   return landing(healthy?'connected':'renewed');
  }catch(e){return landing(['owner','client','identity','exchange','expired'].includes(e.code)?e.code:'storage')}
 }
 if(action==='repair-value'&&method==='POST'){
  if(!recovery||req.headers.origin!==origin)throw fail(403,'Reconnect Drive as the owner in this browser first.');
  await token(recovery);return res.json({value:recovery});
 }
 if(action==='logout'&&method==='POST'){res.setHeader('Set-Cookie',[cookie('admin','',0),cookie('drive_repair','',0)]);return res.json({ok:true})}
 if(['device-exchange','device-refresh'].includes(action)&&method==='POST'){
  const key=verifyKey(action==='device-exchange'?'pair':'device',(req.headers.authorization||'').replace(/^Bearer /,''));
  return res.json(await devices(await token(),action,key,sign));
 }
 if(['pair','devices','revoke'].includes(action)){
  if(!valid(cookies.admin,'admin'))throw fail(admin?403:401,'Manage Android devices in the signed-in owner browser.');
  if(method!==(action==='devices'?'GET':'POST'))throw fail(405,'Unsupported method.');
  return res.json(await devices(await token(recovery),action,req.body||{},sign));
 }
 const publicGet=method==='GET'&&['public','pdf','media'].includes(action);
 if(!publicGet&&!admin)throw fail(401,'Sign in as the owner.');
 if(action==='mobile'&&method==='GET'){
  const key=(req.headers.authorization||'').replace(/^Bearer /,'');if(!valid(key,'phone'))throw fail(401,'Pair this device first.');
  const route=['tools/today','tools/notebook','workspace/files'].includes(req.query.route)?req.query.route:'workspace';
  const age=Math.min(3600,Math.floor((Number(key.split('.')[1])-Date.now())/1000));res.setHeader('Set-Cookie',cookie('admin',sign('companion',age*1000),age));return res.redirect(302,origin+'/#'+route);
 }
 const access=await token(recovery),headers={Authorization:'Bearer '+access},id=config.DRIVE_STATE_ID;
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
 if(action==='folders-status'&&method==='GET'){
  const folders=await folderAccess(access);
  return res.json({connected:!!folders,repair:!!recovery,folderId:folders?await rootFolder(folders,false):null});
 }
 if(action==='drive-links'&&method==='POST'){
  const folders=await folderAccess(access);
  if(!folders)throw fail(409,'Connect Drive folders first.');
  return res.json({folders:await categoryFolders(folders)});
 }
 if(action==='arrange'&&method==='POST'){
  const {state,revision}=await latest();
  if(req.body?.revision!==revision)throw fail(409,'Drive changed. Sync before arranging files.');
  const item=state.index.find(x=>x.id===req.body.id);
  const file=state.records.files.find(x=>x.id===req.body.id&&!x._deleted);
  if(!item||!file)throw fail(404,'Attachment not found.');
  return res.json(await arrangeFile(access,item,file,state.tracker));
 }
 if(action==='upload'&&method==='POST')return res.json(await beginUpload(access,req.body||{},req.headers.origin||null));
 if(['pdf','media','attachment'].includes(action)&&method==='GET'){
  const {state}=await latest(),key=String(req.query.id||'');
  if(action==='pdf'&&!published(state).pdfs.some(x=>x.id===key))throw fail(404,'PDF unavailable.');
  const match=state.index.find(x=>x.id===key);if(!match)throw fail(404,'File unavailable.');
  const item=action==='media'&&publicGallery(state).find(f=>f.id===key);
  if(action==='media'&&!item)throw fail(404,'File unavailable.');
  const source=match.visible?{Authorization:'Bearer '+await folderAccess(access)}:{...headers};
  if(item&&/^bytes=(?:\d+-\d*|-\d+)$/.test(req.headers.range||''))source.Range=req.headers.range;
  const r=await fetch(drive+encodeURIComponent(match.fileId)+'?alt=media',{headers:source});
  if(r.status===416)return res.status(416).end();
  if(!r.ok)throw fail(502,'Attachment unavailable.');
  const mime=item?.type||(action==='pdf'?'application/pdf':'application/octet-stream');
  if(r.status===206)res.status(206);
  if(item){
   res.setHeader('Accept-Ranges','bytes');
   for(const key of ['Content-Range','Content-Length'])if(r.headers.get(key)&&!r.headers.get('content-encoding'))res.setHeader(key,r.headers.get(key));
   if(!/^(video|image)\//.test(mime))res.setHeader('Content-Disposition',(mime==='application/pdf'?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(item.name).replace(/'/g,'%27'));
  }
  res.setHeader('Content-Type',mime);res.setHeader('Content-Security-Policy',"default-src 'none'; sandbox");return await pipeline(Readable.fromWeb(r.body),res);
 }
 throw fail(404,'Unknown operation.');
 }catch(e){if(!res.headersSent)res.status(e.status||500).json({error:((admin&&e.status)||e.status<500)?e.message:'Drive is unavailable. The owner can reconnect in Setup & export.'});}
}
