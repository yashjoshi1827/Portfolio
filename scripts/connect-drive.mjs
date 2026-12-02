import http from 'node:http';
import {randomBytes} from 'node:crypto';
import fs from 'node:fs';
const {GOOGLE_CLIENT_ID:client_id,GOOGLE_CLIENT_SECRET:client_secret}=process.env;
if(!client_id||!client_secret)throw Error('Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET before starting.');
const target='.env.drive.local';if(fs.existsSync(target))throw Error('Move the existing local setup file before running setup again.');
const redirect_uri='http://localhost:4718/oauth',state=randomBytes(24).toString('hex');
const auth=new URLSearchParams({client_id,redirect_uri,response_type:'code',scope:'openid email https://www.googleapis.com/auth/drive.appdata',access_type:'offline',prompt:'consent',state,login_hint:'yashjoshi1827@gmail.com'});
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,redirect_uri);if(u.pathname!=='/oauth'||u.searchParams.get('state')!==state){res.writeHead(400);return res.end('Invalid callback.')}
 try{
 const get=async r=>{if(!r.ok)throw Error('Google request failed ('+r.status+').');return r.json()};
 const token=await get(await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id,client_secret,redirect_uri,code:u.searchParams.get('code'),grant_type:'authorization_code'})}));
 const headers={Authorization:'Bearer '+token.access_token},user=await get(await fetch('https://www.googleapis.com/oauth2/v2/userinfo',{headers}));
 if(!user.verified_email||user.email!=='yashjoshi1827@gmail.com'||!token.refresh_token)throw Error('Use the owner account and grant offline access.');
 const base='https://www.googleapis.com/drive/v3/files',params=new URLSearchParams({spaces:'appDataFolder',q:"name = 'portfolio-studio-state.json' and trashed = false",fields:'files(id)'});
 const list=await get(await fetch(base+'?'+params,{headers}));let id=list.files[0]?.id;
 if(!id){
 const {seed}=await import('../dist/quest-model.js');const snapshot={version:1,index:[],records:{logs:[],notes:[],files:[],goals:[],announcements:[]},tracker:seed(),paused:false};
 const b='studio-'+state;const body='--'+b+'\r\nContent-Type: application/json\r\n\r\n'+JSON.stringify({name:'portfolio-studio-state.json',parents:['appDataFolder']})+'\r\n--'+b+'\r\nContent-Type: application/json\r\n\r\n'+JSON.stringify(snapshot)+'\r\n--'+b+'--';
 id=(await get(await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',{method:'POST',headers:{...headers,'Content-Type':'multipart/related; boundary='+b},body}))).id;
 }
 fs.writeFileSync(target,'GOOGLE_CLIENT_ID='+client_id+'\nGOOGLE_CLIENT_SECRET='+client_secret+'\nGOOGLE_REFRESH_TOKEN='+token.refresh_token+'\nDRIVE_STATE_ID='+id+'\nSESSION_SECRET='+randomBytes(48).toString('hex')+'\n',{mode:0o600,flag:'wx'});
 res.end('Drive connected. Set the Vercel environment variables from the local setup file.');console.log('Created '+target+'. Keep it private.');
 }catch(e){res.writeHead(400);res.end(e.message)}finally{server.close()}
});server.listen(4718,'localhost',()=>console.log('Open this URL in your browser:\nhttps://accounts.google.com/o/oauth2/v2/auth?'+auth));
