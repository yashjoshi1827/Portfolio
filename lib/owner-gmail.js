import {createHash,randomBytes} from 'node:crypto';
import {fail,googleIdentity,ownerEmail} from './workspace-access.js';
import {seal,unseal} from './recovery.js';

const sendScope='https://www.googleapis.com/auth/gmail.send';
const digest=value=>createHash('sha256').update(value).digest('base64url');
const nonce=()=>randomBytes(32).toString('base64url');
const client=()=>process.env.GMAIL_CLIENT_ID?.trim();
const secret=()=>process.env.GMAIL_CLIENT_SECRET?.trim();
const redirect=origin=>origin+'/api/portfolio?action=gmail-callback';
const configured=()=>Boolean(client()&&secret());
const problem=(code,message)=>Object.assign(fail(502,message),{gmail:code});

function grantFor(reg){
 if(!configured()||!reg.gmailGrant)return null;
 try{
  const g=JSON.parse(unseal(reg.gmailGrant));
  if(g.purpose==='gmail-send'&&g.client===client()&&g.owner===ownerEmail&&g.refresh)return g;
 }catch{}
 return null;
}
export function gmailStatus(reg){
 return {missing:[!client()&&'GMAIL_CLIENT_ID',!secret()&&'GMAIL_CLIENT_SECRET'].filter(Boolean),configured:configured(),connected:!!grantFor(reg),stored:!!reg.gmailGrant,sender:ownerEmail};
}
export function gmailStart(origin,admin,mobile=false){
 if(!configured())throw fail(503,'Set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in Vercel first.');
 const state=(mobile?'pw41.':'')+nonce(),verifier=nonce();
 // The verifier stays in a protected cookie bound to this owner's current session.
 const proof=seal(JSON.stringify({purpose:'gmail-consent',state,verifier,session:digest(admin),
  expires:Date.now()+600000,client:client(),redirect:redirect(origin)}));
 const params=new URLSearchParams({client_id:client(),redirect_uri:redirect(origin),response_type:'code',
  scope:'openid email '+sendScope,login_hint:ownerEmail,access_type:'offline',prompt:'consent',
  state,code_challenge:digest(verifier),code_challenge_method:'S256'});
 return {proof,url:'https://accounts.google.com/o/oauth2/v2/auth?'+params};
}

async function exchange(params){
 let response,data;
 try{
  response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',signal:AbortSignal.timeout(10000),
   body:new URLSearchParams({...params,client_id:client(),client_secret:secret()})});
  data=await response.json();
 }catch{throw problem('unavailable','Google could not be reached. Retry shortly.')}
 if(!response.ok||!data.access_token){
  if(data.error==='invalid_client')throw problem('client','Check the Gmail OAuth client ID and secret in Vercel.');
  throw problem('reconnect','Gmail authorization failed. Reconnect the sender in the owner dashboard.');
 }
 if((params.code||data.scope)&&!String(data.scope||'').split(/\s+/).includes(sendScope))
  throw problem('permission','Reconnect Gmail and allow sending email.');
 let who;
 try{who=await googleIdentity(data.access_token)}
 catch{throw problem('identity','Google could not verify the Gmail account. Reconnect and try again.')}
 if(who.email!==ownerEmail)throw problem('owner','Connect the verified owner Gmail account.');
 return data;
}
export async function gmailFinish(directory,origin,admin,proof,query){
 let challenge;
 try{challenge=JSON.parse(unseal(proof))}catch{}
 if(!configured()||challenge?.purpose!=='gmail-consent'||challenge.state!==query.state||
    challenge.session!==digest(admin)||challenge.expires<=Date.now()||
    challenge.client!==client()||challenge.redirect!==redirect(origin))return 'timeout';
 if(query.error||typeof query.code!=='string'||!query.code)return 'cancelled';
 const data=await exchange({grant_type:'authorization_code',code:query.code,
  redirect_uri:challenge.redirect,code_verifier:challenge.verifier});
 if(!data.refresh_token)return 'permission';
 const grant=seal(JSON.stringify({purpose:'gmail-send',client:client(),owner:ownerEmail,refresh:data.refresh_token}));
 await directory(reg=>{reg.gmailGrant=grant});
 return 'connected';
}
export async function gmailAccess(reg){
 if(!configured())throw fail(503,'Configure the Gmail OAuth client in Vercel first.');
 const grant=grantFor(reg);
 if(!grant)throw fail(409,'Connect the owner Gmail account in the dashboard.');
 const data=await exchange({grant_type:'refresh_token',refresh_token:grant.refresh});
 return data.access_token;
}
