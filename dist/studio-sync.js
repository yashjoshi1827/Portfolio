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
export function changed(){if(!callbacks)return;localStorage.setItem(dirtyKey,'yes');pending++;clearTimeout(changed.timer);changed.timer=setTimeout(()=>syncNow().catch(e=>tell(e.message)),700)}
export async function syncNow(){
 if(!callbacks||busy)return;busy=true;
 try{
  const remote=await call('state'),dirty=localStorage.getItem(dirtyKey)==='yes',last=localStorage.getItem(revKey);
  if(dirty&&last!==remote.revision)throw Error('Drive changed on another device. Export this device’s backup before choosing Load latest.');
  if(!dirty){
   if(!last){
    const {records}=await callbacks.snapshot(),tracker=await transact();
    const hasWorkspace=Object.values(records).some(list=>list.length);
    const hasHabits=tracker.sections?.length||tracker.habits.some(h=>Object.keys(h.checks).length||!['revise','walk','build','write','lab','review'].includes(h.id));
    if(hasWorkspace||hasHabits){
     const occupied=remote.state.tracker.sections?.length||Object.values(remote.state.records).some(list=>list.length)||remote.state.tracker.habits.some(h=>Object.keys(h.checks).length);
     if(occupied)throw Error('This device and Drive both contain work. Export a backup, then choose Load latest.');
     localStorage.setItem(revKey,remote.revision);changed();tell('Moving existing device records to Drive');return;
    }
   }
   if(last!==remote.revision||!current)await apply(remote);tell('Up to date with Google Drive');return;
  }
  const version=pending;
  const {records,attachments}=await callbacks.snapshot(),index=[];
  for(const {id,blob} of attachments){
   const known=remote.state.index.find(i=>i.id===id);if(known){index.push(known);continue}
   const {url}=await call('upload','POST');const r=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/octet-stream'},body:blob});
   if(!r.ok)throw Error('Attachment upload failed. Your local copy is retained.');index.push({id,type:blob.type,fileId:(await r.json()).id});
  }
  const state={version:1,records,index,tracker:await transact(),paused:localStorage.getItem('yash-motion-paused')==='true'};
  const saved=await call('state','PUT',{state,revision:last});current=state;localStorage.setItem(revKey,saved.revision);
  if(pending===version)localStorage.removeItem(dirtyKey);tell('Saved to Google Drive');await callbacks.saved();
 }finally{busy=false}
}
let restoring=false;
export function applying(){return restoring}
async function apply({state,revision}){
 const tracker=validate(state.tracker),blobs=[];
 const existing=new Map((await callbacks.snapshot()).attachments.map(x=>[x.id,x.blob]));
 for(const item of state.index){
  let blob=existing.get(item.id);if(!blob){const r=await fetch(endpoint+'attachment&id='+encodeURIComponent(item.id),{cache:'no-store'});if(!r.ok)throw Error('Could not load attachment.');const bytes=await r.blob();blob=bytes.slice(0,bytes.size,item.type)}
  blobs.push({id:item.id,blob});
 }
 restoring=true;
 try{await callbacks.restore(state.records,blobs,tracker);current=state;localStorage.setItem(revKey,revision);localStorage.removeItem(dirtyKey);await callbacks.saved()}finally{restoring=false}
}
export async function reloadDrive(){if(busy)throw Error('A sync is in progress.');busy=true;try{await apply(await call('state'));tell('Loaded latest save')}finally{busy=false}}
