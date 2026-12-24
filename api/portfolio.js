import {sessionRevoked} from '../lib/session-security.js';
import {sharing,chooseSharing,recordDay} from '../lib/usage.js';
import {passwordLogin,setPassword,manageAccount} from '../lib/workspace-login.js';
import {emailPayment} from '../lib/payment-request.js';
import {gmailStatus,gmailStart,gmailFinish} from '../lib/owner-gmail.js';
import {profile} from '../dist/data.js';
import {validate} from '../dist/quest-model.js';
import {fail,ownerEmail as owner,issueViewer,readViewer,googleIdentity,saveLogin,loginRecord,memberAccess,readDocument,writeDocument,register,memberRecord,requestAccess,decideAccount,visibleRegister,createWorkspace,checkMemberFiles} from '../lib/workspace-access.js';
import {approvedContent,noteBytes,reviewFor,updateReview,uploadedNote} from '../lib/workspace-notes.js';
import {publicProjects} from '../dist/filing.js';
import {devices,verifyKey} from '../lib/devices.js';
import {publicGallery,cleanProfile,removedProjects} from '../dist/presentation.js';
import {seal,unseal} from '../lib/recovery.js';
import {folderAccess,storeGrant,beginUpload,rootFolder,categoryFolders,arrangeFile} from '../lib/drive-folders.js';
import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
const google='https://www.googleapis.com', drive=google+'/drive/v3/files/';
async function sendNote(res,r){
 res.setHeader('Content-Type',r.headers.get('content-type'));
 res.setHeader('Content-Security-Policy',"default-src 'none'; sandbox");
 return pipeline(Readable.fromWeb(r.body),res);
}
const keys=['logs','notes','announcements'];
export function published(s){
 const hidden=removedProjects(s);
 const result={projectCatalog:publicProjects(s.tracker),gallery:publicGallery(s),profile:cleanProfile(s.tracker?.profile)};
 const allowed={logs:['title','project','objective','work','results','problems','next','at'],notes:['title','category','project','markdown','at'],announcements:['title','body','at']};
 for(const key of keys)result[key]=(s.records?.[key]||[]).filter(x=>!x._deleted&&!hidden.has(x.published?.project)&&x.published&&typeof x.published==='object').map(x=>({id:x.id,updated:x.published.at,published:Object.fromEntries(allowed[key].filter(k=>typeof x.published[k]==='string').map(k=>[k,x.published[k]]))}));
 result.pdfs=(s.records?.files||[]).filter(x=>!uploadedNote(x)&&!x._deleted&&!hidden.has(x.project||x.link)&&x.gallery&&x.shared===true&&x.type==='application/pdf').map(({id,name,project,progress})=>({id,name,project,progress}));
 return result;
}
function sign(type,life){
 const key=process.env.SESSION_SECRET;if(!key||key.length<32)throw fail(503,'Configure the session secret.');
 const body=[type,Date.now()+life,randomBytes(16).toString('hex')].join('.');
 return body+'.'+createHmac('sha256',key).update(body).digest('hex');
}
function valid(value,type){
 if(typeof value!=='string'||!(process.env.SESSION_SECRET?.length>=32))return false;
 const [t,exp,nonce,mac,...rest]=value.split('.');if(rest.length||t!==type||!/^\d{13}$/.test(exp)||+exp<=Date.now()||+exp>Date.now()+43200000||!/^[a-f0-9]{32}$/.test(nonce)||!/^[a-f0-9]{64}$/.test(mac||''))return false;
 const expected=createHmac('sha256',process.env.SESSION_SECRET).update([t,exp,nonce].join('.')).digest('hex');return timingSafeEqual(Buffer.from(mac),Buffer.from(expected));
}
const cookie=(name,value,age)=>name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const authURL='https://oauth2.googleapis.com/token';
const challengeFor=value=>createHash('sha256').update(value).digest('base64url');
// Keep the verifier, flow and session binding out of URLs and browser scripts.
function beginGoogle(action,callback,session,mobile){
 const state=(mobile?'pw41.':'')+randomBytes(32).toString('base64url'),verifier=randomBytes(32).toString('base64url');
 const proof=seal(JSON.stringify({purpose:'google-login',action,callback,state,verifier,
   session:challengeFor(session||''),expires:Date.now()+600000}));
 return {state,proof,code_challenge:challengeFor(verifier)};
}
function finishGoogle(cookies,state,callback){
 try{
  const flow=JSON.parse(unseal(cookies.oauth));
  if(flow?.purpose==='google-login'&&typeof state==='string'&&flow.state===state&&
     flow.session===challengeFor(cookies.admin||'')&&flow.callback===callback&&
     Number.isSafeInteger(flow.expires)&&flow.expires>Date.now()&&
     ['login','recover','folders','member-drive'].includes(flow.action))return flow;
 }catch{}
 return null;
}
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
 if(who.email!==owner||!who.verified_email)throw Object.assign(fail(403,'Use the verified website owner account.'),{code:'owner'});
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
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 const config=process.env,action=String(req.query.action||'public'),method=req.method;
 const cookies=Object.fromEntries((req.headers.cookie||'').split(';').map(v=>v.trim().split('=')));
 const phone=valid((req.headers.authorization||'').replace(/^Bearer /,''),'phone');
 const browserOwner=valid(cookies.admin,'admin')||valid(cookies.admin,'companion');
 const admin=browserOwner||phone;
 const memberType=cookies.admin?.split('.')[0];
 const ticket=/^member-([a-f0-9]{64})-([a-f0-9]{32})-([gpr])$/.exec(memberType);
 const member=ticket&&valid(cookies.admin,memberType)?ticket[1]:null;
 const mode=member&&ticket[3];
 const recovery=valid(cookies.admin,'admin')&&cookies.drive_repair!==config.DRIVE_RECONNECT?cookies.drive_repair:undefined;
 const origin=config.PORTFOLIO_ORIGIN?.trim().replace(/\/+$/,''),callback=origin+'/api/portfolio?action=callback';
 try{
 if(config.VERCEL_ENV==='production'&&(!origin||!origin.startsWith('https://')||new URL(origin).origin!==origin))
  throw fail(503,'Check the HTTPS website origin in Vercel.');
 // Native device requests authenticate with a bearer token. Browser writes
 // must come from the canonical site even if the Origin header is absent.
 if(!['GET','POST','PUT'].includes(method))throw fail(405,'Unsupported method.');
 if(method!=='GET'&&req.headers['sec-fetch-site']==='cross-site')throw fail(403,'Invalid origin.');
 if(method!=='GET'&&(browserOwner||member||req.headers.origin)&&(!origin||req.headers.origin!==origin))
  throw fail(403,'Invalid origin.');
 // The app starts consent with its own HttpOnly cookie jar. Google must run in
 // the system browser, which never receives that jar or a workspace session.
 const mobile=req.headers['x-workspace-android']==='4.1';
 if(method==='GET'&&['callback','gmail-callback'].includes(action)){
  const returned=req.headers['x-workspace-return'];
  if(returned){
   let proof;
   try{proof=JSON.parse(unseal(returned))}catch{}
   if(!mobile||proof?.purpose!=='android-return'||proof.expires<=Date.now()||
      proof.action!==action||proof.origin!==origin)throw fail(400,'Start Google sign-in again.');
   req.query={action,state:proof.state,code:proof.code,error:proof.error};
  }else if(typeof req.query.state==='string'&&/^pw41\.[\w-]{43}$/.test(req.query.state)){
   if(!origin)throw fail(503,'Configure the workspace origin.');
   const {state,code,error}=req.query;
   const ticket=seal(JSON.stringify({purpose:'android-return',origin,action,state,
    code:typeof code==='string'&&code.length<=2048&&!error?code:'',
    error:error?'access_denied':'',expires:Date.now()+120000}));
   // A fragment keeps the sealed response out of HTTP access logs and referrers.
   return res.redirect(303,origin+'/mobile/open#return='+ticket+'&state='+state);
  }
 }
 const adminSession=valid(cookies.admin,'admin');
 const scope=member||'owner';
 const ownerAccess=()=>token(publicGet&&!req.query.mine?undefined:recovery);
 const directory=async change=>register(await ownerAccess(),change);
 const ownerName=async()=>cleanProfile((await readDocument(await ownerAccess(),config.DRIVE_STATE_ID)).state.tracker?.profile).name||profile.name;
 const publicGet=method==='GET'&&['public','pdf','media','note-file'].includes(action);
 const hasLink=Object.hasOwn(req.query,'view');
 if(hasLink&&!publicGet)throw fail(403,'Viewer links are read-only.');
 const view=hasLink?readViewer(req.query.view):null;
 if(req.headers['x-workspace']&&req.headers['x-workspace']!==scope)throw fail(401,'The account changed. Sign in again.');
 const configured=Boolean(origin&&config.GOOGLE_CLIENT_ID&&config.DRIVE_STATE_ID&&(config.GOOGLE_REFRESH_TOKEN||config.DRIVE_RECONNECT));
 const passwordEnabled=!!(configured&&config.DATABASE_URL&&config.SESSION_SECRET?.length>=32);
 const clearLogin=()=>res.setHeader('Set-Cookie',['admin','drive_repair','gmail_oauth','oauth'].map(key=>cookie(key,'',0)));
 const logout=action==='logout'&&method==='POST';
 if(logout&&(!origin||req.headers.origin!==origin))throw fail(403,'Invalid origin.');
 // Public reads are scoped independently of the caller. Private previews and
 // all authenticated actions must consult the server before using a cookie.
 if((member||browserOwner)&&(!publicGet||req.query.mine)){
  const revoked=await sessionRevoked(cookies.admin,logout);
  if(revoked&&!logout){
   clearLogin();
   if(action==='session'&&method==='GET')return res.json({admin:false,owner:false,scope:null,configured,passwordEnabled});
   throw fail(401,'This session has ended. Sign in again.');
  }
 }
 if(logout){clearLogin();return res.json({ok:true})}
 const memberCookie=(id,generation,kind)=>{
  const age=kind==='p'?43200:900;
  return cookie('admin',sign(['member',id,generation,kind].join('-'),age*1000),age);
 };
 if(['gmail-connect','gmail-callback','gmail-disconnect'].includes(action)){
  if(!adminSession||!origin)throw fail(403,'Only the signed-in site owner can manage Gmail.');
  if(action==='gmail-callback'){
   if(method!=='GET')throw fail(405,'Unsupported method.');
   res.setHeader('Referrer-Policy','no-referrer');
   res.setHeader('Set-Cookie',cookie('gmail_oauth','',0));
   let result;
   try{result=await gmailFinish(directory,origin,cookies.admin,cookies.gmail_oauth,req.query)}
   catch(e){result=e.gmail||'unavailable'}
   return res.redirect(303,origin+'/#workspace/register?gmail='+result);
  }
  if(method!=='POST'||req.headers.origin!==origin)throw fail(403,'Open the owner dashboard on the configured site.');
  if(action==='gmail-connect'){
   const {proof,url}=gmailStart(origin,cookies.admin,mobile);
   res.setHeader('Set-Cookie',cookie('gmail_oauth',proof,600));
   return res.json({url});
  }
  res.setHeader('Set-Cookie',cookie('gmail_oauth','',0));
  await directory(reg=>{if(!reg.gmailGrant)return false;delete reg.gmailGrant});
  return res.json({ok:true});
 }
 if(['password-login','set-password','manage-account','payment-request'].includes(action)){
  if(method!=='POST'||!origin||req.headers.origin!==origin)throw fail(403,'Open the site in your browser and try again.');
  if(action==='password-login'){
   if(!passwordEnabled)throw fail(503,'Password sign-in is not configured.');
   const login=await passwordLogin(req.body||{},req);
   // The optional day flag must never bypass approval or block a valid login
   // if a concurrent Drive edit prevents us recording the day.
   try{
    await directory(reg=>recordDay(memberRecord(reg,login.id),'login'));
   }catch(error){
    if(error.status===403)throw error;
    memberRecord(await directory(),login.id);
   }
   res.setHeader('Set-Cookie',[memberCookie(login.id,login.generation,'p'),cookie('drive_repair','',0),cookie('oauth','',0)]);
   return res.json({ok:true});
  }
  if(action!=='set-password'){
   if(!adminSession)throw fail(403,'Only the signed-in site owner can manage accounts.');
   if(action==='payment-request')return res.json(await emailPayment(directory,req.body||{}));
   await manageAccount(directory,req.body||{});
   return res.json({ok:true});
  }
 }
 let login;
 const checkLogin=async()=>{
  if(!member)throw fail(401,'Sign in again.');
  login??=await loginRecord(member);
  if(login.generation!==ticket[2]||login.email===owner||(mode==='p'&&!Number(login.ready)))throw fail(401,'Please sign in again.');
  return login;
 };
 const requirePassword=async()=>{
  await checkLogin();
  if(mode!=='p')throw fail(403,'Sign in with your login ID and password first.');
 };
 if(action==='session'&&method==='GET'){
  const signedOut={admin,owner:adminSession,scope:admin?'owner':null,configured,passwordEnabled};
  if(!member)return res.json(signedOut);
  try{await checkLogin()}catch(error){
   if(error.status!==401)throw error;
   res.setHeader('Set-Cookie',cookie('admin','',0));
   return res.json({...signedOut,admin:false,owner:false,scope:null});
  }
  const [registry,watermark]=await Promise.all([directory(),ownerName()]);
  const row=registry.users.find(r=>r.id===member);
  const connected=row?.status==='approved'&&mode==='p'&&!!row.stateId&&!!login.google_credential;
  const setup=!login.login_id?'setup':mode==='r'||!Number(login.ready)?'reset':'password';
  const status=row?.status!=='approved'?row?.status||'register':mode!=='p'?setup:connected?'active':'connect';
  return res.json({admin:connected,owner:false,scope:member,watermark,email:login.email,name:row?.name,
   loginId:login.login_id,status,passwordEnabled,
   ...(connected?{usageSharing:row.usage===undefined?null:sharing(row)}:{})});
 }
 if(action==='usage-sharing'||action==='usage-day'){
  if(method!=='POST')throw fail(405,'Use POST for this action.');
  if(!origin||req.headers.origin!==origin||!member||req.headers['x-workspace']!==member)
   throw fail(403,'Open your own workspace to continue.');
  await requirePassword();
  const setting=action==='usage-sharing',body=req.body??{};
  if(typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==(setting?1:0)||
     (setting&&typeof body.enabled!=='boolean'))throw fail(400,'Unexpected usage fields.');
  const registry=await directory(reg=>{
   const row=memberRecord(reg,member);
   if(setting){
    if(body.enabled&&(!row.stateId||!login.google_credential))throw fail(403,'Connect Drive first.');
    return chooseSharing(row,body.enabled);
   }
   if(!row.stateId||!login.google_credential)throw fail(403,'Connect Drive first.');
   return recordDay(row,'active');
  });
  return res.json({enabled:sharing(memberRecord(registry,member))});
 }
 if(action==='set-password'){
  await checkLogin();
  if(!['g','r'].includes(mode)||mode==='g'&&Number(login.ready))throw fail(403,'Verify with Google to reset your password.');
  memberRecord(await directory(),member);
  const result=await setPassword(member,login,req.body||{},()=>
   directory(reg=>{memberRecord(reg,member).shareVersion=randomBytes(16).toString('hex')}));
  res.setHeader('Set-Cookie',cookie('admin','',0));
  return res.json(result);
 }
 if(action==='watermark'&&method==='GET'&&member){
  await requirePassword();
  memberRecord(await directory(),member);
  return res.json({watermark:await ownerName()});
 }
 if(action==='request-access'&&method==='POST'){
  if(!member||req.headers.origin!==origin)throw fail(403,'Sign in with Google first.');
  await checkLogin();
  await directory(reg=>requestAccess(reg,member,login.email,req.body||{}));
  return res.json({ok:true});
 }
 if(['register','review-account','review-note','review-open'].includes(action)){
  if(!adminSession)throw fail(403,'Only the website owner can review requests.');
  if(action==='register'&&method==='GET'){
   const registry=await directory();
   return res.json({...visibleRegister(registry),gmail:gmailStatus(registry)});
  }
  if(method!=='GET'&&req.headers.origin!==origin)throw fail(403,'Invalid origin.');
  if(action==='review-account'&&method==='POST'){
   await directory(reg=>decideAccount(reg,req.body||{}));
   return res.json({ok:true});
  }
  const params=method==='GET'?req.query:req.body||{};
  const match=r=>r.account===params.account&&r.id===params.id&&r.kind===params.kind&&r.fingerprint===params.fingerprint&&r.status==='pending';
  const reg=await directory();
  const entry=reg.reviews.find(match);
  if(!entry)throw fail(409,'Reload the note requests to see the latest submission.');
  if(action==='review-note'&&method==='POST'){
   if(!['approved','declined'].includes(params.decision))throw fail(400,'Invalid decision.');
   if(params.decision==='approved'){
    const row=memberRecord(reg,entry.account);
    const access=await memberAccess(row.id,exchange);
    const {state}=await readDocument(access,row.stateId);
    const current=await reviewFor(state,entry.account,entry.id,entry.kind,access);
    if(current.fingerprint!==entry.fingerprint)throw fail(409,'The note has changed. Ask for a new submission.');
   }
   await directory(data=>updateReview(data,entry,params.decision==='approved'?'approved':'declined'));
   return res.json({ok:true});
  }
  if(action==='review-open'&&method==='GET'){
   const row=memberRecord(reg,entry.account);
   const access=await memberAccess(row.id,exchange);
   const {state}=await readDocument(access,row.stateId);
   const r=await noteBytes(state,entry,access);
   if(entry.kind==='writing')return res.json(await r.json());
   return await sendNote(res,r);
  }
  throw fail(405,'Unsupported method.');
 }
 if(['login','recover','folders','member-drive'].includes(action)&&method==='GET'){
  const folders=action==='folders',connect=action==='member-drive';
  if(origin&&req.headers.host&&req.headers.host!==new URL(origin).host)return res.redirect(302,origin+'/api/portfolio?action='+action);
  if(!origin||!config.GOOGLE_CLIENT_ID)throw fail(503,'Configure Google sign-in first.');
  if(connect){
   await requirePassword();
   memberRecord(await directory(),member);
  }
  if(!config.DRIVE_STATE_ID||!(config.SESSION_SECRET?.length>=32))throw fail(503,'Complete workspace setup before connecting Google.');
  const {state,proof,code_challenge}=beginGoogle(action,callback,cookies.admin,mobile);
  res.setHeader('Set-Cookie',cookie('oauth',proof,600));
  const options={client_id:config.GOOGLE_CLIENT_ID,redirect_uri:callback,response_type:'code',state,
    code_challenge,code_challenge_method:'S256',
    scope:folders||connect?'openid email https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.appdata':'openid email',
    prompt:folders||connect?'consent':'select_account'};
  if(folders||connect){
   options.login_hint=folders?owner:(await loginRecord(member)).email;
   options.access_type='offline';
  }
  return res.redirect(302,'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams(options));
 }
 if(action==='callback'&&method==='GET'){
  if(!origin)throw fail(503,'Configure the website address first.');
  const flow=finishGoogle(cookies,req.query.state,callback);
  const landing=reason=>res.redirect(303,origin+'/#workspace/settings?drive='+reason);
  if(!flow)return landing('timeout');
  const folders=flow.action==='folders',connect=flow.action==='member-drive',recovering=flow.action==='recover';
  if(connect&&(!member||mode!=='p'))return landing('timeout');
  res.setHeader('Set-Cookie',cookie('oauth','',0));
  if(req.query.error==='access_denied')return landing('denied');
  if(req.query.error||typeof req.query.code!=='string'||!req.query.code)return landing('cancelled');
  try{
   const data=await exchange({grant_type:'authorization_code',code:req.query.code,code_verifier:flow.verifier,redirect_uri:callback});
   if(!folders){
    const who=await googleIdentity(data.access_token);
    if(connect){
     await requirePassword();
     if(who.id!==member||who.email===owner)return landing('identity');
     const row=memberRecord(await directory(),member);
     const scopes=(data.scope||'').split(' ');
     if(!data.refresh_token||!['drive.file','drive.appdata'].every(s=>scopes.includes('https://www.googleapis.com/auth/'+s)))return landing('permission');
     const stateId=row.stateId||await createWorkspace(data.access_token,member,row.name);
     await readDocument(data.access_token,stateId);
     await saveLogin(who,data.refresh_token);
     await directory(reg=>{memberRecord(reg,member).stateId=stateId});
    }else if(who.email===owner){
     // Owner access and recovery must keep working during an outage of the new login store.
     if(config.DATABASE_URL)try{await saveLogin(who)}catch{console.warn('Owner login history could not be refreshed.')}
    }else{
     const existing=(await directory()).users.find(row=>row.id===who.id);
     if(existing?.status==='deleting')return landing('cancelled');
     await saveLogin(who);
     if(existing&&existing.email!==who.email)await directory(reg=>{
      const row=reg.users.find(u=>u.id===who.id);
      if(!row||row.email===who.email)return false;
      row.email=who.email;
     });
    }
    const authCookie=who.email===owner?cookie('admin',sign('admin',43200000),43200):
     memberCookie(who.id,connect?ticket[2]:(await loginRecord(who.id)).generation,connect?'p':recovering?'r':'g');
    res.setHeader('Set-Cookie',[cookie('oauth','',0),authCookie,cookie('drive_repair','',0)]);
    return res.redirect(303,origin+'/#tools/today');
   }
   await verifyOwner(data.access_token);
   const next=[cookie('oauth','',0),cookie('admin',sign('admin',43200000),43200)];
   res.setHeader('Set-Cookie',next);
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
  }catch(e){if(!folders&&!connect&&!config.DATABASE_URL)return landing('database');return landing(['owner','client','identity','exchange','expired'].includes(e.code)?e.code:'storage')}
 }
 if(action==='repair-value'&&method==='POST'){
  if(!recovery||req.headers.origin!==origin)throw fail(403,'Reconnect Drive as the owner in this browser first.');
  await token(recovery);return res.json({value:recovery});
 }
 if(['device-exchange','device-refresh'].includes(action)&&method==='POST'){
  const key=verifyKey(action==='device-exchange'?'pair':'device',(req.headers.authorization||'').replace(/^Bearer /,''));
  return res.json(await devices(await token(),action,key,sign));
 }
 if(['pair','devices','revoke'].includes(action)){
  if(!valid(cookies.admin,'admin'))throw fail(admin?403:401,'Manage Android devices in the signed-in owner browser.');
  if(method!==(action==='devices'?'GET':'POST'))throw fail(405,'Unsupported method.');
  return res.json(await devices(await token(recovery),action,req.body||{},sign));
 }
 if(!publicGet&&!admin&&!member)throw fail(401,'Sign in first.');
 if(member&&!publicGet&&req.headers['x-workspace']!==member)throw fail(401,'Reload your workspace.');
 if(publicGet&&req.query.mine&&!admin&&!member)throw fail(401,'Sign in to preview this workspace.');
 const account=view?.account||(publicGet&&!req.query.mine?'owner':scope);
 const personal=account!=='owner';
 if(personal&&!view)await requirePassword();
 const registry=personal||view||action==='viewer-link'?await directory():null;
 const row=personal?memberRecord(registry,account):null;
 const shareVersion=(personal?row.shareVersion:registry?.ownerShareVersion)||'';
 if(view&&(view.version||'')!==shareVersion)throw fail(410,'This viewer link was revoked.');
 if(personal&&!row.stateId)throw fail(403,'Connect your Google Drive first.');
 if(action==='viewer-link'&&method==='POST'){
  if(!adminSession&&!member)throw fail(403,'Sign in through your browser to share.');
  return res.json(issueViewer(account,origin,shareVersion));
 }
 if(action==='revoke-viewers'){
  if(method!=='POST')throw fail(405,'Use POST to revoke viewer links.');
  if(!adminSession&&!member)throw fail(403,'Sign in to manage viewer links.');
  const replacement=randomBytes(16).toString('hex');
  await directory(reg=>{
   if(personal)memberRecord(reg,account).shareVersion=replacement;
   else reg.ownerShareVersion=replacement;
  });
  return res.json({ok:true});
 }
 if(action==='mobile'&&method==='GET'){
  const key=(req.headers.authorization||'').replace(/^Bearer /,'');if(!valid(key,'phone'))throw fail(401,'Pair this device first.');
  const route=['tools/today','tools/notebook','workspace/files'].includes(req.query.route)?req.query.route:'workspace';
  const age=Math.min(3600,Math.floor((Number(key.split('.')[1])-Date.now())/1000));res.setHeader('Set-Cookie',cookie('admin',sign('companion',age*1000),age));return res.redirect(302,origin+'/#'+route);
 }
 const access=personal?await memberAccess(account,exchange):await ownerAccess();
 const headers={Authorization:'Bearer '+access};
 const id=personal?row.stateId:config.DRIVE_STATE_ID;
 const memberDrive=personal?id:undefined;
 const folderToken=()=>personal?Promise.resolve(access):folderAccess(access);
 const latest=()=>readDocument(access,id);
 const noteToken=async(state,key)=>state.index.find(i=>i.id===key)?.visible?(await folderToken()||access):access;
 async function updateDisplayName(state){
  const name=state.tracker?.profile?.name;
  if(!personal||!name||row.name===name)return;
  // A failed directory update must not invalidate an already completed Drive save.
  // Retry on the next private read while retaining the returned revision.
  try{
   await directory(reg=>{
    const current=memberRecord(reg,account);
    if(current.name===name||current.name!==row.name)return false;
    current.name=name;
   });
  }catch{console.warn('Register display name refresh deferred.')}
 }
 const reviews=async()=>((registry||await directory()).reviews).filter(r=>r.account===account);
 if(action==='note-status'&&method==='GET'){
  const list=await reviews();
  return res.json({reviews:list.map(({id,kind,status})=>({id,kind,status}))});
 }
 if(action==='submit-note'&&method==='POST'){
  const {kind,id:noteId,withdraw}=req.body||{};
  if(!['file','writing'].includes(kind)||typeof noteId!=='string')throw fail(400,'Choose a note.');
  if(withdraw){
   await directory(reg=>updateReview(reg,{kind,id:noteId,account},'withdraw'));
  }else{
   const {state}=await latest();
   const entry=await reviewFor(state,account,noteId,kind,kind==='file'?await noteToken(state,noteId):access);
   await directory(reg=>updateReview(reg,entry,'submit'));
  }
  return res.json({ok:true});
 }
 if(action==='note-file'&&method==='GET'){
  const entry=(await reviews()).find(r=>r.kind==='file'&&r.id===req.query.id&&r.status==='approved');
  if(!entry)throw fail(404,'This note is private.');
  const {state}=await latest();
  const r=await noteBytes(state,entry,await noteToken(state,entry.id));
  if(view)readViewer(req.query.view);
  return await sendNote(res,r);
 }
 if(method==='GET'&&['state','public'].includes(action)){
  const {state,revision}=await latest();
  if(personal)state.tracker.personal=true;
  if(action==='state'){await updateDisplayName(state);return res.json({state,revision})}
  const data=published(state);
  if(personal){
   data.personal=true;
   data.profile.name ||= row.name;
   data.watermark=await ownerName();
  }
  const approved=personal||state.records?.files?.some(uploadedNote)?await reviews():[];
  if(view)data.expires=readViewer(req.query.view).expires;
  return res.json(approvedContent(state,data,account,approved));
 }
 if(method==='PUT'&&action==='state'){
  const {state,revision}=req.body||{};
  if(typeof revision!=='string'||!/^"[\x21\x23-\x7E]{1,512}"$/.test(revision)||state?.version!==1||!Array.isArray(state.index)||!Array.isArray(state.tracker?.habits)||!['files','notes','goals','logs','announcements'].every(k=>Array.isArray(state.records?.[k])))throw fail(400,'Invalid workspace or revision.');
  const previous=personal||state.tracker.tasks===undefined||state.tracker.planner===undefined?await latest():null;
  if(previous&&previous.revision!==revision)throw fail(409,'The workspace changed. Reload the latest save.');
  // Preserve fields absent from older Android builds on unrelated edits.
  if(state.tracker.planner===undefined&&previous?.state.tracker?.planner)state.tracker.planner=previous.state.tracker.planner;
  if(state.tracker.tasks===undefined&&previous?.state.tracker?.tasks)state.tracker.tasks=previous.state.tracker.tasks;
  if(personal){
   state.tracker=validate({...state.tracker,personal:true});
   if(!state.tracker.profile?.name)throw fail(400,'A display name is required.');
   for(const list of [state.index,...keys.map(k=>state.records[k]),state.records.files,state.records.goals]){
    const ids=new Set();
    for(const item of list){
     if(typeof item?.id!=='string'||!/^[-\w]{1,100}$/.test(item.id)||ids.has(item.id))throw fail(400,'Invalid record identifier.');
     ids.add(item.id);
    }
   }
   await checkMemberFiles(access,id,state,previous.state);
  }
  const savedRevision=await writeDocument(access,id,revision,state);
  await updateDisplayName(state);
  return res.json({revision:savedRevision});
 }
 if(action==='folders-status'&&method==='GET'){
  const folders=await folderToken();
  return res.json({connected:!!folders,repair:!!recovery,folderId:folders?await rootFolder(folders,false,memberDrive):null});
 }
 if(action==='drive-links'&&method==='POST'){
  const folders=await folderToken();
  if(!folders)throw fail(409,'Connect Drive folders first.');
  return res.json({folders:await categoryFolders(folders,memberDrive)});
 }
 if(action==='arrange'&&method==='POST'){
  const {state,revision}=await latest();
  if(req.body?.revision!==revision)throw fail(409,'Drive changed. Sync before arranging files.');
  const item=state.index.find(x=>x.id===req.body.id);
  const file=state.records.files.find(x=>x.id===req.body.id&&!x._deleted);
  if(!item||!file)throw fail(404,'Attachment not found.');
  return res.json(await arrangeFile(access,item,file,state.tracker,memberDrive));
 }
 if(action==='upload'&&method==='POST')return res.json(await beginUpload(access,req.body||{},req.headers.origin||null,memberDrive));
 if(['pdf','media','attachment'].includes(action)&&method==='GET'){
  const {state}=await latest(),key=String(req.query.id||'');
  if(action==='attachment')res.setHeader('Content-Disposition','attachment');
  if(action==='pdf'&&!published(state).pdfs.some(x=>x.id===key))throw fail(404,'PDF unavailable.');
  const match=state.index.find(x=>x.id===key);if(!match)throw fail(404,'File unavailable.');
  const item=action==='media'&&publicGallery(state).find(f=>f.id===key);
  if(action==='media'&&!item)throw fail(404,'File unavailable.');
  const source=match.visible?{Authorization:'Bearer '+await folderToken()}:{...headers};
  if(item&&/^bytes=(?:\d+-\d*|-\d+)$/.test(req.headers.range||''))source.Range=req.headers.range;
  const r=await fetch(drive+encodeURIComponent(match.fileId)+'?alt=media',{headers:source});
  if(r.status===416)return res.status(416).end();
  if(!r.ok)throw fail(502,'Attachment unavailable.');
  if(view)readViewer(req.query.view);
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
 }catch(e){if(!res.headersSent)res.status(e.status||500).json({error:(((admin||member)&&e.status)||e.status<500)?e.message:'Drive is unavailable. The owner can reconnect in Setup & export.'});}
}
