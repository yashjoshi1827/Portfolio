import {usageSummary} from './usage.js';
import {neon} from '@neondatabase/serverless';
import {createHash,randomBytes} from 'node:crypto';
import {seal,unseal} from './recovery.js';

export const fail=(status,message)=>Object.assign(Error(message),{status});
export const ownerEmail='yashjoshi1827@gmail.com';
const files='https://www.googleapis.com/drive/v3/files';
const upload='https://www.googleapis.com/upload/drive/v3/files';
const auth=access=>({Authorization:'Bearer '+access});
const digest=s=>createHash('sha256').update(s).digest('hex');
const accountPattern=/^[a-f0-9]{64}$/;
const viewerLife=12*60*60*1000;

export function issueViewer(account,origin,version=""){
 if(account!=='owner'&&!accountPattern.test(account))throw fail(403,'Invalid account.');
 if(!origin)throw fail(503,'Configure the website address.');
 const expires=Date.now()+viewerLife;
 const value=seal(JSON.stringify({purpose:'viewer',account,version,expires,nonce:randomBytes(16).toString('hex')}));
 const url=new URL('/',origin);
 url.searchParams.set('view',value);
 return {url:url.href,expires};
}
export function readViewer(value){
 try{
  if(typeof value!=='string'||value.length>700)throw Error();
  const link=JSON.parse(unseal(value));
  if(link.purpose!=='viewer'||!Number.isSafeInteger(link.expires)||link.expires<=Date.now()||
     link.expires>Date.now()+viewerLife||!(link.account==='owner'||accountPattern.test(link.account)))throw Error();
  return link;
 }catch{throw fail(410,'This viewer link has expired or is invalid. Ask for a new link.')}
}

export async function googleIdentity(access){
 const r=await fetch('https://www.googleapis.com/oauth2/v2/userinfo',{headers:auth(access)});
 if(!r.ok)throw fail(502,'Google could not verify this login.');
 const who=await r.json();
 if(who.verified_email!==true||!who.email||!who.id)throw fail(403,'Choose a verified Google account.');
 return {id:digest('google:'+who.id),email:who.email.toLowerCase()};
}

// The login table has no profile, file, publication or approval data.
let db;
export async function database(){
 if(!process.env.DATABASE_URL)throw fail(503,'Connect Neon to the Personal Workspace project to enable new accounts.');
 if(!db){
  const sql=neon(process.env.DATABASE_URL);
  await sql`CREATE TABLE IF NOT EXISTS personal_workspace_logins (
    account_id text PRIMARY KEY, email text NOT NULL,
    google_credential text, last_login timestamptz NOT NULL DEFAULT now()
  )`;
  await sql`CREATE TABLE IF NOT EXISTS personal_workspace_auth (
    account_id text PRIMARY KEY REFERENCES personal_workspace_logins(account_id) ON DELETE CASCADE,
    login_id text UNIQUE, password_hash text, generation text NOT NULL
  )`;
  await sql`CREATE TABLE IF NOT EXISTS personal_workspace_attempts (
    bucket text PRIMARY KEY, attempts integer NOT NULL, until_at timestamptz NOT NULL
  )`;
  await sql`CREATE TABLE IF NOT EXISTS personal_workspace_revocations (
    token_digest text PRIMARY KEY, expires_at timestamptz NOT NULL
  )`;
  db=sql;
 }
 return db;
}
export async function saveLogin(who,refresh){
 const sql=await database();
 const credential=refresh?seal(JSON.stringify({purpose:'drive',account:who.id,refresh})):null;
 await sql`INSERT INTO personal_workspace_logins (account_id,email,google_credential)
   VALUES (${who.id},${who.email},${credential})
   ON CONFLICT (account_id) DO UPDATE SET email=excluded.email,last_login=now(),
    google_credential=COALESCE(excluded.google_credential,personal_workspace_logins.google_credential)`;
 await sql`INSERT INTO personal_workspace_auth(account_id,generation)
  VALUES (${who.id},${randomBytes(16).toString("hex")}) ON CONFLICT DO NOTHING`;
}
export async function loginRecord(account){
 const sql=await database();
 const [row]=await sql`SELECT email,google_credential,generation,login_id,
 (password_hash IS NOT NULL)::int AS ready FROM personal_workspace_logins
 LEFT JOIN personal_workspace_auth USING(account_id) WHERE account_id=${account}`;
 if(!row)throw fail(401,'Sign in with Google again.');
 return row;
}
export async function memberAccess(account,exchange){
 const row=await loginRecord(account);
 let grant;
 try{grant=JSON.parse(unseal(row.google_credential))}catch{}
 if(grant?.purpose!=='drive'||grant.account!==account||!grant.refresh)throw fail(409,'Connect your Google Drive again.');
 let data;
 try{data=await exchange({grant_type:'refresh_token',refresh_token:grant.refresh})}
 catch(error){
  if(error.code!=='expired')throw error;
  // A test grant can expire after seven days. Keep the original Drive state
  // and never clear a newer connection made in another tab.
  const sql=await database();
  await sql`UPDATE personal_workspace_logins SET google_credential=NULL
    WHERE account_id=${account} AND google_credential=${row.google_credential}`;
  throw fail(409,'Drive permission expired. Reconnect Google Drive from your workspace.');
 }
 const who=await googleIdentity(data.access_token);
 if(who.id!==account||who.email===ownerEmail)throw fail(403,'Drive identity mismatch.');
 return data.access_token;
}

async function readJson(r){
 if(!r.ok)throw fail(502,'Could not access Google Drive. Reconnect the account and retry.');
 return r.json();
}
export async function readDocument(access,id){
 const headers=auth(access);
 const path=encodeURIComponent(id);
 const revision=async()=>(await readJson(await fetch('https://www.googleapis.com/drive/v2/files/'+path+'?fields=etag',{headers}))).etag;
 for(let i=0;i<3;i++){
  const before=await revision();
  const state=await readJson(await fetch(files+'/'+path+'?alt=media',{headers}));
  if(before&&before===await revision())return {state,revision:before};
 }
 throw fail(409,'Drive changed while loading. Try again.');
}
export async function writeDocument(access,id,revision,state){
 const r=await fetch('https://www.googleapis.com/upload/drive/v2/files/'+encodeURIComponent(id)+'?uploadType=media&fields=etag',{
  method:'PUT',headers:{...auth(access),'If-Match':revision,'Content-Type':'application/json'},body:JSON.stringify(state)
 });
 if(r.status===412)throw fail(409,'Drive changed on another device. Reload the latest version before saving.');
 return (await readJson(r)).etag;
}

// Each file is looked up within the authenticated user's private appDataFolder.
// Always use the oldest document when concurrent first connections race.
async function privateDocument(access,name,initial,create=true){
 const headers=auth(access);
 const params=new URLSearchParams({q:"trashed = false and name = '"+name+"'",spaces:'appDataFolder',orderBy:'createdTime',fields:'files(id,createdTime)'});
 const find=async()=>(await readJson(await fetch(files+'?'+params,{headers}))).files[0]?.id;
 const existing=await find();
 if(existing||!create)return existing;
 const boundary='workspace-'+randomBytes(12).toString('hex');
 const meta=JSON.stringify({name,parents:['appDataFolder'],mimeType:'application/json'});
 const body=['--'+boundary,'Content-Type: application/json','',''+meta,'--'+boundary,'Content-Type: application/json','',JSON.stringify(initial),'--'+boundary+'--',''].join('\r\n');
 const created=await readJson(await fetch(upload+'?uploadType=multipart&fields=id',{method:'POST',headers:{...headers,'Content-Type':'multipart/related; boundary='+boundary},body}));
 return await find()||created.id;
}
export async function createWorkspace(access,account,name){
 return privateDocument(access,'personal-workspace-'+account+'.json',{
  version:1,index:[],tracker:{version:1,personal:true,groups:[],habits:[],tasks:[],profile:{name}},
  records:{logs:[],goals:[],files:[],notes:[],announcements:[]}
 });
}
export async function register(access,change){
 const id=await privateDocument(access,'personal-workspace-webapp-'+digest(process.env.DRIVE_STATE_ID)+'.json',{users:[],reviews:[]},Boolean(change));
 if(!id)return {users:[],reviews:[]};
 for(let attempt=0;attempt<4;attempt++){
  const {state,revision}=await readDocument(access,id);
  if(!Array.isArray(state.users)||!Array.isArray(state.reviews))throw fail(502,'The owner register needs attention.');
  if(!change||change(state)===false)return state;
  try{await writeDocument(access,id,revision,state);return state}
  catch(e){if(e.status!==409||attempt===3)throw e}
 }
}
export function memberRecord(registry,id){
 const record=registry.users.find(row=>row.id===id);
 if(record?.status!=='approved')throw fail(403,'Workspace access requires owner approval.');
 return record;
}
export function requestAccess(registry,id,email,body){
 const field=(value,limit)=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,limit):'';
 const realName=field(body.realName,100),name=field(body.name,65);
 if(!realName||!name)throw fail(400,'Enter your real name and a display name.');
 const row=registry.users.find(item=>item.id===id);
 if(row&&!['pending','declined'].includes(row.status))throw fail(409,'Please contact the owner about your existing account.');
 if(row?.status==='pending')return false;
 const data={id,email,realName,name,shareVersion:randomBytes(16).toString('hex'),status:'pending',requested:new Date().toISOString()};
 if(row)Object.assign(row,data);
 else registry.users.push(data);
}
export function decideAccount(registry,{id,decision}){
 const row=registry.users.find(item=>item.id===id);
 if(!row||!['approved','declined'].includes(decision))throw fail(400,'Choose an account and a decision.');
 if(row.status!=='pending')throw fail(409,'This request has already been reviewed.');
 row.status=decision;
 row.reviewed=new Date().toISOString();
}
export function visibleRegister(registry){
 const now=Date.now();
 return {users:registry.users.map(row=>{
   const {id,name,realName,email,status,requested,payment}=row;
   return {id,name,realName,email,status,requested,payment,usage:usageSummary(row,now)};
  }),
  reviews:registry.reviews.filter(r=>r.status==='pending').map(({account,id,kind,title,fingerprint})=>({account,id,kind,title,fingerprint}))};
}

// A browser can name an upload only if this app created it for that user's workspace.
export async function checkMemberFiles(access,id,state,previous){
 const known=new Map(previous.index.map(item=>[item.id,item.fileId]));
 const seen=new Set(),filesSeen=new Set();
 for(const item of state.index){
  if(item.visible!==true||typeof item.fileId!=='string'||!/^[-\w]{1,256}$/.test(item.fileId)||
     item.fileId===id||filesSeen.has(item.fileId)||seen.has(item.id))throw fail(400,'Invalid file index.');
  seen.add(item.id);filesSeen.add(item.fileId);
  if(known.get(item.id)===item.fileId)continue;
  const meta=await readJson(await fetch(files+'/'+encodeURIComponent(item.fileId)+'?fields=appProperties,ownedByMe,trashed,spaces',{headers:auth(access)}));
  if(meta.trashed||!meta.ownedByMe||!meta.spaces?.includes('drive')||meta.appProperties?.studioItem!==digest(id+':'+item.id))
   throw fail(403,'This upload is outside your workspace.');
 }
}
