import {cleanPlanner} from './planner-model.js';
import {cleanProfile} from './presentation.js';
export const periods=['daily','weekly'];
export const categories=['Projects','Notes','Study Material','Software','Others'];
const pad=n=>String(n).padStart(2,'0');
export const key=(d=new Date())=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
export const date=k=>new Date(k+'T12:00:00');
export const fmt=(k,options)=>date(k).toLocaleDateString('en-GB',options);
export function shift(k,n){const d=date(k);d.setDate(d.getDate()+n);return key(d)}
export function month(k,n=0){const d=date(k);d.setDate(1);d.setMonth(d.getMonth()+n);return key(d)}
export function start(freq,k){return freq==='monthly'?month(k):freq==='weekly'?shift(k,-((date(k).getDay()+6)%7)):k}
export function end(freq,k){return freq==='monthly'?shift(month(k,1),-1):freq==='weekly'?shift(start(freq,k),6):k}
export const active=(h,k)=>h.start<=k&&(!h.archived||k<h.archived);
export const checked=(h,k)=>h.checks[start(h.freq,k)];
export const rate=(n,total)=>total?Math.round(100*n/total):0;
export function seed(today=key()){
 const rows=[['revise','Revise one ECE concept'],['walk','Take a 20-minute walk'],['build','Spend 25 minutes building'],['write','Write a journal entry'],['lab','Document a lab result']];
 return {version:1,groups:[],tasks:[],habits:rows.map(([id,name])=>({id,name,category:'Others',freq:id==='lab'?'weekly':'daily',start:today,archived:'',checks:{}}))};
}
export function normalize(s,today=key()){
 s.groups??=[];
 s.tasks??=[];
 for(const h of s.habits){
  if(!categories.includes(h.category)||(!h.link&&['Projects','Notes','Software'].includes(h.category)))h.category='Others';
  if(h.freq==='monthly'&&!h.archived)h.archived=h.start>today?h.start:Object.values(h.checks).includes(today)?shift(today,1):today;
 }
 return s;
}
export function stopHabit(h,today=key()){
 h.archived=Object.values(h.checks).includes(today)?shift(today,1):today;
 h.stopped=today;
}
export function runLength(h,today=key()){
 let cursor=start(h.freq,h.stopped||today),count=0;
 const step=h.freq==='weekly'?-7:-1;
 if(!h.checks[cursor])cursor=shift(cursor,step);
 while(h.checks[cursor]){count++;cursor=shift(cursor,step)}
 return count;
}
export function award(s,category,link,today=key()){
 for(const h of s.habits){
  if(h.category!==category||h.stopped||!active(h,today)||!periods.includes(h.freq))continue;
  if(category!=='Study Material'&&(!link||link!==h.link))continue;
  h.checks[start(h.freq,today)]??=today;
 }
}
export function usable(h,p,today){const a=[start(h.freq,p),h.start].sort().at(-1),b=[end(h.freq,p),today,h.archived?shift(h.archived,-1):today].sort()[0];return a<=b?b:''}
export function toggle(s,id,k,today=key()){const h=s.habits.find(h=>h.id===id);if(!h||!active(h,k)||k>today)throw Error('This date is outside the habit’s schedule.');const p=start(h.freq,k);if(h.checks[p])delete h.checks[p];else h.checks[p]=k;}
export function results(h,first,last){let due=0,done=0;const until=h.archived&&h.archived<=last?shift(h.archived,-1):last;for(let d=first>h.start?first:h.start;d<=until;d=shift(end(h.freq,d),1)){due++;if(checked(h,d))done++}return {h,done,due,pct:rate(done,due)}}
export const validDate=k=>typeof k==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(k)&&key(date(k))===k;
// A task spans local calendar days through its completion. There is one record
// even after several days offline. Checking it today cannot rewrite yesterday.
export const tasksFor=(s,day)=>(s.tasks||[]).filter(t=>t.start<=day&&(!t.done||day<=t.done)&&(!t.removed||day<t.removed));
// Count 36 elapsed hours after local midnight, including across DST.
export function canRecord(day,now=new Date()){
 if(!validDate(day)||day>key(now))return false;
 const midnight=date(day);
 midnight.setHours(24,0,0,0);
 return now.getTime()<midnight.getTime()+36*3600000;
}
export function requireRecord(day,now=new Date()){
 if(!canRecord(day,now))throw Error('Records close 36 hours after the day ends. Future dates cannot be marked.');
 return day;
}
export function weeklyScore(s,day){
 const monday=start('weekly',day);
 let done=0,total=0;
 for(const h of s.habits){
  if(h.freq!=='weekly')continue;
  const row=results(h,monday,day);
  done+=row.done;total+=row.due;
 }
 return {total,done,pct:rate(done,total)};
}
export function dailyScore(s,day){
 const rows=s.habits.filter(h=>active(h,day)&&h.freq==='daily');
 const tasks=tasksFor(s,day);
 const total=rows.length+tasks.length;
 const done=rows.filter(h=>checked(h,day)).length+tasks.filter(t=>t.done===day).length;
 return {total,done,pct:rate(done,total)};
}
export function updateTask(s,op,{id,name}={},today=key()){
 s.tasks??=[];
 if(!validDate(today))throw Error('Choose a valid day.');
 if(['add','rename'].includes(op)){
  name=String(name??'').trim();
  if(!name||name.length>160)throw Error('Enter a task of up to 160 characters.');
 }
 if(op==='add'){
  if(s.tasks.length>=15000)throw Error('Task storage is full. Export your backup before removing old tasks.');
  s.tasks.push({id:crypto.randomUUID(),name,start:today,done:''});
  return;
 }
 const task=tasksFor(s,today).find(t=>t.id===id);
 if(!task||task.removed||task.done&&task.done!==today)throw Error('This task has changed. Refresh the list.');
 if(op==='toggle')task.done=task.done?'':today;
 else if(op==='rename')task.name=name;
 else if(op==='remove'){
  if(s.planner?.entries)s.planner.entries=s.planner.entries.filter(e=>e.id!==task.id);
  if(task.start===today)s.tasks=s.tasks.filter(t=>t.id!==id);
  else {task.removed=today;task.done=''}
 }else throw Error('Unknown task action.');
}
export function validate(s) {
 const bad=()=>{throw Error('Choose a valid habit tracker backup.')},ids=new Set();
 if(s?.version!==1||!Array.isArray(s.habits)||s.habits.length>1500)bad();
 if(s.groups&&!Array.isArray(s.groups))bad();
 if(s.tasks!==undefined&&(!Array.isArray(s.tasks)||s.tasks.length>15000))bad();
 const taskIds=new Set();
 const tasks=(s.tasks||[]).map(t=>{
  if(!t||typeof t.id!=='string'||!/^[\w-]{1,90}$/.test(t.id)||taskIds.has(t.id)||
     typeof t.name!=='string'||!t.name.trim()||t.name.length>160||!validDate(t.start)||
     (t.done!==''&&(!validDate(t.done)||t.done<t.start))||
     (t.removed!==undefined&&(!validDate(t.removed)||t.removed<=t.start||t.done)))bad();
  taskIds.add(t.id);
  return {id:t.id,name:t.name.trim(),start:t.start,done:t.done,...(t.removed?{removed:t.removed}:{})};
 });
 const groups=(s.groups||[]).map(g=>{
  if(!g||!['Projects','Notes','Software','Study Material'].includes(g.kind)||typeof g.id!=='string'||!/^[\w-]{1,90}$/.test(g.id)||typeof g.name!=='string'||!g.name.trim()||g.name.length>100)bad();
  return {id:g.id,kind:g.kind,name:g.name,parent:String(g.parent||''),domain:String(g.domain||''),
   ...(Number.isSafeInteger(g.rank)&&g.rank>=0?{rank:g.rank}:{}),...(g.removed===true?{removed:true}:{}),
   ...(typeof g.listed==='boolean'?{listed:g.listed}:{}),...(typeof g.summary==='string'?{summary:g.summary.slice(0,650)}:{})};
 });
 return normalize({groups,tasks,...(s.planner?{planner:cleanPlanner(s.planner,validDate,taskIds)}:{}),...(s.personal?{personal:true}:{}),...(s.managedSections?{managedSections:true}:{}),...(s.profile?{profile:cleanProfile(s.profile)}:{}),...(Array.isArray(s.sections)?{sections:[...new Set(s.sections.filter(v=>typeof v==="string"&&v.trim()&&v.length<=60))]}:{}),version:1,habits:s.habits.map(h=>{
  if(!h||typeof h.id!=='string'||!/^[\w-]{1,90}$/.test(h.id)||ids.has(h.id)||typeof h.name!=='string'||!h.name.trim()||h.name.length>80||!categories.concat(['Learning','Wellbeing','Personal']).includes(h.category)||!periods.concat('monthly').includes(h.freq)||!validDate(h.start)||!(h.archived===''||validDate(h.archived)&&h.archived>=h.start)||!h.checks||typeof h.checks!=='object'||Array.isArray(h.checks))bad();
  if(h.target!=null&&(!Number.isInteger(h.target)||h.target<1||h.target>31||h.freq!=='daily'))bad();
  ids.add(h.id);for(const [p,v] of Object.entries(h.checks))if(!validDate(v)||v<h.start||(h.archived&&v>=h.archived)||p!==start(h.freq,v))bad();
  return {...(typeof h.link==='string'?{link:h.link}:{}),...(h.streak?{streak:true}:{}),...(validDate(h.stopped)?{stopped:h.stopped}:{}),id:h.id,name:h.name.trim(),category:h.category,freq:h.freq,start:h.start,archived:h.archived,checks:{...h.checks},...(h.target?{target:h.target}:{})};
 })});
}
let opened,personalDiary;
export function usePersonalDiary(){
 personalDiary={version:1,personal:true,profile:{},groups:[],tasks:[],habits:[]};
}
export async function transact(change){
 if(personalDiary){
  if(change){
   const next=structuredClone(personalDiary);
   change(next);
   personalDiary=next;
   document.dispatchEvent(new Event('tracker-saved'));
  }
  return structuredClone(personalDiary);
 }
 if(!opened)opened=new Promise((resolve,reject)=>{const r=indexedDB.open('signal-quest-desk',1);r.onupgradeneeded=()=>r.result.createObjectStore('local');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)}).catch(e=>{opened=null;throw e});
 const db=await opened;
 return new Promise((resolve,reject)=>{const t=db.transaction('local','readwrite'),os=t.objectStore('local'),get=os.get('diary');let data,error;
 get.onsuccess=()=>{try{data=normalize(get.result||seed());if(change)change(data);if(change||!get.result)os.put(data,'diary')}catch(e){error=e;t.abort()}};
 t.oncomplete=()=>{if(change)document.dispatchEvent(new Event('tracker-saved'));resolve(data)};t.onabort=()=>reject(error||t.error||Error('Changes could not be saved.'));t.onerror=()=>reject(t.error);});
}
