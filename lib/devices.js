import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
const api='https://www.googleapis.com/';
const files=api+'drive/v3/files';
const hash=s=>createHash('sha256').update(s).digest('hex');
const workspace=()=>hash(process.env.DRIVE_STATE_ID);
const fail=(status,message)=>Object.assign(Error(message),{status});
const denied=()=>fail(401,'Pair again from the owner website.');
const secret=()=>randomBytes(32).toString('hex');
function issue(kind,id,value){
 const payload=id+'.'+value;
 const mac=createHmac('sha256',process.env.SESSION_SECRET).update([workspace(),kind,payload].join(':')).digest('hex');
 return payload+'.'+mac;
}
export function verifyKey(kind,key){
 if(!process.env.SESSION_SECRET||!process.env.DRIVE_STATE_ID||!/^[-\w]{1,180}\.[a-f0-9]{64}\.[a-f0-9]{64}$/.test(key))throw denied();
 const [id,value]=key.split('.');
 if(!timingSafeEqual(Buffer.from(key),Buffer.from(issue(kind,id,value))))throw denied();
 return {id,value};
}
// Credentials never enter the workspace snapshot, user backups or public feed.
export async function devices(access,action,input,sign){
 const auth={Authorization:'Bearer '+access};
 async function request(url,method='GET',body,headers={}){
  const r=await fetch(url,{method,headers:{...auth,...headers},body});
  if([404,412].includes(r.status))throw denied();
  if(!r.ok)throw fail(502,'Drive could not access the device list. Check Drive and retry.');
  return r.status===204?{}:r.json();
 }
 if(action==='pair'){
  const value=secret(),boundary=secret();
  const meta={name:'Android '+new Date().toISOString(),parents:['appDataFolder'],appProperties:{studioDevice:workspace()}};
  const record={phase:'pending',hash:hash(value),expires:Date.now()+600000};
  const body=[meta,record].map(obj=>'--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(obj)+'\r\n').join('')+'--'+boundary+'--\r\n';
  const {id}=await request(api+'upload/drive/v3/files?uploadType=multipart&fields=id','POST',body,{'Content-Type':'multipart/related; boundary='+boundary});
  return {token:issue('pair',id,value)};
 }
 if(action==='devices'||action==='revoke'){
  const rows=[];let pageToken;
  do{
   const params=new URLSearchParams({spaces:'appDataFolder',q:"trashed = false and appProperties has { key='studioDevice' and value='"+workspace()+"' }",fields:'nextPageToken,files(id,createdTime)',pageSize:100,...(pageToken?{pageToken}:{})});
   const result=await request(files+'?'+params);
   rows.push(...result.files);pageToken=result.nextPageToken;
  }while(pageToken);
  if(action==='devices')return {devices:rows};
  if(!rows.some(x=>x.id===input.id))throw fail(404,'Pairing not found.');
  await request(files+'/'+encodeURIComponent(input.id),'DELETE');
  return {ok:true};
 }
 const exchange=action==='device-exchange',id=encodeURIComponent(input.id);
 const etag=exchange?(await request(api+'drive/v2/files/'+id+'?fields=etag')).etag:null;
 const row=await request(files+'/'+id+'?alt=media');
 if(row.hash!==hash(input.value)||row.phase!==(exchange?'pending':'active'))throw denied();
 const output={};
 if(exchange){
  if(!etag||!(row.expires>Date.now()))throw denied();
  const value=secret();
  await request(api+'upload/drive/v2/files/'+id+'?uploadType=media&fields=etag','PUT',JSON.stringify({phase:'active',hash:hash(value)}),{'If-Match':etag,'Content-Type':'application/json'});
  output.deviceKey=issue('device',input.id,value);
 }
 return {...output,token:sign('phone',900000),expiresIn:900};
}
