import {changed,flushWorkspace} from './studio-sync.js';
import {transact,validate} from './quest-model.js';
const scope='https://www.googleapis.com/auth/drive.appdata';
const api='https://www.googleapis.com/drive/v3/files';
let token='',expires=0,loading,busy=false,autoSave=false,timer,lastStatus='',savedId='';
export function mountDrive(){
 const field=document.querySelector('#drive-client');if(!field)return;
 field.value=localStorage.getItem('portfolio-drive-client')||'';
 document.querySelector('#drive-status').textContent=lastStatus;
 if(navigator.onLine)library().catch(()=>{});
}
export function scheduleDrive(options){
 if(!autoSave)return;
 clearTimeout(timer);timer=setTimeout(()=>{
  if(busy){scheduleDrive(options);return}
  if(!navigator.onLine||Date.now()>expires){lastStatus='Device changes are waiting. Reconnect to Google Drive and save.';return}
  driveAction('drive-save',options);
 },2500);
}
function library(){
 if(window.google?.accounts?.oauth2)return Promise.resolve();
 if(!loading)loading=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';
  script.onload=resolve;script.onerror=()=>{loading=null;script.remove();reject(Error('Google sign-in could not load. Check your connection.'))};document.head.append(script);
 });
 return loading;
}
export function drivePanel(){
 return '<section class="panel"><h2>Phone & Google Drive</h2><p>Save a private copy of your habits, workspace records and attachments. On your other device, connect the same Google account and load the latest save. Loading replaces the data on this device. After your first save, new edits save automatically while this app is open, online and connected.</p><label>Google Web client ID <input id="drive-client" placeholder="…apps.googleusercontent.com" autocomplete="off"></label><div class="actions"><button class="button" data-action="drive-connect">Connect Google Drive</button><button class="button" data-action="drive-save">Save to Drive</button><button class="button" data-action="drive-load">Load latest save</button></div><h3>Transfer a backup file</h3><p>Export your workspace, upload the file to your Drive, then download and import it on your phone. The file includes private notes and attachments.</p><div class="actions"><button class="button" data-action="drive-export">Export backup</button><button class="button" data-action="drive-import">Import backup</button></div><p role="status" id="drive-status"></p><details><summary>First-time setup</summary><p>Enable Google Drive API in Google Cloud, create an OAuth Web application, add this site’s origin to Authorized JavaScript origins and add your email as a test user if the app is in testing. Paste the public client ID here on both devices.</p></details><button class="button" data-install>Install on this device</button><p>iPhone: open in Safari, then Share → Add to Home Screen. Android: use Chrome’s Install app menu.</p></section>';
}
async function request(url,options={}){
 if(!token||Date.now()>expires)throw Error('Connect Google Drive to continue.');
 const r=await fetch(url,{...options,headers:{Authorization:'Bearer '+token,...options.headers}});
 if(!r.ok){if(r.status===401)token='';throw Error('Google Drive returned '+r.status+'. Check your connection, account access and storage. Your local data is still on this device.')}return r;
}
async function latest(name){
 const params=new URLSearchParams({spaces:'appDataFolder',q:"trashed = false and name = '"+name+"'",orderBy:'createdTime desc',pageSize:'1',fields:'files(id,createdTime)'});
 return (await (await request(api+'?'+params)).json()).files[0];
}
async function upload(name,blob){
 const boundary='portfolio-'+crypto.randomUUID();
 const body=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',JSON.stringify({name,parents:['appDataFolder']}),'\r\n--'+boundary+'\r\nContent-Type: application/octet-stream\r\n\r\n',blob,'\r\n--'+boundary+'--'],{type:'multipart/related; boundary='+boundary});
 return (await (await request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',body})).json()).id;
}
export async function driveAction(action,{snapshot,restore}){
 const status={set textContent(value){lastStatus=value;const el=document.querySelector('#drive-status');if(el)el.textContent=value;}};if(busy)return;busy=true;
 try{
  if(action==='drive-export'){
   const {records,attachments}=await snapshot(),files=[];
   for(const {id,blob} of attachments){
    const bytes=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob)});
    files.push({id,type:blob.type,bytes});
   }
   const data={format:'portfolio-backup-v1',records,files,tracker:await transact(),paused:localStorage.getItem('yash-motion-paused')==='true'};
   const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));link.download='personal-workspace-backup-'+new Date().toISOString().slice(0,10)+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
   status.textContent='Backup exported. You can upload this file to your Google Drive.';return;
  }
  if(action==='drive-import'){
   const picker=document.createElement('input');picker.type='file';picker.accept='.json,application/json';
   const file=await new Promise(resolve=>{picker.onchange=()=>resolve(picker.files[0]);picker.oncancel=()=>resolve(null);picker.click()});if(!file)return;
   const data=JSON.parse(await file.text());
   if(data.format!=='portfolio-backup-v1'||!Array.isArray(data.files))throw Error('Choose a complete personal workspace backup.');
   const tracker=validate(data.tracker);
   if(!confirm('Replace this device’s personal workspace and habits with this backup?'))return;
   const attachments=data.files.map(({id,type,bytes})=>({id,blob:new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],{type})}));
   await restore(data.records,attachments,tracker);changed();await flushWorkspace();localStorage.setItem('yash-motion-paused',String(data.paused===true));location.reload();return;
  }
  if(action==='drive-connect'){
   const field=document.querySelector('#drive-client'),id=field.value.trim()||localStorage.getItem('portfolio-drive-client');
   if(!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id||''))throw Error('Enter your public OAuth Web client ID. Open First-time setup below for the steps.');
   localStorage.setItem('portfolio-drive-client',id);await library();
   const response=await new Promise((resolve,reject)=>window.google.accounts.oauth2.initTokenClient({client_id:id,scope,callback:r=>r.error?reject(Error(r.error)):resolve(r),error_callback:e=>reject(Error(e.type||'Sign-in closed'))}).requestAccessToken({prompt:'select_account'}));
   autoSave=false;savedId='';token=response.access_token;expires=Date.now()+Number(response.expires_in)*1000-30000;status.textContent='Drive connected. Choose Save or Load.';return;
  }
  if(action==='drive-save'){
   const previous=await latest('portfolio-save-v1.json');
   if(previous&&previous.id!==savedId){
    if(autoSave){autoSave=false;status.textContent='Another device saved changes. Load its save, or choose Save to keep this device’s version.';return}
    if(!confirm('Google Drive already has a save. Make the data on this device the latest version? Choose Cancel to load the existing save first.'))return;
   }
   status.textContent='Saving workspace and attachments…';
   const {records,attachments}=await snapshot();
   const index=[];
   for(const {id,blob} of attachments){
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));
    const name='attachment-'+Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
    const file=await latest(name);index.push({id,type:blob.type,fileId:file?.id||await upload(name,blob)});
   }
   const data={version:1,records,index,tracker:await transact(),paused:localStorage.getItem('yash-motion-paused')==='true'};
   savedId=await upload('portfolio-save-v1.json',new Blob([JSON.stringify(data)],{type:'application/json'}));autoSave=true;status.textContent='Saved to Google Drive at '+new Date().toLocaleTimeString();return;
  }
  const file=await latest('portfolio-save-v1.json');if(!file)throw Error('No saves found in this Google account.');
  if(!confirm('Replace this device’s habits and personal workspace with the Drive save from '+new Date(file.createdTime).toLocaleString()+'?'))return;
  status.textContent='Downloading your save…';const data=await (await request(api+'/'+file.id+'?alt=media')).json();
  if(data.version!==1||!Array.isArray(data.index))throw Error('Unsupported save.');
  const tracker=validate(data.tracker),attachments=[];
  for(const item of data.index){const blob=await (await request(api+'/'+encodeURIComponent(item.fileId)+'?alt=media')).blob();attachments.push({id:item.id,blob:blob.slice(0,blob.size,item.type)})}
  await restore(data.records,attachments,tracker);changed();await flushWorkspace();localStorage.setItem('yash-motion-paused',String(data.paused===true));location.reload();
 }catch(e){status.textContent=e.message}finally{busy=false}
}
