import {folderPath} from '../dist/filing.js';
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
 if(!result.ok){
  const detail=await result.json().catch(()=>({}));
  const reason=detail.error?.errors?.[0]?.reason;
  if(reason==='storageQuotaExceeded')throw error('Drive is full. Free up storage and retry.');
  if(result.status===429||result.status>=500)throw error('Drive is busy. Retry in a moment.');
  if(result.status===404)throw error('A connected file or folder is missing. Check your Drive trash.');
  throw error('Drive folder access expired or was denied. Choose Reconnect Drive in Setup & export.');
 }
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
 if(active?.until>Date.now()&&active.source===access)return active.token;
 const id=await grantId(access);
 if(!id)return null;
 const file=await fetch(base+'/'+id+'?alt=media',{headers:auth(access)});
 if(!file.ok)throw error('Reconnect Drive folders in Settings.');
 const bytes=Buffer.from(await file.arrayBuffer());
 if(bytes.length<29)throw error('The folder grant is incomplete. Reconnect Drive.');
 const cipher=createDecipheriv('aes-256-gcm',key(),bytes.subarray(0,12));
 cipher.setAuthTag(bytes.subarray(-16));
 let refresh;
 try{refresh=Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]).toString()}
 catch{throw error('Reconnect Drive folders in Settings.')}
 const data=await read('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'refresh_token',client_id:process.env.GOOGLE_CLIENT_ID,client_secret:process.env.GOOGLE_CLIENT_SECRET,refresh_token:refresh})});
 active={source:access,token:data.access_token,until:Date.now()+(data.expires_in-90)*1000};
 return active.token;
}
const folders=new Map();
async function folder(access,parent,name,create=true,workspace=process.env.DRIVE_STATE_ID){
 const identifier=digest(JSON.stringify([workspace,parent,name]));
 if(!create)return find(access,`'${parent}' in parents and appProperties has { key='studioFolder' and value='${identifier}' }`);
 const pendingKey=digest(access+':'+identifier);
 if(folders.has(pendingKey))return folders.get(pendingKey);
 const promise=(async()=>{
  const existing=await find(access,"'"+parent+"' in parents and appProperties has { key='studioFolder' and value='"+identifier+"' }");
  if(existing||!create)return existing;
  return (await read(base,{method:'POST',headers:{...auth(access),'Content-Type':'application/json'},body:JSON.stringify({name,mimeType:'application/vnd.google-apps.folder',parents:[parent],appProperties:{studioFolder:identifier}})})).id;
 })();
 folders.set(pendingKey,promise);
 try{return await promise}finally{folders.delete(pendingKey)}
}
export const rootFolder=(access,create=true,workspace)=>folder(access,'root',workspace?'Personal Workspace':'Portfolio Studio',create,workspace);
async function destination(access,path,workspace){
 let parent=await rootFolder(access,true,workspace);
 for(const name of path.slice(0,6))parent=await folder(access,parent,clean(name),true,workspace);
 return parent;
}
export async function beginUpload(access,meta,origin,workspace){
 const visible=workspace?access:await folderAccess(access);
 const headers=auth(visible||access);
 let parent=visible?'root':'appDataFolder';
 if(visible){
  const parts=Array.isArray(meta.path)?meta.path.slice(0,6):['Files'];
  parent=await destination(visible,parts,workspace);
 }
 const id=digest((workspace||process.env.DRIVE_STATE_ID)+':'+(meta.id||randomBytes(16).toString('hex')));
 const existing=await find(visible||access,"'"+parent+"' in parents and appProperties has { key='studioItem' and value='"+id+"' }",visible?'drive':'appDataFolder');
 if(existing)return {fileId:existing,visible:!!visible};
 const type=/^[\w.+-]+\/[\w.+-]+$/.test(meta.type)?meta.type:'application/octet-stream';
 const response=await fetch(upload+'?uploadType=resumable&fields=id',{method:'POST',redirect:'error',headers:{...headers,'Content-Type':'application/json','X-Upload-Content-Type':type,...(origin?{Origin:origin}:{})},body:JSON.stringify({name:clean(meta.name),parents:[parent],mimeType:type,appProperties:{studioItem:id}})});
 // Never forward a private upload to an arbitrary Location or redirect.
 let target;
 try{target=new URL(response.headers.get('location'))}catch{}
 if(!response.ok||!target||target.origin+target.pathname!==upload||target.username||
    target.password||target.hash||!target.searchParams.get('upload_id'))
  throw error('Could not start Drive upload.');
 return {url:target.href,visible:!!visible,type};
}

// Refile only indexed files bearing this workspace's own identifier. Google does
// not allow appDataFolder items to change spaces, so stream those into a new file.
export async function arrangeFile(access,item,file,tracker,workspace){
 const visible=workspace?access:await folderAccess(access);
 if(!visible)throw error('Connect Drive folders before arranging uploads.');
 const path=folderPath(file,tracker),source=base+'/'+encodeURIComponent(item.fileId);
 if(!item.visible){
  if(workspace)throw error('Refresh this file from your Drive.');
  const info=await read(source+'?fields=name,spaces,trashed',{headers:auth(access)});
  if(info.trashed||!info.spaces?.includes('appDataFolder')||info.name===grantName()||item.fileId===process.env.DRIVE_STATE_ID)throw error('The indexed file is unavailable for organization.');
  const task=await beginUpload(access,{id:item.id,name:file.name,type:file.type,path},null);
  if(task.fileId)return {fileId:task.fileId};
  const original=await fetch(source+'?alt=media',{headers:auth(access)});
  if(!original.ok||!original.body)throw error('Original unavailable. Private copy was left in place.');
  const headers={'Content-Type':task.type};
  const length=original.headers.get('content-length');
  if(length&&!original.headers.get('content-encoding'))headers['Content-Length']=length;
  const copy=await read(task.url,{method:'PUT',redirect:'error',headers,body:original.body,duplex:'half'});
  if(!copy.id)throw error('Drive did not confirm the copy. Retry organizing.');
  return {fileId:copy.id};
 }
 const headers=auth(visible);
 const meta=await read(source+'?fields=id,appProperties,parents,trashed',{headers});
 const skip={fileId:item.fileId,skipped:true};
 if(meta.trashed||meta.appProperties?.studioItem!==digest((workspace||process.env.DRIVE_STATE_ID)+':'+item.id)||meta.parents?.length!==1)return skip;
 const from=meta.parents[0];
 // Preserve deliberate moves to a personal folder outside this application's tree.
 const parent=await fetch(base+'/'+encodeURIComponent(from)+'?fields=appProperties,trashed',{headers});
 if(parent.status===404||parent.status===403)return skip;
 if(!parent.ok)throw error('Could not verify the original folder. Retry organizing.');
 const previous=await parent.json();
 if(previous.trashed||!previous.appProperties?.studioFolder)return skip;
 const target=await destination(visible,path,workspace);
 if(from!==target){
  const args=new URLSearchParams({addParents:target,removeParents:from,fields:'id'});
  await read(source+'?'+args,{method:'PATCH',headers:{...headers,'Content-Type':'application/json'},body:'{}'});
 }
 return {fileId:item.fileId};
}

export async function categoryFolders(access,workspace){
 const root=await rootFolder(access,true,workspace);
 return Promise.all(['Projects','Notes','Study Material','Software','Articles','Files'].map(async name=>({name,id:await folder(access,root,name,true,workspace)})));
}
