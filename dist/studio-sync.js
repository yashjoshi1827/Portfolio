import {folderPath,filingKey} from './filing.js';
import {transact,validate} from './quest-model.js';
const endpoint='/api/portfolio?action=';
export async function call(action,method='GET',data){
 const r=await fetch(endpoint+action,{method,cache:'no-store',headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});
 if(r.status===401&&action!=='session'){if(navigator.userAgent.includes('PortfolioStudioMobile/'))throw Error('Waiting for phone access to renew…');location.replace('/#workspace');setTimeout(()=>location.reload(),0);throw Error('Owner session expired. Sign in again.')}
 if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Drive is unavailable.');return r.json();
}
let current,callbacks,busy=false,pending=0,status='',loop;
const revKey='studio-drive-revision',dirtyKey='studio-drive-dirty';
const tell=text=>{status=text;document.querySelectorAll('[data-sync-status]').forEach(el=>el.textContent=text)};
export function syncStatus(){return status}
export function startSync(fns){callbacks=fns;clearInterval(loop);loop=setInterval(()=>{if(!document.hidden)syncNow().catch(e=>tell(e.message))},20000);return syncNow()}
export function changed(){if(!callbacks)return;tell('Waiting to sync…');localStorage.setItem(dirtyKey,'yes');pending++;clearTimeout(changed.timer);changed.timer=setTimeout(()=>syncNow().catch(e=>tell(e.message)),700)}
let nextPass=0,autoTimer;
function scheduleFiling(remote){
 clearTimeout(autoTimer);
 if(Date.now()<nextPass||!remote?.state?.index?.length)return;
 const {index,records,tracker}=remote.state;
 const byId=new Map(index.map(i=>[i.id,i]));
 const pendingFiles=records.files.some(f=>{
  const item=byId.get(f.id);
  return !f._deleted&&item&&(!item.visible||item.route!==filingKey(f,tracker));
 });
 if(!pendingFiles)return;
 autoTimer=setTimeout(async()=>{
  if(document.hidden||busy||localStorage.getItem(dirtyKey))return;
  try{
   await syncNow(true);
  }catch(e){nextPass=Date.now()+120000;tell('Auto-arrange paused · '+e.message)}
 },1250);
}
export async function syncNow(organize=false,force=false){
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
    const hasHabits=tracker.profile?.name||tracker.groups?.length||tracker.sections?.length||tracker.habits.some(h=>Object.keys(h.checks).length||!['revise','walk','build','write','lab','review'].includes(h.id));
    if(hasWorkspace||hasHabits){
     const occupied=remote.state.tracker.profile?.name||remote.state.tracker.groups?.length||remote.state.tracker.sections?.length||Object.values(remote.state.records).some(list=>list.length)||remote.state.tracker.habits.some(h=>Object.keys(h.checks).length);
     if(occupied)throw Error('This device and Drive both contain work. Export a backup, then choose Load latest.');
     localStorage.setItem(revKey,remote.revision);changed();tell('Moving existing device records to Drive');return;
    }
   }
   if(last!==remote.revision||!current)await apply(remote);tell('Up to date with Google Drive');scheduleFiling(remote);return;
  }
  if(organize&&!(await call('folders-status')).connected){
   if(force)throw Error('Connect Drive folders in Setup & export first.');
   nextPass=Date.now()+120000;return;
  }
  if(organize&&dirty)throw Error('Sync your pending changes before organizing folders.');
  if(organize&&!dirty){
   // Only change the server's attachment index. Keep every remote record and metadata field.
   const index=remote.state.index.map(i=>({...i}));
   const records=new Map(remote.state.records.files.filter(f=>!f._deleted).map(f=>[f.id,f]));
   let count=0,skipped=0,more=false;
   for(const item of index){
    const file=records.get(item.id);if(!file)continue;
    const route=filingKey(file,remote.state.tracker);
    if(!force&&item.visible&&item.route===route)continue;
    if(!force&&count+skipped>=5){more=true;break}
    if(localStorage.getItem(dirtyKey))return;
    tell('Arranging '+file.name+'…');
    const result=await call('arrange','POST',{id:item.id,revision:last});
    if(!result.fileId)throw Error('Drive did not confirm the file location.');
    Object.assign(item,{fileId:result.fileId,visible:true,route,skipped:!!result.skipped});
    if(result.skipped)skipped++;else count++;
   }
   if(localStorage.getItem(dirtyKey))return;
   if(JSON.stringify(index)!==JSON.stringify(remote.state.index)){
    const state={...remote.state,index};
    const saved=await call('state','PUT',{state,revision:last});
    localStorage.setItem(revKey,saved.revision);current=state;
    if(more)scheduleFiling({state});
   }
   tell('Drive folders checked · '+count+' organized · '+skipped+' left in place');
   return;
  }
  const version=pending;

  const {records,attachments}=await callbacks.snapshot(),index=[];
  const tracker=await transact();
  const local=new Map(attachments.map(a=>[a.id,a.blob]));
  for(const file of records.files.filter(f=>!f._deleted)){
   const id=file.id;
   const known=remote.state.index.find(i=>i.id===id);
   const route=filingKey(file,tracker);
   if(known){index.push(known);continue}
   const blob=local.get(id);
   if(!blob)throw Error('The device copy of '+file.name+' is missing.');
   tell('Uploading '+file.name+' to Drive…');
   const task=await call('upload','POST',{id,name:file.name,type:file.type,path:folderPath(file,tracker)});

   let fileId=task.fileId;
   if(!fileId){
    const response=await fetch(task.url,{method:'PUT',headers:{'Content-Type':task.type},body:blob});
    if(!response.ok)throw Error('Upload failed. The file is saved locally. Retry Sync now.');
    fileId=(await response.json()).id;
   }
   if(!fileId)throw Error('Drive did not confirm the upload.');
   index.push({id,type:blob.type,fileId,visible:task.visible,route:task.visible?route:null});
  }
  if(version!==pending){changed();return}
  const state={version:1,records,index,tracker,paused:localStorage.getItem('yash-motion-paused')==='true'};
  const saved=await call('state','PUT',{state,revision:last});current=state;localStorage.setItem(revKey,saved.revision);
  if(pending===version){
   localStorage.removeItem(dirtyKey);tell('Saved to Google Drive');await callbacks.saved();
   scheduleFiling({state});
  }else changed();
 }catch(e){tell(e.message);throw e}finally{
  busy=false;
  if(organize&&localStorage.getItem(dirtyKey)==='yes')setTimeout(()=>syncNow().catch(e=>tell(e.message)),100);
 }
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
