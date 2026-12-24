import {createHash} from 'node:crypto';
import {database,fail} from './workspace-access.js';

// Only call with a signature-checked, unexpired session. No account, IP or
// raw credential is needed to deny further use of that particular session.
export async function sessionRevoked(ticket, revoke=false){
 if(!process.env.DATABASE_URL && process.env.VERCEL_ENV!=='production')return false;
 const key=createHash('sha256').update(ticket).digest('hex');
 try{
  const sql=await database();
  if(revoke){
   const expiry=new Date(Number(ticket.split('.')[1])).toISOString();
   await sql`WITH cleanup AS (
    DELETE FROM personal_workspace_revocations WHERE expires_at<=now()
   ) INSERT INTO personal_workspace_revocations (token_digest,expires_at)
   VALUES (${key},${expiry}) ON CONFLICT (token_digest) DO NOTHING`;
   return true;
  }
  const rows=await sql`SELECT 1 FROM personal_workspace_revocations
   WHERE token_digest=${key} AND expires_at>now()`;
  return rows.length>0;
 }catch{
  throw fail(503,revoke?'Sign-out could not be confirmed. Please try again.':'Session verification unavailable. Please try again.');
 }
}
