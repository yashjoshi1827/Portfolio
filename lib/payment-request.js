import {createHash} from 'node:crypto';
import {fail,ownerEmail} from './workspace-access.js';
import {validDate} from '../dist/quest-model.js';

export const mailEnabled=()=>Boolean(process.env.RESEND_API_KEY?.trim()&&process.env.PAYMENT_FROM_EMAIL?.trim());
export async function emailPayment(directory,body){
 if(!mailEnabled())throw fail(503,'Set RESEND_API_KEY and PAYMENT_FROM_EMAIL on this deployment.');
 const {id,amount,due,url}=body;
 const row=(await directory()).users.find(r=>r.id===id);
 if(!row||!['approved','paused','discontinued'].includes(row.status)||row.email===ownerEmail)
  throw fail(400,'Choose an existing member.');
 if(typeof amount!=='string'||!/^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/.test(amount)||Number(amount)<=0)
  throw fail(400,'Enter a positive amount in rupees with up to two decimal places.');
 if(!validDate(due))throw fail(400,'Choose a due date.');
 let link;
 try{
  link=new URL(url);
  if(link.protocol!=='https:'||link.username||link.password||link.href.length>1500)throw Error();
 }catch{throw fail(400,'Enter a secure HTTPS payment link.')}
 const value=Number(amount).toFixed(2);
 const requestId=createHash('sha256').update(JSON.stringify([id,row.email,value,due,link.href])).digest('hex');
 if(row.payment?.requestId===requestId&&Date.now()-Date.parse(row.payment.at)<86400000)
  return {accepted:true,duplicate:true};
 const data={from:process.env.PAYMENT_FROM_EMAIL.trim(),to:[row.email],reply_to:ownerEmail,
  subject:'Personal Workspace payment request · INR '+value,
  text:['Hello,','','You have a payment request for your Personal Workspace account.',
    'Amount in INR  '+value,'Due date  '+due,'','Review and pay using this link',link.href,'',
    'This email does not charge you automatically. If you have already paid or have a question, reply to this email.','',
    'Personal Workspace'].join('\n')};
 let result;
 try{
  const r=await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(10000),
   headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY.trim(),'Content-Type':'application/json','Idempotency-Key':'workspace/'+requestId},
   body:JSON.stringify(data)});
  if(!r.ok)throw fail(502,'Resend declined the request. Check the API key, verified sender and sending limits.');
  result=await r.json();
  if(!result.id)throw Error();
 }catch(error){
  if(error.status===502)throw error;
  throw fail(502,'Could not confirm acceptance. Check Resend before changing the request. Retrying the same details within 24 hours avoids duplicate emails.');
 }
 try{
  await directory(reg=>{
   const current=reg.users.find(r=>r.id===id&&r.email===row.email&&r.status!=='deleting');
   if(!current)throw Error();
   current.payment={requestId,amount:value,due,at:new Date().toISOString()};
  });
 }catch{return {accepted:true,unrecorded:true}}
 return {accepted:true};
}
