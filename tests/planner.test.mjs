import assert from 'node:assert/strict';
import {validate,validDate,dailyScore,updateTask,tasksFor,key} from '../dist/quest-model.js';
import {logDay,saveEntry,schedule,removeEntry,coverage,remaining,focusAction} from '../dist/planner-model.js';
const today='2026-12-31',tomorrow='2027-01-01',prior='2026-12-30';
const s=validate({version:1,habits:[]});
assert.equal(s.planner,undefined);
const event={name:'Lab',at:480,to:555,category:'Study',day:today,task:false};
const put=data=>saveEntry(s,data,today,validDate,updateTask);
const id=put(event);
assert.equal(dailyScore(s,today).total,0);
put({...event,id,to:580});
assert.equal(s.planner.entries.length,1);
assert.equal(coverage([{at:480,to:580},{at:500,to:560},{at:570,to:610},{at:900,to:930}]),160);
assert.throws(()=>put({...event,day:'2026-02-29'}));
assert.throws(()=>put({...event,at:400,to:399}));
assert.throws(()=>put({...event,at:null}));
assert.throws(()=>put({...event,category:'not valid'}));
updateTask(s,'add',{name:'Read'},prior);
const old=schedule(s,today).inbox[0];
put({...old,at:530,to:545});
assert.equal(schedule(s,today).inbox.length,0);
assert.equal(dailyScore(s,today).total,1);
assert.equal(tasksFor(s,today).length,1);
assert.equal(s.tasks.length,1);
put({...old,day:tomorrow});
assert.equal(dailyScore(s,today).total,0);
assert.equal(dailyScore(s,prior).total,1);
assert.equal(schedule(s,today).entries.filter(e=>e.task).length,1);
const task=tasksFor(s,tomorrow)[0];
updateTask(s,'toggle',task,tomorrow);
assert.equal(dailyScore(s,tomorrow).pct,100);
assert.equal(schedule(s,tomorrow).entries.find(e=>e.task).done,tomorrow);
assert.throws(()=>put({...old,id:task.id,day:tomorrow}));
assert.throws(()=>put({...old,day:prior}));
const future=put({...event,task:true,day:tomorrow,name:'Write'});
removeEntry(s,{id:future,task:true},today,updateTask);
assert.equal(dailyScore(s,tomorrow).total,1);
assert.equal(schedule(s,today).entries.length,2);
removeEntry(s,{id,task:false},today,updateTask);
logDay(s,today,{mood:5,steps:2500,water:900,workout:25,sleep:460,exercise:'Walk'});
logDay(s,today,{steps:0,water:null});
assert.equal(s.planner.days[today].steps,0);
assert.equal(s.planner.days[today].mood,5);
assert.ok(!('water'in s.planner.days[today]));
assert.throws(()=>logDay(s,today,{mood:6}));
assert.throws(()=>logDay(s,today,{sleep:1441}));
const t=new Date('2026-12-31T23:56:00').getTime();
const focus=(op,min,at=t)=>focusAction(s,op,min,key,at);
assert.throws(()=>focus('start',0));
assert.throws(()=>focus('start',181));
focus('start',10);
focus('pause',0,t+90000);
assert.equal(remaining(s.planner,t+180000),510000);
assert.deepEqual(validate(JSON.parse(JSON.stringify(s))),s);
focus('start',10,t+180000);
assert.equal(focus('finish',0,t+690000),true);
assert.equal(s.planner.days[tomorrow].focus,10);
assert.equal(focus('finish',0,t+690001),false);
assert.equal(s.planner.days[tomorrow].sessions,1);
focus('start',1);focus('reset',0);
assert.equal(s.planner.timer,undefined);
assert.equal(dailyScore(s,tomorrow).total,1);
assert.deepEqual(validate(s),s);
for(const invalid of [{days:{'2026-02-29':{}}},{minutes:181},{timer:{until:0,left:-1}},{entries:[{...event,id:'<tag>'}]}]){
 assert.throws(()=>validate({...s,planner:{...s.planner,...invalid}}));
}
console.log('Private planner passed date, overlap, history, task identity, timer, wellness and backup tests.');

// Force the exact order seen when the user taps a task during a slow Drive refresh.
{
 const {usePersonalDiary,transact}=await import('../dist/quest-model.js');
 const {selectAccount,startSync,syncNow,changed,waiting}=await import('../dist/studio-sync.js');
 const saved={fetch:globalThis.fetch,setInterval:globalThis.setInterval,document:globalThis.document};
 const records={logs:[],notes:[],announcements:[],files:[],goals:[]};
 let state={tracker:{version:1,habits:[],tasks:[]},index:[],records,version:1},rev=0;
 const entered=Promise.withResolvers(),release=Promise.withResolvers(),flushed=Promise.withResolvers();
 try{
  globalThis.setInterval=()=>0;
  globalThis.document={querySelectorAll:()=>[],dispatchEvent:()=>{}};
  globalThis.fetch=async(url,{method,body})=>{
   assert.equal(url,'/api/portfolio?action=state');
   if(method==='PUT'){
    const req=JSON.parse(body);
    assert.equal(req.revision,'"'+rev+'"');
    rev++;state=req.state;
   }
   return Response.json({state,revision:'"'+rev+'"'});
  };
  selectAccount('fixture');usePersonalDiary();
  await startSync({snapshot:async()=>({records,attachments:[]}),restore:async()=>{},saved:async()=>{
   if(rev===1){entered.resolve();await release.promise}
   if(rev===2)flushed.resolve();
  }});
  await transact(t=>updateTask(t,'add',{name:'Test'},today));
  changed();const firstSave=syncNow();await entered.promise;
  await transact(t=>updateTask(t,'toggle',t.tasks[0],today));
  changed();
  await new Promise(resolve=>setTimeout(resolve,780));
  assert.ok(waiting());
  release.resolve();await firstSave;
  await Promise.race([flushed.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('Did not drain the delayed save')),400).unref())]);
  assert.equal(rev,2);
  assert.equal(state.tracker.tasks[0].done,today);
  assert.equal(waiting(),false);
  console.log('A task checked during a pending Drive refresh was saved immediately afterward.');
 }finally{Object.assign(globalThis,saved)}
}
