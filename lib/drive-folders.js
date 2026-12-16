import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';
const base='https://www.googleapis.com/drive/v3/files';
const upload='https://www.googleapis.com/upload/drive/v3/files';
const auth=access=>({Authorization:'Bearer '+access});
const clean=value=>String(value||'Untitled').replace(/[\/\\\u0000-\u001f]/g,'-').trim().slice(0,200);
const digest=value=>createHash('sha256').update(value).digest('hex');
const scope='https://www.googleapis.com/auth/drive.file';
const error=message=>Object.assign(Error(message),{status:502});
async function read(url,init){
 const result=await fetch(url,init);
 if(!result.ok)throw error('Drive could not access the requested folder. Reconnect Drive folders in Settings.');
 return result.json();
}
async function find(access,query,space='drive'){
 const args=new URLSearchParams({q:query+' and trashed = false',spaces:space,fields:'files(id)',pageSize:1});
 return (await read(base+'?'+args,{headers:auth(access)})).files[0]?.id;
}
const grantName=()=>'studio-grant-'+digest(process.env.DRIVE_STATE_ID);
const grantId=access=>find(access,"name = '"+grantName()+"'",'appDataFolder');
const key=()=>createHash('sha256').update('studio-drive-v1:'+process.env.SESSION_SECRET).digest();
let active;
export async function storeGrant(access,data){
 if(!data.refresh_token||!data.scope?.split(' ').includes(scope))throw error('Approve access to files created by the app and retry.');
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv);
 const body=Buffer.concat([iv,cipher.update(data.refresh_token),cipher.final(),cipher.getAuthTag()]);
 let id=await grantId(access);
 if(!id)id=(await read(base,{method:'POST',headers:{...auth(access),'Content-Type':'application/json'},body:JSON.stringify({name:grantName(),parents:['appDataFolder']})})).id;
 await read(upload+'/'+id+'?uploadType=media',{method:'PATCH',headers:{...auth(access),'Content-Type':'application/octet-stream'},body});
 active=null;
}
export async function folderAccess(access){
 if(active?.until>Date.now())return active.token;
 const id=await grantId(access);
 if(!id)return null;
 const file=await fetch(base+'/'+id+'?alt=media',{headers:auth(access)});
 if(!file.ok)throw error('Reconnect Drive folders in Settings.');
 const bytes=Buffer.from(await file.arrayBuffer());
 const cipher=createDecipheriv('aes-256-gcm',key(),bytes.subarray(0,12));
 cipher.setAuthTag(bytes.subarray(-16));
 let refresh;
 try{refresh=Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]).toString()}
 catch{throw error('Reconnect Drive folders in Settings.')}
 const data=await read('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'refresh_token',client_id:process.env.GOOGLE_CLIENT_ID,client_secret:process.env.GOOGLE_CLIENT_SECRET,refresh_token:refresh})});
 active={token:data.access_token,until:Date.now()+(data.expires_in-90)*1000};
 return active.token;
}
const folders=new Map();
async function folder(access,parent,name){
 const identifier=digest(JSON.stringify([process.env.DRIVE_STATE_ID,parent,name]));
 if(folders.has(identifier))return folders.get(identifier);
 const promise=(async()=>{
  const existing=await find(access,"'"+parent+"' in parents and appProperties has { key='studioFolder' and value='"+identifier+"' }");
  if(existing)return existing;
  return (await read(base,{method:'POST',headers:{...auth(access),'Content-Type':'application/json'},body:JSON.stringify({name,mimeType:'application/vnd.google-apps.folder',parents:[parent],appProperties:{studioFolder:identifier}})})).id;
 })();
 folders.set(identifier,promise);
 try{return await promise}finally{folders.delete(identifier)}
}
export async function beginUpload(access,meta,origin){
 const visible=await folderAccess(access);
 const headers=auth(visible||access);
 let parent=visible?'root':'appDataFolder';
 if(visible){
  const parts=Array.isArray(meta.path)?meta.path.slice(0,6):['Files'];
  for(const name of ['Portfolio Studio',...parts])parent=await folder(visible,parent,clean(name));
 }
 const id=digest(process.env.DRIVE_STATE_ID+':'+(meta.id||randomBytes(16).toString('hex')));
 const existing=await find(visible||access,"'"+parent+"' in parents and appProperties has { key='studioItem' and value='"+id+"' }",visible?'drive':'appDataFolder');
 if(existing)return {fileId:existing,visible:!!visible};
 const type=/^[\w.+-]+\/[\w.+-]+$/.test(meta.type)?meta.type:'application/octet-stream';
 const response=await fetch(upload+'?uploadType=resumable&fields=id',{method:'POST',headers:{...headers,'Content-Type':'application/json','X-Upload-Content-Type':type,...(origin?{Origin:origin}:{})},body:JSON.stringify({name:clean(meta.name),parents:[parent],mimeType:type,appProperties:{studioItem:id}})});
 if(!response.ok||!response.headers.get('location'))throw error('Could not start Drive upload.');
 return {url:response.headers.get('location'),visible:!!visible,type};
}
