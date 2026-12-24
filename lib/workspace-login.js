import {randomBytes,scrypt,createHmac,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {database,fail,ownerEmail} from './workspace-access.js';

const derive=promisify(scrypt);
const key=(password,salt)=>derive(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024});
const nonce=()=>randomBytes(16).toString('hex');
const invalid=()=>fail(403,'Could not sign in. Check your ID and password, or recover with Google.');
const clean=value=>typeof value==='string'?value.trim().toLowerCase():'';
const validId=id=>/^[a-z0-9][a-z0-9._-]{3,31}$/.test(id)&&!['admin','owner','administrator','support'].includes(id);
const safePassword=p=>typeof p==='string'&&p.length<=256&&[...p].length>=15&&p.trim().length>0;

// Only short-lived, keyed counters. Even requests for unknown IDs consume a slot.
async function limit(sql,raw,max){
 const bucket=createHmac('sha256',process.env.SESSION_SECRET).update(raw).digest('hex');
 const [row]=await sql`WITH expired AS (
   DELETE FROM personal_workspace_attempts WHERE until_at <= now() AND bucket <> ${bucket}
 ) INSERT INTO personal_workspace_attempts AS a (bucket,attempts,until_at)
 VALUES (${bucket},1,now()+interval '15 minutes')
 ON CONFLICT (bucket) DO UPDATE SET
 attempts=CASE WHEN a.until_at<=now() THEN 1 ELSE a.attempts+1 END,
 until_at=CASE WHEN a.until_at<=now() THEN now()+interval '15 minutes' ELSE a.until_at END
 RETURNING attempts`;
 if(Number(row.attempts)>max)throw fail(429,'Too many attempts. Wait 15 minutes and try again.');
 return bucket;
}
export async function passwordLogin(body,req){
 const sql=await database(),loginId=clean(body.loginId);
 const client=String(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'local').split(',')[0].trim();
 const clientBucket=await limit(sql,'client:'+client,40);
 if(!validId(loginId)||!safePassword(body.password))throw invalid();
 const bucket=await limit(sql,'id:'+loginId,8);
 const [row]=await sql`SELECT account_id, email, password_hash, generation FROM personal_workspace_auth
   JOIN personal_workspace_logins USING(account_id) WHERE login_id=${loginId}`;
 const [salt,digest]=(row?.password_hash||nonce()+':'+randomBytes(64).toString('hex')).split(':');
 const actual=await key(body.password,salt);
 if(!timingSafeEqual(actual,Buffer.from(digest,'hex'))||!row?.password_hash||row.email===ownerEmail)throw invalid();
 await sql`DELETE FROM personal_workspace_attempts WHERE bucket=${bucket}`;
 await sql`UPDATE personal_workspace_attempts SET attempts=GREATEST(0,attempts-1) WHERE bucket=${clientBucket}`;
 await sql`UPDATE personal_workspace_logins SET last_login=now() WHERE account_id=${row.account_id}`;
 return {id:row.account_id,generation:row.generation};
}
export async function setPassword(account,login,body,beforeReset){
 const sql=await database();
 await limit(sql,'setup:'+account,10);
 const loginId=login.login_id||clean(body.loginId);
 if(!validId(loginId))throw fail(400,'Use 4–32 letters, numbers, dots, dashes or underscores. Start with a letter or number.');
 if(!safePassword(body.password)||body.password.toLowerCase().includes(loginId))
  throw fail(400,'Use 15–256 characters and keep your login ID out of the password.');
 const salt=nonce(),hash=salt+':'+(await key(body.password,salt)).toString('hex');
 const generation=nonce();
 if(login.login_id)await beforeReset();
 try{
  const result=await sql`UPDATE personal_workspace_auth
   SET login_id=${loginId},password_hash=${hash},generation=${generation}
   WHERE account_id=${account} AND generation=${login.generation} RETURNING account_id`;
  if(!result.length)throw fail(409,'This session has changed. Verify your account again.');
 }catch(error){
  if((error.code||error.sourceError?.code)==='23505')throw fail(409,'This login ID is unavailable. Try another.');
  throw error;
 }
 const bucket=createHmac('sha256',process.env.SESSION_SECRET).update('id:'+loginId).digest('hex');
 await sql`DELETE FROM personal_workspace_attempts WHERE bucket=${bucket}`;
 return {loginId};
}

export async function manageAccount(directory,{id,operation}){
 const sql=await database();
 const allowed={pause:['approved'],discontinue:['approved','paused'],resume:['paused','discontinued'],
  reset:['approved','paused','discontinued'],delete:['pending','declined','approved','paused','discontinued','deleting']};
 const status={pause:'paused',discontinue:'discontinued',resume:'approved',delete:'deleting'};
 if(!Object.hasOwn(allowed,operation))throw fail(400,'Choose a valid account action.');
 // Fail closed if cleanup is interrupted. A deleting row can be retried from the register.
 await directory(reg=>{
  const row=reg.users.find(r=>r.id===id);
  if(!row||row.email===ownerEmail||!allowed[operation].includes(row.status))throw fail(409,'Reload the register and choose an available action.');
  if(operation!=='reset')row.status=status[operation];
  row.shareVersion=nonce();
 });
 if(operation==='delete'){
  await sql`DELETE FROM personal_workspace_logins WHERE account_id=${id} AND email<>${ownerEmail}`;
  await directory(reg=>{
   if(!reg.users.some(r=>r.id===id&&r.status==='deleting'))return false;
   reg.users=reg.users.filter(r=>r.id!==id);
   reg.reviews=reg.reviews.filter(r=>r.account!==id);
  });
 }else{
  await sql`UPDATE personal_workspace_auth SET generation=${nonce()},
   password_hash=CASE WHEN ${operation}='reset' THEN NULL ELSE password_hash END WHERE account_id=${id}`;
 }
}
