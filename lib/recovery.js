import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';

// Bind a renewed offline grant to the same deployment secret, OAuth client and workspace.
// The browser can transfer this opaque value to Vercel without seeing the Google token.
function key(){
 const {SESSION_SECRET,GOOGLE_CLIENT_ID,DRIVE_STATE_ID}=process.env;
 if(!SESSION_SECRET||SESSION_SECRET.length<32||!GOOGLE_CLIENT_ID||!DRIVE_STATE_ID)throw Error('Invalid configuration');
 return createHash('sha256').update(JSON.stringify(['studio-bootstrap-v1',SESSION_SECRET,GOOGLE_CLIENT_ID,DRIVE_STATE_ID])).digest();
}
export function seal(value){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv);
 return Buffer.concat([iv,cipher.update(value),cipher.final(),cipher.getAuthTag()]).toString('base64url');
}
export function unseal(value){
 const data=Buffer.from(value,'base64url');
 if(data.length<29)throw Error('Invalid grant');
 const cipher=createDecipheriv('aes-256-gcm',key(),data.subarray(0,12));
 cipher.setAuthTag(data.subarray(-16));
 return Buffer.concat([cipher.update(data.subarray(12,-16)),cipher.final()]).toString();
}
