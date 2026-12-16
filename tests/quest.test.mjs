import assert from 'node:assert/strict';
import {seed,shift,month,start,end,toggle,checked,award,results,runLength,stopHabit,usable,validate} from '../dist/quest-model.js';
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
