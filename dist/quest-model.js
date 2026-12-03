export const periods=['daily','weekly','monthly'], categories=['Learning','Projects','Wellbeing','Personal'], points={daily:20,weekly:50,monthly:100};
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
 const rows=[['revise','Revise one ECE concept','Learning','daily'],['walk','Take a 20-minute walk','Wellbeing','daily'],['build','Spend 25 minutes building','Projects','daily'],['write','Write a journal entry','Personal','daily'],['lab','Document a lab result','Projects','weekly'],['review','Review this month’s projects','Projects','monthly']];
 return {version:1,habits:rows.map(([id,name,category,freq])=>({id,name,category,freq,start:today,archived:'',checks:{}}))};
}
export function usable(h,p,today){const a=[start(h.freq,p),h.start].sort().at(-1),b=[end(h.freq,p),today,h.archived?shift(h.archived,-1):today].sort()[0];return a<=b?b:''}
export function toggle(s,id,k,today=key()){const h=s.habits.find(h=>h.id===id);if(!h||!active(h,k)||k>today)throw Error('This date is outside the habit’s schedule.');const p=start(h.freq,k);if(h.checks[p])delete h.checks[p];else h.checks[p]=k;}
export function record(s){const days={},xp=s.habits.reduce((sum,h)=>{for(const d of Object.values(h.checks)){days[d]=(days[d]||0)+1;sum+=points[h.freq]}return sum},0);return {xp,days}}
export function streak(days,today){let best=0,count=0,prev='';for(const d of Object.keys(days).filter(d=>d<=today).sort()){count=prev&&shift(prev,1)===d?count+1:1;best=Math.max(best,count);prev=d}return {best,now:prev>=shift(today,-1)?count:0}}
export function results(h,first,last){let due=0,done=0;const until=h.archived&&h.archived<=last?shift(h.archived,-1):last;for(let d=first>h.start?first:h.start;d<=until;d=shift(end(h.freq,d),1)){due++;if(checked(h,d))done++}return {h,done,due,pct:rate(done,due)}}
export const validDate=k=>typeof k==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(k)&&key(date(k))===k;
export function validate(s) {
 const bad=()=>{throw Error('Choose a valid Signal Quest JSON backup.')},ids=new Set();
 if(s?.version!==1||!Array.isArray(s.habits)||s.habits.length>1500)bad();
 return {...(Array.isArray(s.sections)?{sections:[...new Set(s.sections.filter(v=>typeof v==="string"&&v.trim()&&v.length<=60))]}:{}),version:1,habits:s.habits.map(h=>{
  if(!h||typeof h.id!=='string'||!/^[\w-]{1,90}$/.test(h.id)||ids.has(h.id)||typeof h.name!=='string'||!h.name.trim()||h.name.length>80||!categories.includes(h.category)||!periods.includes(h.freq)||!validDate(h.start)||!(h.archived===''||validDate(h.archived)&&h.archived>=h.start)||!h.checks||typeof h.checks!=='object'||Array.isArray(h.checks))bad();
  if(h.target!=null&&(!Number.isInteger(h.target)||h.target<1||h.target>31||h.freq!=='daily'))bad();
  ids.add(h.id);for(const [p,v] of Object.entries(h.checks))if(!validDate(v)||v<h.start||v>key()||(h.archived&&v>=h.archived)||p!==start(h.freq,v))bad();
  return {id:h.id,name:h.name.trim(),category:h.category,freq:h.freq,start:h.start,archived:h.archived,checks:{...h.checks},...(h.target?{target:h.target}:{})};
 })};
}
let opened;
export async function transact(change){
 if(!opened)opened=new Promise((resolve,reject)=>{const r=indexedDB.open('signal-quest-desk',1);r.onupgradeneeded=()=>r.result.createObjectStore('local');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)}).catch(e=>{opened=null;throw e});
 const db=await opened;
 return new Promise((resolve,reject)=>{const t=db.transaction('local','readwrite'),os=t.objectStore('local'),get=os.get('diary');let data,error;
 get.onsuccess=()=>{try{data=get.result||seed();if(change)change(data);if(change||!get.result)os.put(data,'diary')}catch(e){error=e;t.abort()}};
 t.oncomplete=()=>{if(change)document.dispatchEvent(new Event('tracker-saved'));resolve(data)};t.onabort=()=>reject(error||t.error||Error('Changes could not be saved.'));t.onerror=()=>reject(t.error);});
}
