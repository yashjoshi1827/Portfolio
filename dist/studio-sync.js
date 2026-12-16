import {folderPath} from './filing.js';
import {transact,validate} from './quest-model.js';
const endpoint='/api/portfolio?action=';
export async function call(action,method='GET',data){
 const r=await fetch(endpoint+action,{method,cache:'no-store',headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});
 if(r.status===401&&action!=='session'){location.replace('/#workspace');setTimeout(()=>location.reload(),0);throw Error('Owner session expired. Sign in again.')}
 if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Drive is unavailable.');return r.json();
}
let current,callbacks,busy=false,pending=0,status='',loop;
const revKey='studio-drive-revision',dirtyKey='studio-drive-dirty';
const tell=text=>{status=text;document.querySelectorAll('[data-sync-status]').forEach(el=>el.textContent=text)};
export function syncStatus(){return status}
export function startSync(fns){callbacks=fns;clearInterval(loop);loop=setInterval(()=>{if(!document.hidden)syncNow().catch(e=>tell(e.message))},20000);return syncNow()}
export function changed(){if(!callbacks)return;tell('Waiting to sync…');localStorage.setItem(dirtyKey,'yes');pending++;clearTimeout(changed.timer);changed.timer=setTimeout(()=>syncNow().catch(e=>tell(e.message)),700)}
export async function syncNow(organize=false){
 if(!callbacks)return;
 if(busy){if(organize)throw Error('A sync is in progress. Wait until it finishes and retry.');return}
 busy=true;
 try{
  const remote=await call('state'),dirty=localStorage.getItem(dirtyKey)==='yes',last=localStorage.getItem(revKey);
  if((dirty||organize)&&last!==remote.revision)throw Error('Drive changed on another device. Export this device’s backup before choosing Load latest.');
  if(!dirty&&!organize){
   if(!last){
    const {records}=await callbacks.snapshot(),tracker=await transact();
    const hasWorkspace=Object.values(records).some(list=>list.length);
    const hasHabits=tracker.groups?.length||tracker.sections?.length||tracker.habits.some(h=>Object.keys(h.checks).length||!['revise','walk','build','write','lab','review'].includes(h.id));
    if(hasWorkspace||hasHabits){
     const occupied=remote.state.tracker.groups?.length||remote.state.tracker.sections?.length||Object.values(remote.state.records).some(list=>list.length)||remote.state.tracker.habits.some(h=>Object.keys(h.checks).length);
     if(occupied)throw Error('This device and Drive both contain work. Export a backup, then choose Load latest.');
     localStorage.setItem(revKey,remote.revision);changed();tell('Moving existing device records to Drive');return;
    }
   }
   if(last!==remote.revision||!current)await apply(remote);tell('Up to date with Google Drive');return;
  }
  const version=pending;
  const {records,attachments}=await callbacks.snapshot(),index=[];
  const tracker=await transact();
  const local=new Map(attachments.map(a=>[a.id,a.blob]));
  for(const file of records.files.filter(f=>!f._deleted)){
   const id=file.id;
   const known=remote.state.index.find(i=>i.id===id);
   if(known&&(!organize||known.visible)){index.push(known);continue}
   const blob=local.get(id)||(known?await attachment(id,file.type):null);
   if(!blob)throw Error('The device copy of '+file.name+' is missing.');
   tell('Uploading '+file.name+' to Drive…');
   const task=await call('upload','POST',{id,name:file.name,type:file.type,path:folderPath(file,tracker)});
   if(organize&&!task.visible)throw Error('Connect Drive folders in Settings first.');
   let fileId=task.fileId;
   if(!fileId){
    const response=await fetch(task.url,{method:'PUT',headers:{'Content-Type':task.type},body:blob});
    if(!response.ok)throw Error('Upload failed. The file is saved locally. Retry Sync now.');
    fileId=(await response.json()).id;
   }
   if(!fileId)throw Error('Drive did not confirm the upload.');
   index.push({id,type:blob.type,fileId,visible:task.visible});
  }
  if(version!==pending){changed();return}
  const state={version:1,records,index,tracker,paused:localStorage.getItem('yash-motion-paused')==='true'};
  const saved=await call('state','PUT',{state,revision:last});current=state;localStorage.setItem(revKey,saved.revision);
  if(pending===version){
   localStorage.removeItem(dirtyKey);tell('Saved to Google Drive');await callbacks.saved();
  }else changed();
 }finally{busy=false}
}
export async function attachment(id,type){
 const r=await fetch(endpoint+'attachment&id='+encodeURIComponent(id),{cache:'no-store'});
 if(!r.ok)throw Error('Could not load the attachment from Drive.');
 const bytes=await r.blob();return bytes.slice(0,bytes.size,type);
}
let restoring=false;
export function applying(){return restoring}
async function apply({state,revision}){
 const version=pending,tracker=validate(state.tracker),blobs=[];
 const existing=new Map((await callbacks.snapshot()).attachments.map(x=>[x.id,x.blob]));
 for(const item of state.index){
  const blob=existing.get(item.id);
  if(blob)blobs.push({id:item.id,blob});
 }
 if(version!==pending)throw Error('Local edits are waiting. Retry sync.');
 restoring=true;
 try{await callbacks.restore(state.records,blobs,tracker);current=state;localStorage.setItem(revKey,revision);localStorage.removeItem(dirtyKey);await callbacks.saved()}finally{restoring=false}
}
export async function reloadDrive(){if(busy)throw Error('A sync is in progress.');busy=true;try{await apply(await call('state'));tell('Loaded latest save')}finally{busy=false}}
