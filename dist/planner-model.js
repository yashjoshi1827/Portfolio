// Private planner data travels with the existing tracker, including in backups.
export const kinds=['Work','Study','Personal','Family','Health','Money','Trips'];
export const moods=['Rough','Low','Okay','Good','Great'];
export const limits={mood:5,water:30000,sleep:1440,steps:250000,workout:1440};
export function plan(state){
 const p=state.planner??={};
 p.version=1;p.entries??=[];p.days??={};p.minutes??=25;
 return p;
}
const integer=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
function invalid(){throw Error('Check your planner dates, times and values.')}
function timing(row){
 const {category,at,to}=row;
 if(!kinds.includes(category)||!(at===null&&to===null||integer(at,1439)&&integer(to,1440)&&at<to))invalid();
 return {category,at,to};
}
export function cleanPlanner(input,validDate,taskIds){
 if(!input||typeof input!=='object'||Array.isArray(input))invalid();
 if(!Object.keys(input).length)return {};
 if(input.version!==1||!Array.isArray(input.entries)||input.entries.length>15000||
    !input.days||typeof input.days!=='object'||Array.isArray(input.days)||Object.keys(input.days).length>20000||
    !integer(input.minutes,180)||!input.minutes)invalid();
 const p=plan({}),ids=new Set();
 p.minutes=input.minutes;
 for(const row of input.entries){
  if(!row||typeof row.id!=='string'||!/^[a-zA-Z0-9_-]{1,90}$/.test(row.id)||ids.has(row.id)||!validDate(row.day))invalid();
  const {id,day}=row;ids.add(id);
  if(row.task===true){
   if(taskIds.has(id))p.entries.push({id,day,task:true,...timing(row)});
  }else{
   if(taskIds.has(id)||typeof row.name!=='string'||!row.name.trim()||row.name.length>160)invalid();
   p.entries.push({id,day,task:false,name:row.name.trim(),...timing(row)});
  }
 }
 for(const [date,row] of Object.entries(input.days)){
  if(!validDate(date)||!row||typeof row!=='object'||Array.isArray(row))invalid();
  const values={};
  for(const [k,max] of Object.entries({...limits,focus:1440,sessions:1440})){
   if(row[k]===undefined)continue;
   if(!integer(row[k],max)||k==='mood'&&!row[k])invalid();
   values[k]=row[k];
  }
  if(row.exercise!==undefined){
   if(typeof row.exercise!=='string'||row.exercise.length>80)invalid();
   values.exercise=row.exercise;
  }
  p.days[date]=values;
 }
 if(input.timer){
  const {until,left}=input.timer;
  if(!integer(until,8640000000000000)||!integer(left,p.minutes*60000)||!left)invalid();
  p.timer={until,left};
 }
 return p;
}
export function logDay(state,day,fields){
 const p=plan(state),row=p.days[day]??={};
 for(const [field,value] of Object.entries(fields)){
  if(!Object.hasOwn(limits,field)&&field!=='exercise')invalid();
  if(value===''||value===null){delete row[field];continue}
  if(field==='exercise'){
   if(typeof value!=='string'||value.length>80)invalid();
   row.exercise=value.trim();
  }else{
   if(!integer(value,limits[field])||field==='mood'&&!value)invalid();
   row[field]=value;
  }
 }
 if(!Object.keys(row).length)delete p.days[day];
}
export function remaining(p,now=Date.now()){
 return p.timer?(p.timer.until?Math.max(0,p.timer.until-now):p.timer.left):p.minutes*60000;
}
export function focusAction(state,op,minutes,dayKey,now=Date.now()){
 const p=plan(state);
 if(p.timer?.until&&now>=p.timer.until){
  const day=dayKey(new Date(p.timer.until)),row=p.days[day]??={};
  row.focus=Math.min(1440,(row.focus||0)+p.minutes);
  row.sessions=Math.min(1440,(row.sessions||0)+1);
  delete p.timer;
  return true;
 }
 if(op==='finish')return false;
 if(op==='reset'){delete p.timer;return false}
 if(op==='pause'&&p.timer?.until){p.timer={until:0,left:remaining(p,now)};return false}
 if(op==='start'&&!p.timer?.until){
  if(!p.timer){
   if(!integer(minutes,180)||!minutes)throw Error('Choose 1 to 180 whole minutes.');
   p.minutes=minutes;
  }
  const left=remaining(p,now);
  p.timer={until:now+left,left};
 }
 return false;
}
export function saveEntry(state,record,today,validDate,updateTask){
 const p=plan(state);
 const {day,task}=record;
 if(!validDate(day)||day<'1000-01-01'||day>'9998-12-31')invalid();
 const name=String(record.name??'').trim(),when=timing(record);
 if(!name||name.length>160)throw Error('Enter a title of up to 160 characters.');
 let id=record.id;
 const previous=p.entries.find(e=>e.id===id);
 if(!previous&&p.entries.length>=15000)throw Error('Calendar is full.');
 if(task){
  if(day<today)throw Error('Schedule unfinished tasks for today or later.');
  if(!id){updateTask(state,'add',{name},day);id=state.tasks.at(-1).id}
  const t=state.tasks.find(t=>t.id===id);
  if(!t||t.done||t.removed||previous&&!previous.task)throw Error('That task is no longer open.');
  if(t.start<today&&day>today){
   // Preserve prior daily totals while postponing a carried task.
   t.removed=today;
   updateTask(state,'add',{name},day);
   p.entries=p.entries.filter(e=>e.id!==id);
   id=state.tasks.at(-1).id;
  }else{
   t.name=name;
   if(t.start>=today)t.start=day;
  }
 }else{
  if(id&&(!previous||previous.task))throw Error('This event has changed.');
  id??=crypto.randomUUID();
 }
 const clean={id,day,task:!!task,...when,...(task?{}:{name})};
 p.entries=p.entries.filter(e=>e.id!==id);
 p.entries.push(clean);
 return id;
}
export function removeEntry(state,row,today,updateTask){
 const p=plan(state);
 if(row.task){
  const task=state.tasks.find(t=>t.id===row.id);
  if(!task||task.done||task.removed)throw Error('Only open tasks can be removed.');
  updateTask(state,'remove',task,task.start>today?task.start:today);
 }
 p.entries=p.entries.filter(e=>e.id!==row.id);
}
export function schedule(state,today){
 const tasks=new Map(state.tasks.map(t=>[t.id,t]));
 const entries=[],scheduled=new Set();
 for(const e of state.planner?.entries||[]){
  if(!e.task){entries.push(e);continue}
  const t=tasks.get(e.id);
  if(!t||t.removed)continue;
  scheduled.add(t.id);
  entries.push({...e,name:t.name,done:t.done,day:t.done||[t.start,today,e.day].sort().at(-1)});
 }
 const inbox=[];
 for(const t of tasks.values()){
  if(t.removed||scheduled.has(t.id))continue;
  const item={id:t.id,name:t.name,day:t.done||[today,t.start].sort().at(-1),task:true,category:'Personal',at:null,to:null,done:t.done};
  if(t.done||t.start>today)entries.push(item);
  else inbox.push(item);
 }
 entries.sort((a,b)=>a.day.localeCompare(b.day)||(a.at??-1)-(b.at??-1)||a.name.localeCompare(b.name));
 return {entries,inbox};
}
export function coverage(rows){
 let end=0,total=0;
 for(const {at,to} of [...rows].filter(e=>e.at!==null).sort((a,b)=>a.at-b.at)){
  total+=Math.max(0,to-Math.max(end,at));
  end=Math.max(end,to);
 }
 return total;
}
