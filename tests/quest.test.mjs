import assert from 'node:assert/strict';
import {dailyScore,tasksFor,updateTask,seed,shift,month,start,end,toggle,checked,award,results,runLength,stopHabit,usable,validate} from '../dist/quest-model.js';
import {toolPage, toolsMenu} from '../dist/tool-routes.js';
for (const [page] of toolsMenu) {
  assert.equal(toolPage('tools/'+page),page);
  if(['today','grid','insights'].includes(page))assert.equal(toolPage(page),page);
}
assert.equal(toolPage('tools'),'today');
assert.equal(toolPage('motion-lab'),null);
for (const path of ['home','workspace/settings','project/rc-car','tools/missing']) {
  assert.equal(toolPage(path),null);
}
const s=seed('2024-02-28'), d='2024-03-03';
assert.equal(shift('2024-02-28',1),'2024-02-29');
assert.equal(month('2024-12-31',1),'2025-01-01');
assert.equal(start('weekly',d),'2024-02-26');
assert.equal(end('weekly',d),d);
toggle(s,'revise','2024-02-28',d);toggle(s,'lab','2024-02-29',d);
assert.equal(checked(s.habits[4],d),'2024-02-29');
assert.equal(results(s.habits[4],'2024-02-01',d).due,1);
assert.equal(runLength(s.habits[4],d),1);
toggle(s,'lab',d,d);
assert.throws(()=>toggle(s,'revise','2024-03-04',d));
assert.equal(usable(s.habits[0],'2024-02-27',d),'');
assert.deepEqual(validate(s),s);
assert.throws(()=>validate({...s,habits:[{...s.habits[0],checks:{bad:'2024-02-28'}}]}));

const project=s.habits[2];
Object.assign(project,{link:'bot',category:'Projects',streak:true});
award(s,'Projects','other',d);
assert.equal(checked(project,d),undefined);
award(s,'Projects','bot',d);
award(s,'Projects','bot',d);
assert.equal(Object.keys(project.checks).length,1);
stopHabit(project,d);
award(s,'Projects','bot',shift(d,1));
assert.equal(checked(project,d),d);
assert.equal(checked(project,shift(d,1)),undefined);
assert.equal(results(project,d,shift(d,20)).due,1);
assert.deepEqual(validate(s),s);
console.log('Tracker checked: linked uploads, independent histories, streaks, undo and discontinuation.');

const day='2026-12-31',next='2027-01-01',later='2027-01-04';
const tracker=validate({version:1,habits:[seed(day).habits[0]]});
assert.deepEqual(tracker.tasks,[]);
assert.deepEqual(dailyScore(tracker,day),{done:0,total:1,pct:0});
toggle(tracker,'revise',day,day);
updateTask(tracker,'add',{name:' Read chapter 1 '},day);
const first=tracker.tasks[0];
assert.equal(dailyScore(tracker,day).pct,50);
assert.equal(tasksFor(tracker,next)[0].name,'Read chapter 1');
updateTask(tracker,'rename',{id:first.id,name:'Read chapter 2'},next);
updateTask(tracker,'toggle',first,next);
assert.equal(dailyScore(tracker,next).pct,50);
assert.equal(dailyScore(tracker,day).pct,50);
assert.equal(tasksFor(tracker,later).length,0);
updateTask(tracker,'toggle',first,next);
assert.equal(tasksFor(tracker,later).length,1);
updateTask(tracker,'add',{name:'Write report'},later);
updateTask(tracker,'toggle',first,later);
assert.equal(dailyScore(tracker,later).pct,33);
updateTask(tracker,'remove',first,later);
assert.equal(tasksFor(tracker,day).length,1);
assert.equal(tasksFor(tracker,later).length,1);
assert.deepEqual(validate(tracker),tracker);
assert.throws(()=>validate({...tracker,tasks:[first,first]}));
assert.throws(()=>validate({...tracker,tasks:[{...first,done:'2026-12-01'}]}));
assert.throws(()=>updateTask(tracker,'add',{name:'   '},day));
console.log('Daily task rollover, progress, historical totals, validation and backup round-trip passed.');

{
 const {canRecord,requireRecord,weeklyScore}=await import('../dist/quest-model.js');
 const d='2026-12-21',a=seed(d);
 const at=t=>new Date('2026-12-23T'+t);
 assert(canRecord(d,at('11:59:59')));
 assert(!canRecord(d,at('12:00:00')));
 assert.throws(()=>requireRecord(d,at('12:00:00')));
 assert(canRecord(shift(d,1),at('23:59:59')));
 assert(!canRecord(shift(d,3),at('12:00:00')));
 toggle(a,'lab',d,d);
 assert.equal(weeklyScore(a,shift(d,1)).pct,100);
 assert.equal(dailyScore(a,d).total,4);
 assert.equal(dailyScore(a,d).done,0);
 assert.equal(weeklyScore(a,shift(d,7)).done,0);
 updateTask(a,'add',{name:'Backfill'},d);
 updateTask(a,'toggle',a.tasks[0],requireRecord(d,at('09:00:00')));
 assert.equal(tasksFor(a,shift(d,1)).length,0);
 assert.equal(dailyScore(a,d).pct,20);
 assert.equal(weeklyScore(a,d).pct,100);
 console.log('Daily and weekly targets, backfill deadline and task rollover passed.');
}
