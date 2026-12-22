// Run independently of the main UI module graph. Consume each result once.
// Never start a session or an owner request for a time-limited viewer URL.
import {call} from './studio-sync.js';

const read=action=>call(action).then(data=>({data}),error=>({error}));
let session,publicRead;
if(!new URLSearchParams(location.search).has('view')){
 session=read('session').then(result=>{
  const info=result.data;
  if(info&&!info.admin&&!info.status)publicRead=read('public');
  return result;
 });
}

async function unwrap(request){
 const result=await request;
 if(result.error)throw result.error;
 return result.data;
}
export function initialSession(){
 const request=session;
 session=null;
 return request?unwrap(request):call('session');
}
export function initialPublic(query){
 const request=publicRead;
 publicRead=null;
 return !query&&request?unwrap(request):call('public'+query);
}
