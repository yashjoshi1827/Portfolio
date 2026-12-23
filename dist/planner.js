import {canRecord,requireRecord,weeklyScore,key,date,fmt,month,shift,start,validDate,dailyScore,tasksFor,updateTask,transact,results,rate} from './quest-model.js';
import {kinds,moods,schedule,coverage,plan,remaining,focusAction,saveEntry,removeEntry,logDay} from './planner-model.js';
import {icon} from './design.js';
const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const list=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const short=d=>fmt(d,{day:'numeric',month:'short'});
const stamp=d=>fmt(d,{weekday:'long',day:'numeric',month:'long'});
const pad=n=>String(n).padStart(2,'0');
const clock=n=>n===null?'':pad(Math.floor(n/60))+':'+pad(n%60);
const minutes=x=>x?Number(x.slice(0,2))*60+Number(x.slice(3)):null;
const duration=n=>n>=60?Math.floor(n/60)+'h'+(n%60?' '+n%60+'m':''):n+'m';
const colour=e=>'tint-'+kinds.indexOf(e.category);
const options=(items,selected)=>items.map(value=>`<option ${selected===value?'selected':''}>${value}</option>`).join('');
const pair=(label,value)=>`<div><small>${label}</small><strong>${value}</strong></div>`;
let cursor='',mode='month',reviewOffset=0,clockTick,lastDay;
const art=(phase)=>{
 const star=phase==='night'?list(43,i=>`<circle cx="${80+(i*137)%500}" cy="${8+i*i*29%90}" r="${i%4===1?1:.55}" fill="#fff" opacity=".82"/>`):'';
 const trees=list(44,i=>`<use href="#fir" transform="translate(${6+i*14} ${195+Math.round(9*Math.sin(i*.48))}) scale(${.5+(i*13%9)/7})"/>`);
 return `<svg class="sky" viewBox="0 0 600 210" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
 <defs><linearGradient id="sky" x1="0" x2="0" y1="0" y2="1"><stop stop-color="var(--zenith)"/><stop offset=".78" stop-color="var(--horizon)"/></linearGradient>
 <path id="fir" d="M-1 8V0H-6L-2 -9H-5L-1 -18H-3L0 -29 4 -16H2L6 -7H3L7 1H1V8Z"/></defs>
 <path fill="url(#sky)" d="M0 0H600V210H0Z"/>${star}
 <g transform="translate(423 ${phase==='evening'?95:58})" fill="#fff3d3"><circle r="47" opacity=".07"/><circle r="33" opacity=".13"/><circle r="22"/></g>
 <path fill="#fff6e9" opacity=".25" d="M219 58q13-9 29-7 9-11 25-7 13-21 41-5 24-3 27 14l46 4zm244 20 27-6q4-18 22-16 22-23 42 4 23-3 29 11l17 7z"/>
 <path fill="var(--far)" d="M0 165 168 75l47 40 63-29 38 16 37-25 58 46 59-38 45 24 40-40 45 19v122H0Z"/>
 <path fill="#fff8e1" opacity=".65" d="m332 14 21-25 27 32-17-12-7 5-6-9-11 9 3-9Z" transform="translate(0 88)"/>
 <path fill="var(--mid)" d="M0 210V93l163 13 61-17 124 48 65-16 38 6 92-26 57-26v135Z"/>
 <path fill="var(--water)" d="M0 150h600v60H0Z"/><path fill="var(--sun)" opacity=".75" d="M376 151h96l-58 4 38 4-80 3 48 3-20 9 64-10-23-6 43-5z"/>
 <path fill="var(--near)" d="M0 115q159-47 287 23l117 11-179 13q-31 4 18 8l234 16 123-53v77H0Z"/>
 <g fill="var(--pine)">${trees}<path d="M0 169q206-20 286 17t314-23v47H0Z"/>
 <path d="M480 156h88v17h-88zM491 156v-15a22 22 0 0 1 44 0v15zM513 117v-8h2v10zM537 135h14v22h-14z"/>
 <path fill="#ffda9b" d="M497 145h5v7h-5zm10 0h4v7h-4zm10 0h5v7h-5zm24-6h5v8h-5z"/></g></svg>`;
};
export function greeting(s,today,name,newButton){
 const h=new Date().getHours(),phase=h<5||h>=20?'night':h<12?'morning':h<17?'afternoon':'evening';
 const label=h<12?'morning':h<17?'afternoon':'evening';
 const first=String(s.profile?.name||name||'there').trim().split(/\s+/)[0];
 return `<section class="dawn ${phase}">${art(phase)}<div>
 <div class="meta-label">${stamp(today)} · ${today.slice(0,4)}</div>
 <h1>Good ${label},<br>${escape(first)}.</h1><div class="pl-row">${newButton}<a href="#tools/calendar">${icon('calendar',16)} Calendar</a></div></div></section>`;
}
function face(n){
 const smile=2+(n-1)*2;
 return `<svg viewBox="0 0 28 28" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="14" cy="14" r="11.7"/><path d="M10 11v1m8-1v1m-9 6q5 ${smile-6} 10 0"/></svg>`;
}
const wellnessIcons={
 water:'M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0c0-4-5-9-7-13Z M9 15q0 3 3 3',
 sleep:'M19 14A9 9 0 0 1 10 3a9 9 0 1 0 9 11Zm-2-9v5m-2.5-2.5h5',
 steps:'M4 12C2 5 8 0 10 6c1 2-1 5-1 6zM5 15h4v2a2 2 0 1 1-4 0zm10 1c-2-5-2-9 1-10 4-1 5 5 4 10zm0 3h4a2 2 0 0 1-4 0Z',
 workout:'M2 10v4m3-7v10m3-9v8m0-4h8m0-4v8m3-9v10m3-7v4'
};
function wellbeing(s,day,enabled){
 const row=s.planner?.days?.[day]||{};
 const mood=enabled?`<div class="moods">${moods.map((m,i)=>`<button data-mood="${i+1}" aria-pressed="${i+1===row.mood}">${face(i+1)}${m}</button>`).join('')}</div>`:'';
 return `<section class="d-block wellbeing"><div class="d-head"><h2>Daily check-in</h2><button data-health="${day}">${Object.keys(row).length?'Edit':'Log'} day</button></div>${mood}
 <div class="well-grid">${[['Water','water','ml'],['Sleep','sleep',''],['Steps','steps',''],['Workout','workout','']].map(([label,k,unit])=>{
 const v=row[k],value=v==null?'—':unit?v.toLocaleString('en-IN')+' '+unit:k==='steps'?v.toLocaleString('en-IN'):duration(v);
 return `<button data-health="${day}" data-field="${k}"><svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="${wellnessIcons[k]}"/></svg><small>${label}</small><b>${value}</b>${k==='workout'&&row.exercise?'<small>'+escape(row.exercise)+'</small>':''}</button>`;
 }).join('')}</div></section>`;
}
function healthForm(ctx,s,day,showForm,field){
 const row=s.planner?.days?.[day]||{};
 const input=(label,name,max,value)=>`<label>${label}<input type="number" name="${name}" min="0" max="${max}" step="1" value="${value??''}" inputmode="numeric"></label>`;
 const form=showForm(ctx,'Check-in · '+short(day),`<label>Mood<select name="mood"><option value="">Unrecorded</option>${options(moods,moods[row.mood-1])}</select></label>
 <div class="pl-fields">${input('Water (ml)','water',30000,row.water)}${input('Steps','steps',250000,row.steps)}
 ${input('Sleep (hours)','sleep',24,row.sleep==null?'':Math.floor(row.sleep/60))}${input('Extra minutes','extra',59,row.sleep==null?'':row.sleep%60)}
 <label>Workout<input name="exercise" maxlength="80" value="${escape(row.exercise)}" placeholder="Activity"></label>${input('Duration (min)','workout',1440,row.workout)}</div>
 <small>These are your totals for ${short(day)}. Leave a field empty to clear it.</small>`,'Save check-in',values=>{
  const {mood,water,steps,workout,exercise,sleep,extra}=values;
  const rest=sleep||extra?Number(sleep)*60+Number(extra):null;
  if(rest>1440)throw Error('Sleep can be at most 24 hours.');
  return transact(t=>logDay(t,requireRecord(day),{mood:mood?moods.indexOf(mood)+1:null,water:water&&+water,steps:steps&&+steps,workout:workout&&+workout,exercise,sleep:rest}));
 });
 if(field)form.elements[field].focus();
}
const timeLeft=p=>{const seconds=Math.ceil(remaining(p)/1000);return pad(Math.floor(seconds/60))+':'+pad(seconds%60)};
function focusPanel(s,day){
 const p=s.planner?.version?s.planner:plan({}),running=p.timer?.until,paused=p.timer&&!running;
 const row=p.days[day]||{};
 return `<section class="d-block focus-clock"><div class="d-head"><h2>Focus timer</h2><small>${duration(row.focus||0)} today</small></div>
 <div class="pl-row"><output role="timer" aria-live="off" data-clock>${timeLeft(p)}</output>
 <label>Minutes<input type="number" min="1" max="180" step="1" data-minutes inputmode="numeric" value="${p.minutes}" ${p.timer?'disabled':''}></label></div>
 <div class="pl-row"><button class="primary" data-focus="${running?'pause':'start'}">${running?'Pause':paused?'Resume':'Start focus'}</button><button data-focus="reset" ${!p.timer?'disabled':''}>Reset</button></div></section>`;
}
export function panels(s,today){
 return `<div class="day-panels">${wellbeing(s,today,true)}${today===key()?focusPanel(s,today):''}</div>`;
}
function agenda(entries,day,today,s){
 const rows=entries.filter(e=>e.day===day),timed=rows.filter(e=>e.at!==null);
 const busy=coverage(timed);
 return `<section class="d-block agenda" id="agenda">
 <div class="d-head"><div><div class="meta-label">Day timeline</div><h2>${stamp(day)}</h2></div><button class="primary" data-add-entry="${day}">${icon('plus',16)} Add entry</button></div>
 <div class="timeline" aria-label="24-hour schedule">${timed.map((e,i)=>`<button class="bar ${colour(e)}" style="left:${100*e.at/1440}%;width:${100*(e.to-e.at)/1440}%" data-entry="${e.id}" title="${clock(e.at)} ${escape(e.name)}" aria-label="${clock(e.at)} ${escape(e.name)}"></button>`).join('')}</div>
 <div class="pl-hours">${list(5,i=>'<span>'+pad(i*6)+':00</span>')}</div>
 <div class="day-caption">${duration(busy)} planned · ${duration(1440-busy)} free</div>
 ${rows.map(e=>`<div class="agenda-entry ${colour(e)}">
 <span>${e.at===null?'All day':clock(e.at)+' – '+clock(e.to)}</span>
 <button data-entry="${e.id}" ${e.done?'disabled':''}><b>${escape(e.name)}</b><small>${e.category} · ${e.task?'Task':'Event'}</small></button>
 ${e.task&&(day===today||e.done)?`<button aria-label="Complete ${escape(e.name)}" class="cell" data-task="${e.id}" aria-pressed="${!!e.done}" data-record-day="${day}" ${!canRecord(day)?'disabled':''}>${e.done?icon('check',17):''}</button>`:''}</div>`).join('')||'<p>No entries scheduled for this day.</p>'}
 ${canRecord(day)?`<a href="#tools/today?day=${day}">Habits &amp; tasks</a> <button data-health="${day}">${s.planner?.days?.[day]?.mood?moods[s.planner.days[day].mood-1]+' · ':''}Daily check-in</button>`:''}
 </section>`;
}
function chip(e){
 return `<button class="pl-chip ${colour(e)} ${e.done?'completed':''}" data-entry="${e.id}" draggable="${!e.done}" ${e.done?'disabled':''} title="${escape(e.name)}">${e.task?e.done?'✓ ':'□ ':e.at!==null?clock(e.at)+' ':''}${escape(e.name)}</button>`;
}
export function calendar(s,today){
 if(!cursor||lastDay===cursor)cursor=today;
 lastDay=today;
 const {entries,inbox}=schedule(s,today);
 const first=start('weekly',mode==='month'?month(cursor):cursor);
 const length=mode==='week'?7:shift(first,35)<month(cursor,1)?42:shift(first,28)<month(cursor,1)?35:28;
 const label=mode==='month'?fmt(cursor,{month:'long',year:'numeric'}):short(first)+' – '+fmt(shift(first,6),{day:'numeric',month:'short',year:'numeric'});
 const days=new Map();
 for(const e of entries){if(!days.has(e.day))days.set(e.day,[]);days.get(e.day).push(e)}
 return `<div class="page-heading d-head"><div><div class="eyebrow">Productivity</div><h1>Calendar</h1></div>
 <div class="pl-row"><button data-view="month" aria-pressed="${mode==='month'}">Month</button><button data-view="week" aria-pressed="${mode==='week'}">Week</button><button data-now>Today</button><a href="#tools/insights">Weekly review ${icon('right',15)}</a></div></div>
 <section class="d-block planner"><div class="d-head"><div class="pl-row"><button aria-label="Previous ${mode}" data-shift="-1">‹</button><h2>${label}</h2><button aria-label="Next ${mode}" data-shift="1">›</button></div>
 <button data-add-entry="${cursor}" class="primary">${icon('plus',15)} Add entry</button></div>
 <div class="legend">${kinds.map((k,i)=>`<span class="tint-${i}">${k}</span>`).join('')}</div>
 ${inbox.length?`<div class="tray"><small>Unscheduled · drag to a day or tap to schedule</small><div class="pl-row">${inbox.map(chip).join('')}</div></div>`:''}
 <div class="calgrid ${mode}">${list(7,i=>`<div class="weekday">${fmt(shift(first,i),{weekday:'short'})}</div>`)}
 ${list(length,i=>{
 const d=shift(first,i),items=days.get(d)||[],n=mode==='week'?items.length:3;
 const score=d<=today?dailyScore(s,d):null;
 const desc=stamp(d)+', '+items.length+' entries'+(score?.total?', '+score.pct+'% daily progress':'');
 return `<div class="calday ${mode==='month'&&d.slice(0,7)!==cursor.slice(0,7)?'outside':''} ${d===cursor?'picked':''}" data-daycell="${d}">
 <button data-select-day="${d}" aria-label="${desc}" title="${desc}" aria-pressed="${cursor===d}" ${d===today?'aria-current="date"':''}><b>${date(d).getDate()}</b>${score?.total?`<i class="daydot" style="--pct:${score.pct}%"></i>`:''}</button>
 <div class="date-chips">${items.slice(0,n).map(chip).join('')}${items.length>n?'<small>+'+(items.length-n)+' more</small>':''}</div>
 </div>`;
 })}</div><small class="calhint">Choose a date for its timeline. Rings show daily habits and tasks.</small></section>
 ${agenda(entries,cursor,today,s)}`;
}
function entryForm(ctx,showForm,day,row){
 if(row?.done)return;
 const today=key();
 const form=showForm(ctx,row?'Edit '+(row.task?'task':'event'):'Add entry',`
 <div class="pl-fields"><label>Type<select name="kind" ${row?'disabled':''}>${options(['Event','Task'],row?.task?'Task':'Event')}</select></label>
 <label>Category<select name="category">${options(kinds,row?.category)}</select></label></div>
 <label>Title<input name="name" value="${escape(row?.name)}" required maxlength="160" placeholder="What’s planned?"></label>
 <label>Date<input type="date" name="day" value="${day}" min="1000-01-01" max="9998-12-31" required></label>
 <div class="pl-fields"><label>From<input name="at" type="time" value="${clock(row?.at??null)}"></label><label>Until<input name="to" type="time" value="${row?.to===1440?'00:00':clock(row?.to??null)}"></label></div>
 <small>Leave both times empty for an all-day entry. Tasks count toward Habits.</small>
 ${row?'<button type="button" data-remove-entry>Remove</button>':''}`,'Save entry',async v=>{
  const at=minutes(v.at),to=v.to==='00:00'?1440:minutes(v.to);
  if((at===null)!==(to===null)||at!==null&&to<=at)throw Error('Choose a start and a later finish, or leave both blank.');
  await transact(t=>saveEntry(t,{...v,task:row?row.task:v.kind==='Task',id:row?.id,at,to},key(),validDate,updateTask));
  cursor=v.day;
 });
 const limit=()=>form.elements.day.min=form.elements.kind.value==='Task'?today:'1000-01-01';
 form.elements.kind.onchange=limit;limit();
 if(row)form.querySelector('[data-remove-entry]').onclick=async()=>{
  if(!confirm('Remove this '+(row.task?'task from Habits and Calendar':'event')+'?'))return;
  try{await transact(t=>removeEntry(t,row,key(),updateTask));ctx.close();await ctx.render()}
  catch(e){form.querySelector('[role=alert]').textContent=e.message}
 };
}
export function review(s,today){
 const monday=shift(start('weekly',today),reviewOffset*7),sunday=shift(monday,6),until=sunday>today?today:sunday;
 let due=0,done=0;
 for(const h of s.habits.filter(h=>h.freq==='daily')){
  const result=results(h,monday,until);
  due+=result.due;done+=result.done;
 }
 const weekly=weeklyScore(s,until);
 const days=Array.from({length:7},(_,i)=>shift(monday,i));
 const records=days.map(d=>s.planner?.days?.[d]||{});
 const sum=k=>records.reduce((n,r)=>n+(r[k]||0),0);
 const avg=k=>{const noted=records.filter(r=>r[k]!=null);return noted.length?Math.round(sum(k)/noted.length):null};
 const mood=avg('mood'),sleep=avg('sleep'),water=avg('water');
 const cal=schedule(s,today).entries;
 const cells=days.map((d,i)=>{
  const metrics=d<=today?dailyScore(s,d):null;
  const tasks=tasksFor(s,d);
  if(metrics){due+=tasks.length;done+=tasks.filter(t=>t.done===d).length}
  const row=records[i];
  return `<tr><td>${fmt(d,{weekday:'short',day:'numeric'})}</td><td>${metrics?.total?metrics.done+'/'+metrics.total:'—'}</td>
  <td>${duration(coverage(cal.filter(e=>e.day===d)))}</td><td>${duration(row.focus||0)}</td>
  <td>${moods[row.mood-1]||'—'}</td><td>${row.water??'—'}</td><td>${row.sleep==null?'—':duration(row.sleep)}</td><td>${row.steps??'—'}</td><td>${row.workout==null?'—':duration(row.workout)} ${escape(row.exercise)}</td></tr>`;
 }).join('');
 return `<section class="d-block weekly"><div class="d-head"><div class="pl-row"><button data-review="-1" aria-label="Previous week">‹</button>
 <h2>${short(monday)} – ${short(sunday)} ${sunday.slice(0,4)}</h2><button data-review="1" aria-label="Next week" ${reviewOffset===0?'disabled':''}>›</button></div>
 <button data-review="0" ${reviewOffset===0?'disabled':''}>This week</button></div>
 <div class="review-totals">${pair('Daily targets',due?rate(done,due)+'%':'—')}${pair('Weekly targets',weekly.total?weekly.pct+'%':'—')}${pair('Focus',duration(sum('focus')))}${pair('Sessions',sum('sessions'))}${pair('Avg. mood',moods[mood-1]||'—')}${pair('Avg. water',water===null?'—':water+' ml')}${pair('Avg. sleep',sleep===null?'—':duration(sleep))}${pair('Steps',sum('steps').toLocaleString('en-IN'))}${pair('Workouts',duration(sum('workout')))}</div>
 <div class="table-scroll" role="region" aria-label="Daily results for this week" tabindex="0"><table><thead><tr>${['Day','Daily + tasks','Planned','Focus','Mood','Water (ml)','Sleep','Steps','Workout'].map(k=>'<th>'+k+'</th>').join('')}</tr></thead><tbody>${cells}</tbody></table></div>
 <small>${done} of ${due} complete through ${short(until)}, including weekly habits once. Averages use recorded days only.</small></section>`;
}
export async function settle(s){
 if(s.planner?.timer?.until&&s.planner.timer.until<=Date.now()){
  return transact(t=>focusAction(t,'finish',0,key));
 }
 return s;
}
export function bindPlanner(ctx,s,page,showForm,recordDay=key()){
 clearInterval(clockTick);
 const root=ctx.host,today=key();
 const refresh=async(fn)=>{try{await transact(fn);if(root.isConnected)await ctx.render()}catch(e){ctx.toast(e.message)}};
 const mins=root.querySelector('[data-minutes]');
 if(mins)mins.oninput=()=>{
  if(mins.value&&mins.checkValidity())root.querySelector('[data-clock]').textContent=pad(+mins.value)+':00';
 };
 const rows=schedule(s,today);
 const locate=id=>[...rows.entries,...rows.inbox].find(e=>e.id===id);
 if(s.planner?.timer?.until){
  const output=root.querySelector('[data-clock]');
  clockTick=setInterval(()=>{
   if(!root.isConnected){clearInterval(clockTick);return}
   if(output)output.textContent=timeLeft(s.planner);
   if(remaining(s.planner)>0)return;
   clearInterval(clockTick);
   refresh(t=>focusAction(t,'finish',0,key)).then(()=>ctx.toast('Focus session complete.'));
  },500);
 }
 const select=async d=>{
  if(!validDate(d)||d<'1000-01-01'||d>'9998-12-31')return;
  cursor=d;
  await ctx.render();
 };
 root.addEventListener('click',async ev=>{
  const b=ev.target.closest('button'),d=b?.dataset||{};
  if(d.selectDay||!b&&ev.target.closest('.calday')){
   await select(d.selectDay||ev.target.closest('.calday').dataset.daycell);
   if(matchMedia('(max-width:760px)').matches)document.querySelector('#agenda')?.scrollIntoView({block:'nearest'});
  }else if(d.shift)await select(mode==='month'?month(cursor,+d.shift):shift(cursor,7*d.shift));
  else if('now'in d)await select(key());
  else if(d.view){mode=d.view;await ctx.render()}
  else if(d.addEntry)entryForm(ctx,showForm,d.addEntry);
  else if(d.entry){
   const row=locate(d.entry);
   if(row)entryForm(ctx,showForm,rows.inbox.includes(row)?(cursor<today?today:cursor):row.day,row);
  }else if(d.review){reviewOffset=+d.review?Math.min(0,reviewOffset+Number(d.review)):0;await ctx.render()}
  else if(d.health)healthForm(ctx,s,d.health,showForm,d.field);
  else if(d.mood)await refresh(t=>logDay(t,requireRecord(recordDay),{mood:t.planner?.days?.[recordDay]?.mood===+d.mood?null:+d.mood}));
  else if(d.focus){
   b.disabled=true;
   await refresh(t=>focusAction(t,d.focus,Number(root.querySelector('[data-minutes]').value),key));
   b.disabled=false;
  }
 });
 if(page!=='calendar')return;
 let dragging;
 root.ondragstart=e=>{
  const chip=e.target.closest('[draggable=true]');
  if(!chip)return;
  dragging=locate(chip.dataset.entry);
  e.dataTransfer.setData('text/plain',chip.dataset.entry);e.dataTransfer.effectAllowed='move';
 };
 const clear=()=>root.querySelectorAll('.drop-date').forEach(el=>el.classList.remove('drop-date'));
 root.ondragover=e=>{
  const target=e.target.closest('[data-daycell]');
  if(!target||!dragging)return;
  e.preventDefault();clear();target.classList.add('drop-date');
 };
 root.ondragend=()=>{clear();dragging=null};
 root.ondrop=e=>{
  const day=e.target.closest('[data-daycell]')?.dataset.daycell,row=dragging;
  if(!day||!row)return;
  e.preventDefault();clear();dragging=null;
  refresh(t=>{saveEntry(t,{...row,day},key(),validDate,updateTask);cursor=day});
 };
}
