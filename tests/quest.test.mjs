import assert from 'node:assert/strict';
import {seed,shift,month,start,end,toggle,checked,record,results,streak,usable,validate} from '../dist/quest-model.js';
import {toolPage, toolsMenu} from '../dist/tool-routes.js';
for (const [page] of toolsMenu) {
  assert.equal(toolPage('tools/'+page),page);
  assert.equal(toolPage(page),page);
}
assert.equal(toolPage('tools'),'today');
assert.equal(toolPage('motion-lab'),'motion');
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
assert.equal(record(s).xp,70);
assert.equal(results(s.habits[4],'2024-02-01',d).due,1);
assert.equal(streak(record(s).days,'2024-03-01').now,2);
assert.equal(streak(record(s).days,d).now,0);
toggle(s,'lab',d,d);assert.equal(record(s).xp,20);
assert.throws(()=>toggle(s,'revise','2024-03-04',d));
assert.equal(usable(s.habits[0],'2024-02-27',d),'');
assert.deepEqual(validate(s),s);
assert.throws(()=>validate({...s,habits:[{...s.habits[0],checks:{bad:'2024-02-28'}}]}));
console.log('Tracker verified: calendar boundaries, schedules, undo, XP, streaks, backup checks.');
