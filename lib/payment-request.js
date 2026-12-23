import {createHash,randomUUID} from 'node:crypto';
import {fail,ownerEmail} from './workspace-access.js';
import {gmailAccess} from './owner-gmail.js';
import {validDate} from '../dist/quest-model.js';

const endpoint='https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const recent=entry=>entry&&Date.now()-Date.parse(entry.at)<86400000;
const eligible=row=>row&&['approved','paused','discontinued'].includes(row.status)&&row.email!==ownerEmail;
const unknown=()=>fail(409,'Delivery is unconfirmed. Check Gmail Sent before retrying. Identical requests are held for 24 hours.');

// Never persist payee details in the Drive register. The payment fingerprint
// includes the selected destinations so retries cannot change them silently.
export function paymentOptions(body){
 const field=(key,limit=100)=>{
  const s=body[key]??'';
  if(typeof s!=='string'||s.length>limit||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(s))
   throw fail(400,'Use a single line for each payment detail.');
  return s.trim();
 };
 const upi=field('upi'),account=field('account',20),holder=field('holder'),bank=field('bank'),ifsc=field('ifsc',11).toUpperCase(),url=field('url',1500);
 const options=[];
 if(upi){
  if(!/^[a-z0-9][a-z0-9._-]*@[a-z0-9][a-z0-9.-]*$/i.test(upi))throw fail(400,'Enter a UPI ID such as name@bank.');
  options.push('UPI ID  '+upi);
 }
 if(account||holder||bank||ifsc){
  if(!holder||!bank||!/^[0-9]{6,20}$/.test(account)||!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc))
   throw fail(400,'Complete the bank name, account holder, 6–20 digit account number and 11-character IFSC.');
  options.push(['Bank transfer','Account holder  '+holder,'Bank  '+bank,'Account number  '+account,'IFSC  '+ifsc].join('\r\n'));
 }
 let link='';
 if(url){
  try{
   const parsed=new URL(url);
   if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.href.length>1500)throw Error();
   link=parsed.href;
   options.push('Payment link  '+link);
  }catch{throw fail(400,'Enter a secure HTTPS payment link.')}
 }
 if(!options.length)throw fail(400,'Enter a UPI ID, bank transfer details or a payment link.');
 return {instructions:options.join('\r\n\r\n'),key:options.length===1&&link?link:options};
}

function message(to,value,due,instructions){
 // A single verified address is allowed. Never interpolate user-provided header text.
 if(typeof to!=='string'||to.length>254||!/^[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(to))
  throw fail(400,'Check the registered email address.');
 const text=['Hello,','','You have a payment request for your Personal Workspace account.',
  'Amount in INR  '+value,'Due date  '+due,'','Choose a payment method below. Verify the recipient before paying.','',instructions,'',
  'This email does not charge you automatically. If you have already paid or have a question, reply to this email.','',
  'Personal Workspace'].join('\r\n');
 const mime=['From: Personal Workspace <'+ownerEmail+'>','To: '+to,'Reply-To: '+ownerEmail,
  'Subject: Personal Workspace payment request - INR '+value,'MIME-Version: 1.0',
  'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',
  Buffer.from(text).toString('base64').match(/.{1,76}/g).join('\r\n'),''].join('\r\n');
 return Buffer.from(mime).toString('base64url');
}
function alreadySent(row,requestId){
 if(row.payment?.requestId===requestId&&recent(row.payment))return true;
 const prior=row.mailAttempts?.find(a=>a.requestId===requestId&&recent(a));
 if(prior&&prior.state!=='sent')throw unknown();
 return !!prior;
}

export async function emailPayment(directory,body){
 const {id,amount,due}=body;
 const reg=await directory();
 const row=reg.users.find(r=>r.id===id);
 if(!eligible(row))throw fail(400,'Choose an existing member.');
 if(typeof amount!=='string'||!/^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/.test(amount)||Number(amount)<=0)
  throw fail(400,'Enter a positive amount in rupees with up to two decimal places.');
 if(!validDate(due))throw fail(400,'Choose a due date.');
 const {instructions,key}=paymentOptions(body);
 const value=Number(amount).toFixed(2);
 const requestId=createHash('sha256').update(JSON.stringify([id,row.email,value,due,key])).digest('hex');
 if(alreadySent(row,requestId))return {accepted:true,duplicate:true};
 const raw=message(row.email,value,due,instructions);
 const access=await gmailAccess(reg);
 const attempt={key:randomUUID(),requestId,state:'pending',at:new Date().toISOString()};
 // Reserve before sending. The Drive change callback can be retried after an
 // ETag conflict, so the mail API call must stay outside it.
 const claim=await directory(latest=>{
  const current=latest.users.find(r=>r.id===id);
  if(!eligible(current)||current.email!==row.email||latest.gmailGrant!==reg.gmailGrant)
   throw fail(409,'The account or sender changed. Reload the register.');
  if(alreadySent(current,requestId))return false;
  current.mailAttempts=[...(current.mailAttempts||[]).filter(recent),attempt];
 });
 if(!claim.users.find(r=>r.id===id)?.mailAttempts?.some(a=>a.key===attempt.key))
  return {accepted:true,duplicate:true};
 const finish=success=>directory(latest=>{
  const current=latest.users.find(r=>r.id===id&&r.email===row.email);
  const record=current?.mailAttempts?.find(a=>a.key===attempt.key);
  if(!record)throw fail(409,'The register changed.');
  if(!success){current.mailAttempts=current.mailAttempts.filter(a=>a.key!==attempt.key);return}
  record.state='sent';
  current.payment={requestId,amount:value,due,at:new Date().toISOString()};
 });
 let response;
 try{
  response=await fetch(endpoint,{method:'POST',signal:AbortSignal.timeout(10000),
   headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({raw})});
 }catch{throw unknown()}
 if(!response.ok){
  if(response.status>=400&&response.status<500&&response.status!==408){
   await finish(false).catch(()=>{throw unknown()});
   throw fail(502,'Gmail declined the request. Check that the Gmail API is enabled, reconnect the sender and check sending limits.');
  }
  throw unknown();
 }
 const result=await response.json().catch(()=>null);
 if(!result?.id)throw unknown();
 try{await finish(true)}catch{return {accepted:true,unrecorded:true}}
 return {accepted:true};
}
