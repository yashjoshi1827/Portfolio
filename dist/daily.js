import {greeting,panels,calendar,review,bindPlanner,settle} from './planner.js';
import {projectCollection,bindProject} from './project-panel.js';
import {attachScanner} from './scan.js';
import {icon,meter} from './design.js';
import {toolsMenu,sectionPath} from './tool-routes.js';
import {canRecord,requireRecord,weeklyScore,tasksFor,dailyScore,updateTask,categories,transact,key,shift,fmt,start,checked,rate,runLength,toggle,stopHabit,results,active,usable} from './quest-model.js';
import {groups,locationFor,changeGroup,isBuiltIn,reorderGroup} from './filing.js';
import {syncStatus} from './studio-sync.js';

const section={projects:'Projects',notes:'Notes',material:'Study Material',software:'Software',articles:'Articles'};
const childLabel={Notes:'Unit',Software:'Topic'};
const parentLabel={Projects:'Project',Notes:'Subject',Software:'Software','Study Material':'Folder'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const option=(value,name)=>'<option value="'+esc(value)+'">'+esc(name)+'</option>';
const field=(name,label,required=true)=>'<label>'+label+'<input name="'+name+'" maxlength="80" '+(required?'required':'')+'></label>';
const short=d=>fmt(d,{day:'numeric',month:'short'});
const stamp=d=>fmt(d,{day:'numeric',month:'short',year:'numeric'});
const path=(s,id)=>locationFor(s,id).slice(1).join(' / ');
const href=(page,id='')=>'#'+sectionPath(page)+(id?'?group='+encodeURIComponent(id):'');
const isLive=(h,today)=>!h.stopped&&!h.archived&&active(h,today);
const range=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const streakBadge=h=>h.streak?'<span class="run">'+icon('flame',15)+runLength(h)+' '+(h.freq==='weekly'?'wk':'day')+' streak</span>':'';
const newButton='<button class="primary" data-new>'+icon('plus')+'Add habit</button>';
function track(n,total){
 return '<div class="track"><i style="width:'+rate(n,total)+'%"></i></div>';
}
function title(text,action='',group='Productivity'){
 return '<div class="page-heading d-head"><div><div class="eyebrow">'+group+'</div><h1>'+text+'</h1></div>'+action+'</div>';
}
function taskPanel(s,today){
 const tasks=tasksFor(s,today).sort((a,b)=>Number(!!a.done)-Number(!!b.done)||a.start.localeCompare(b.start));
 const completed=tasks.filter(t=>t.done===today).length;
 const rows=tasks.map(t=>{
  const done=t.done===today,locked=!!(t.removed||t.done&&!done);
  return '<div class="habit task-row"><button class="cell" aria-label="'+esc(t.name)+'" aria-pressed="'+done+'" data-task="'+t.id+'" data-record-day="'+today+'" '+(locked?'disabled':'')+'>'+(done?icon('check',19):'')+'</button>'+
   '<div><strong>'+esc(t.name)+'</strong>'+(t.start<today?'<small>Carried from '+stamp(t.start)+'</small>':'')+'</div>'+
   (today===key()&&!locked?'<button data-edit-task="'+t.id+'" aria-label="Edit '+esc(t.name)+'">Edit</button>':locked?'<small>'+(t.done?'Done '+short(t.done):'Removed')+'</small>':'')+'</div>';
 }).join('');
 return '<section class="d-block task-panel"><div class="d-head"><h2>Daily to-do list</h2><small>'+completed+' of '+tasks.length+' tasks complete</small></div>'+
  '<form id="taskEntry"><input name="name" aria-label="New task" maxlength="160" placeholder="Add a task for '+short(today)+'" autocomplete="off" required><button type="submit" class="primary">'+icon('plus',16)+'Add task</button></form>'+
  '<p>Each task counts as one habit. Unfinished tasks carry over to the next day.</p>'+rows+'</section>';
}
function editTask(ctx,t){
 const form=showForm(ctx,'Edit task','<label>Task<input name="name" value="'+esc(t.name)+'" maxlength="160" required></label><button type="button" data-delete-task>Remove task</button>','Save task',
  values=>transact(s=>updateTask(s,'rename',{id:t.id,name:values.name})));
 form.querySelector('[data-delete-task]').onclick=async()=>{
  if(!confirm('Remove this task from today and future days?'))return;
  try{
   await transact(s=>updateTask(s,'remove',t));
   ctx.close();await ctx.render();
  }catch(error){form.querySelector('[role=alert]').textContent=error.message}
 };
}
function summary(s,today,name){
 const live=s.habits.filter(h=>isLive(h,today));
 const week=start('weekly',today);
 const days=range(7,i=>shift(week,i));
 const weekTotals=range(7,i=>{
  const date=days[i];
  const {total,done}=dailyScore(s,date);
  return {date,total,count:done};
 });
 const actual=key(),past=today!==actual;
 const tabs=[-2,-1,0].map(n=>shift(actual,n)).filter(d=>canRecord(d)).map(d=>
  `<a href="#tools/today${d===actual?'':'?day='+d}" ${d===today?'aria-current="date"':''}>${d===actual?'Today':d===shift(actual,-1)?'Yesterday':short(d)}</a>`).join('');
 const target=(period,{pct,done,total},caption)=>`<article class="target-score" aria-label="${period} target">
  ${meter(pct,period+'-meter')}<div><div class="meta-label">${period} target</div>
  <h2>${done} <span>of</span> ${total}</h2>${track(done,total)}<small>${caption}</small></div></article>`;
 const weekEnd=shift(week,6);
 return greeting(s,actual,name,past?'':newButton)+
 `<nav class="record-dates" aria-label="Record date"><strong>${stamp(today)}</strong><div>${tabs}</div></nav>
 <small class="record-hint">${past?'Editing '+stamp(today)+'. ':''}You can make changes for 36 hours after each day ends.</small>
 <section class="target-pair">${target('Daily',dailyScore(s,today),'Daily habits and tasks')}
 ${target('Weekly',weeklyScore(s,actual<weekEnd?actual:weekEnd),'Weekly habits · '+short(week)+' – '+short(weekEnd))}</section>
 <section class="d-block week-summary"><div class="meta-label">Daily habits and tasks <a href="#tools/insights">Weekly review ${icon('right',15)}</a></div>
 <div class="weekbars" aria-label="Daily results">${weekTotals.map(({date,total,count})=>
  `<div class="${date===today?'current':date>actual?'future':''}" title="${stamp(date)} · ${date>actual?'Upcoming':count+' of '+total}">
   <b>${date>actual?'':count}</b><div><i style="height:${rate(count,total)}%"></i></div>${fmt(date,{weekday:'short'})}</div>`).join('')}</div>
 </section>${panels(s,today)}${taskPanel(s,today)}<div class="schedule">`+
 ['daily','weekly'].map(freq=>{
 const rows=live.filter(h=>h.freq===freq);
 return '<section class="d-block"><div class="d-head"><h2>'+(freq==='daily'?'Daily habits':'Weekly habits')+'</h2><small>'+rows.filter(h=>checked(h,today)).length+' of '+rows.length+'</small></div>'+
 (rows.map(h=>{
 const page=Object.keys(section).find(page=>section[page]===h.category);
 const name=esc(h.name),link=page?'<a href="'+href(page,h.link)+'">'+name+' '+icon('arrow',14)+'</a>':name;
 return '<div class="habit">'+cell(h,today,today)+'<div><strong>'+link+'</strong><small>'+esc([h.category,path(s,h.link)].filter(Boolean).join(' · '))+'</small></div>'+streakBadge(h)+'<button data-edit="'+esc(h.id)+'" aria-label="Edit '+name+'">•••</button></div>';
 }).join('')||'<p>No '+freq+' habits yet.</p>')+'</section>';
 }).join('')+'</div>';
}
function cell(h,day,today){
 const d=usable(h,day,today);
 if(!d)return '<span class="mute">—</span>';
 const done=!!checked(h,day);
 return '<button class="cell" aria-label="'+esc(h.name)+' · '+stamp(d)+'" aria-pressed="'+done+'" data-check="'+esc(h.id)+'" data-day="'+d+'" '+(h.archived||h.stopped||!canRecord(d)?'disabled':'')+'>'+(done?icon('check',19):'')+'</button>';
}
let offset=0;
function grid(s,today){
 const monday=shift(start('weekly',today),offset*7);
 const first=shift(monday,-21);
 return title('Habit grid',newButton)+'<div class="d-head"><button data-move="-1">← Earlier</button><b>'+short(monday)+' – '+stamp(shift(monday,6))+'</b><button data-move="1" '+(offset>=0?'disabled':'')+'>Later →</button></div>'+
 ['daily','weekly'].map(freq=>{
  const weekly=freq==='weekly',days=weekly?range(4,i=>shift(first,7*i)):range(7,i=>shift(monday,i));
  const rows=s.habits.filter(h=>h.freq===freq&&h.start<=shift(monday,6)&&(!h.archived||h.archived>days[0]||h.stopped===today));
  return '<section class="d-block"><h2>'+(weekly?'Weekly · week starting':'Daily')+'</h2><div class="table-scroll"><table class="'+freq+'"><thead><tr><th>Habit</th>'+days.map(d=>'<th'+(d===(weekly?start('weekly',today):today)?' class="current-day" aria-current="date"':'')+'>'+ (weekly?short(d):fmt(d,{weekday:'short'})+'<br>'+d.slice(-2))+'</th>').join('')+'</tr></thead><tbody>'+rows.map(h=>'<tr><th>'+esc(h.name)+(h.archived?'<small>Discontinued</small>':'')+'</th>'+days.map(d=>'<td>'+cell(h,d,today)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></section>';
 }).join('');
}
function progress(s,today){
 const monday=start('weekly',today);
 const weeks=range(8,i=>shift(monday,-7*(7-i)));
 const history=weeks.map(day=>{
  const last=day===monday?today:shift(day,6);
  let due=0,done=0;
  for(const h of s.habits){
   if(h.freq!=='daily')continue;
   const result=results(h,day,last);
   due+=result.due;done+=result.done;
  }
  for(let date=day;date<=last;date=shift(date,1)){
   const tasks=tasksFor(s,date);
   due+=tasks.length;
   done+=tasks.filter(t=>t.done===date).length;
  }
  return {day,due,done,weekly:weeklyScore(s,last)};
 });
 return title('Weekly review','<a href="#tools/grid">View grid '+icon('arrow',15)+'</a>')+review(s,today)+'<section class="d-block"><h2>Last eight weeks</h2><p>Each to-do counts once per day until finished. Weekly habits count once per week.</p>'+
 ['Daily habits and tasks','Weekly habits'].map((name,i)=>'<h3>'+name+'</h3><div class="weekbars large">'+history.map(row=>{
  const {done,total}=i?row.weekly:{done:row.done,total:row.due};
  return '<div title="'+done+' of '+total+'"><b>'+(total?rate(done,total)+'%':'—')+'</b><div><i style="height:'+rate(done,total)+'%"></i></div>'+short(row.day)+'</div>';
 }).join('')+'</div>').join('')+'</section>'+
 [false,true].map(stopped=>{
 const rows=s.habits.filter(h=>!!(h.archived||h.stopped)===stopped);
 return '<section class="d-block"><h2>'+(stopped?'Discontinued':'Active habits')+'</h2>'+(rows.map(h=>{
 const {done,due}=results(h,h.start,today);
 return '<div class="history"><div class="d-head"><b>'+esc(h.name)+'</b><span>'+done+' / '+due+'</span></div>'+track(done,due)+'<small>'+stamp(h.start)+(stopped?' – stopped '+stamp(h.stopped||h.archived):' · '+h.freq)+'</small>'+streakBadge(h)+'</div>';
 }).join('')||'<p>No habits in this group.</p>')+'</section>';
 }).join('');
}
function selectors(s,kind,selected='',create=false){
 if(!parentLabel[kind]||kind==='Study Material'&&!create)return '';
 const top=groups(s).filter(g=>g.kind===kind&&!g.parent);
 return '<label>'+parentLabel[kind]+'<select name="parent">'+top.map(g=>option(g.id,g.domain?g.domain+' / '+g.name:g.name)).join('')+option('new','＋ Create '+parentLabel[kind].toLowerCase())+'</select></label><div data-parent-new>'+field('parentName',parentLabel[kind]+' name')+(kind==='Notes'?field('domain','Domain'):'')+'</div><div data-child></div>';
}
function connectSelect(form,s,kind,selected){
 const parent=form.elements.parent;if(!parent)return;
 const current=groups(s).find(g=>g.kind===kind&&g.id===selected);
 if(current)parent.value=current.parent||current.id;
 function update(){
  const box=form.querySelector('[data-parent-new]');
  box.hidden=parent.value!=='new';box.querySelectorAll('input').forEach(input=>input.disabled=box.hidden);
  const holder=form.querySelector('[data-child]');
  const label=childLabel[kind];if(!label)return;
  const rows=groups(s).filter(g=>g.parent===parent.value&&g.kind===kind);
  holder.innerHTML='<label>'+label+'<select name="child">'+rows.map(g=>option(g.id,g.name)).join('')+option('new','＋ Create '+label.toLowerCase())+'</select></label><div>'+field('childName',label+' name')+'</div>';
  const child=form.elements.child;
  if(rows.some(g=>g.id===selected))child.value=selected;
  child.onchange=()=>{form.elements.childName.disabled=child.value!=='new';form.elements.childName.parentElement.hidden=child.value!=='new'};
  child.onchange();
 }
 parent.onchange=update;update();
}
function resolve(s,kind,data){
 if(!data.parent){
  if(['Projects','Notes','Software'].includes(kind))throw Error('Choose or create a destination for this habit.');
  return '';
 }
 function add(name,parent='',domain=''){
  name=name.trim();domain=domain.trim();
  if(!name||kind==='Notes'&&!parent&&!domain)throw Error('Enter a name and the required subject details.');
  const existing=groups(s).find(g=>g.kind===kind&&g.parent===parent&&g.name.toLowerCase()===name.toLowerCase()&&g.domain.toLowerCase()===domain.toLowerCase());
  if(existing)return existing.id;
  const id=crypto.randomUUID();
  s.groups.push({id,name,kind,parent,domain});return id;
 }
 const parent=data.parent==='new'?add(data.parentName,'',data.domain):data.parent;
 return data.child==='new'?add(data.childName,parent):data.child||parent;
}
function showForm(ctx,name,body,submit,save){
 ctx.modal(name,'<form class="daily-form">'+body+'<p role="alert"></p><button class="button primary" type="submit">'+submit+'</button></form>');
 const form=document.querySelector('.daily-form');
 form.onsubmit=async e=>{
  e.preventDefault();const button=form.querySelector('[type=submit]');button.disabled=true;
  try{await save(Object.fromEntries(new FormData(form)),form);ctx.close();await ctx.render()}
  catch(err){form.querySelector('[role=alert]').textContent=err.message;button.disabled=false}
 };
 return form;
}
function habitForm(ctx,s,h){
 const form=showForm(ctx,h?'Edit habit':'Add habit',field('name','Habit name')+'<label>Category<select name="category">'+categories.map(c=>option(c,c)).join('')+'</select></label><div data-selectors></div><label>Repeat<select name="freq">'+option('daily','Daily')+option('weekly','Weekly')+'</select></label><label class="d-check"><input type="checkbox" name="streak"> Track my streak</label>'+(h?'<button type="button" data-stop>Discontinue habit</button>':'') ,h?'Save changes':'Add habit',async d=>{
  if(!d.name.trim())throw Error('Enter a habit name.');
  await transact(t=>{
   const row=h?t.habits.find(r=>r.id===h.id):{id:crypto.randomUUID(),checks:{},start:key(),archived:''};
   const link=resolve(t,d.category,d);
   Object.assign(row,{name:d.name.trim(),category:d.category,link,streak:!!d.streak,freq:d.freq||row.freq});
   if(!h)t.habits.push(row);
  });
 });
 const f=form.elements;
 f.category.value=h?.category||'Projects';
 f.category.onchange=()=>{
  const kind=f.category.value;
  form.querySelector('[data-selectors]').innerHTML=selectors(s,kind,h?.link);
  connectSelect(form,s,kind,h?.link);
  if(!h)f.freq.value=kind==='Study Material'?'weekly':'daily';
 };
 f.category.onchange();
 if(h){
  f.name.value=h.name;f.freq.value=h.freq;f.streak.checked=!!h.streak;f.freq.disabled=Object.keys(h.checks).length>0||h.start<key();
  if(f.freq.disabled)f.freq.parentElement.insertAdjacentHTML('beforeend','<small>To change a schedule with history, discontinue it and create a new habit.</small>');
  form.querySelector('[data-stop]').onclick=async()=>{
   if(!confirm('Discontinue this habit? Your previous check-ins will stay in Progress.'))return;
   await transact(t=>stopHabit(t.habits.find(r=>r.id===h.id)));ctx.close();ctx.render();
  };
 }
}
function orderedList(rows,anchor){
 return '<ol class="ordered-sections">'+rows.map((g,i)=>'<li><div class="group-label">'+anchor(g)+'</div>'+
 '<div class="sort-buttons">'+[-1,1].map(step=>'<button data-sort-id="'+esc(g.id)+'" data-sort-step="'+step+'" aria-label="Move '+esc(g.name)+(step===1?' down':' up')+'" '+(i+step<0||i+step>=rows.length?'disabled':'')+'>'+(step===1?'↓':'↑')+'</button>').join('')+
 '<button data-modify="'+esc(g.id)+'" aria-label="Edit '+esc(g.name)+'">Edit</button></div></li>').join('')+'</ol>';
}
function editGroup(ctx,s,id,page){
 const current=groups(s).find(g=>g.id===id);
 if(!current)return;
 const {kind,parent}=current,project=kind==='Projects';
 const label=parent?childLabel[kind]:parentLabel[kind];
 const original=ctx.projects.find(p=>p.id===id);
 const body='<label>'+label+' name<input name="name" required maxlength="100" value="'+esc(current.name)+'"></label>'+
 (kind==='Notes'&&!parent?'<label>Domain<input name="domain" maxlength="80" required value="'+esc(current.domain)+'"></label>':'')+
 (parent?'<label>Move to '+parentLabel[kind].toLowerCase()+'<select name="parent">'+groups(s).filter(row=>row.kind===kind&&!row.parent).map(row=>option(row.id,[row.domain,row.name].filter(Boolean).join(' / '))).join('')+'</select></label>':'')+
 (project?'<label>Project summary<textarea name="summary" maxlength="650" rows="4">'+esc(current.summary??original?.summary)+'</textarea></label><label class="d-check"><input type="checkbox" name="listed" '+((current.listed??(!s.personal&&isBuiltIn(id)))?'checked':'')+'> Show name and summary in viewer mode</label><small>Files and journal entries have their own publishing controls.</small>':'')+
 '<p>Your uploads, journals and habits stay linked. Drive updates folder paths after sync.</p>'+
 (project?'<button type="button" data-discontinue>Delete project</button>':'');
 const form=showForm(ctx,'Edit '+label.toLowerCase(),body,'Save changes',async d=>{
  await transact(t=>changeGroup(t,id,{name:d.name,domain:d.domain||'',parent:d.parent||'',...(project?{summary:d.summary.trim(),listed:!!d.listed}:{})}));
  location.hash=href(page,id);
 });
 if(parent)form.elements.parent.value=parent;
 if(project)form.querySelector('[data-discontinue]').onclick=async()=>{
  if(!confirm('Remove “'+current.name+'” from projects and hide its linked public entries? Linked habits will stop. You can restore this project later. Drive files, journals and past check-ins will stay intact.'))return;
  await transact(t=>{
   changeGroup(t,id,{removed:true});
   for(const h of t.habits)if(!h.archived&&!h.stopped&&h.category==='Projects'&&h.link===id)stopHabit(h);
  });
  ctx.close();location.hash=href(page);await ctx.render();
 };
}
function library(ctx,s,page,id){
 const removed=page==='projects'?groups(s,true).filter(g=>g.kind==='Projects'&&g.removed):[];
 const archive=removed.length?'<details class="archived-projects"><summary>Deleted projects ('+removed.length+')</summary>'+removed.map(g=>'<div><span>'+esc(g.name)+'</span><button data-restore-group="'+esc(g.id)+'">Restore</button></div>').join('')+'</details>':'';

 const kind=section[page],all=groups(s).filter(g=>g.kind===kind);
 const current=all.find(g=>g.id===id);
 const folder=current?.parent||current?.id;
 const top=all.filter(g=>!g.parent),children=all.filter(g=>g.parent===folder);
 const entries=ctx.state.files.filter(f=>kind==='Articles'?f.gallery&&!f.project:current&&(f.link===id||kind==='Projects'&&f.project===id)).sort((a,b)=>b.created.localeCompare(a.created));
 const anchor=g=>'<a class="'+(g.id===id||g.id===folder?'selected':'')+'" href="'+href(page,g.id)+'">'+esc(g.name)+(g.domain?'<small>'+esc(g.domain)+'</small>':'')+'</a>';
 const linked=s.habits.filter(h=>isLive(h,key())&&h.category===kind&&(kind==='Study Material'||h.link===id));
 const ready=current&&(!childLabel[kind]||current.parent)||kind==='Articles';
 if(kind==='Projects')return projectCollection(ctx,top,current,archive,linked.map(h=>
  '<small>'+ (checked(h,key())?'✓ Complete':'○ Pending')+' · '+esc(h.name)+' · '+h.freq+'</small>').join(''));
 const final=entries.find(f=>f.final);
 const done=final&&entries.filter(f=>!f.final).every(f=>final.inputs?.includes(f.id));
 const controls=ready?'<div class="quick-actions"><button class="primary" data-upload>＋ Add '+(kind==='Notes'?'notes':kind==='Software'?'ZIP':'material')+'</button>'+
 (kind==='Notes'?'<button data-finish '+(!entries.length||done?'disabled':'')+'>'+(done?'Unit completed':final?'Recompile unit':'Complete unit')+'</button>':'')+'</div>':'';
 const side=kind==='Articles'?'':'<aside><h2>'+parentLabel[kind]+'</h2>'+'<button data-group>＋ New '+parentLabel[kind].toLowerCase()+'</button>'+orderedList(top,anchor)+'</aside>';
 return title(kind,kind==='Articles'?'<a href="#workspace/articles">Reading shelf '+icon('arrow',15)+'</a>':'','Workspace')+
 '<div class="folders '+(side?'':'single')+'">'+side+'<section class="d-block">'+(current?'<h2>'+esc(path(s,id))+'</h2>':'')+
 (folder&&childLabel[kind]?'<div class="subgroups">'+'<button data-child-new>＋ New '+childLabel[kind].toLowerCase()+'</button>'+orderedList(children,anchor)+'</div>':'')+
 (kind==='Notes'?'<p>Save dated entries or add older material without a date. Complete the unit to combine the originals into one PDF.</p>':'')+
 (!ready?'<p>Choose or create a '+(folder?childLabel[kind]:parentLabel[kind]).toLowerCase()+' to view its files.</p>':'')+controls+
 linked.map(h=>'<small>'+ (checked(h,key())?'✓ Complete':'○ Pending')+' · '+esc(h.name)+' · '+h.freq+'</small>').join('')+
 ((ready&&!entries.length?'<p>No files here yet.</p>':'')+
 entries.map(f=>'<div class="entry"><div><strong>'+esc(f.name)+'</strong><small>'+esc(f.final?'Compiled PDF':f.noteDate?stamp(f.noteDate):f.undated?'Undated':new Date(f.created).toLocaleDateString('en-GB'))+'</small></div><div>'+(f.type==='application/pdf'||f.type.startsWith('video/')||f.type.startsWith('image/')||f.type==='text/plain'||f.url?'<button data-open="'+esc(f.id)+'">Open</button>':'')+'<button data-action="download-file" data-id="'+esc(f.id)+'">Save ↓</button>'+(kind==='Notes'?ctx.noteButtons(f):'')+(kind==='Articles'&&f.type==='application/pdf'?'<button data-action="studio-share" data-id="'+esc(f.id)+'">'+(f.shared?'Make private':'Publish')+'</button>':'')+'<button data-action="delete-file" data-id="'+esc(f.id)+'">Delete</button></div></div>').join('')+
 (kind==='Notes'?'<a class="text-link" href="#workspace/writing">Open writing notebook '+icon('arrow',15)+'</a>':''))+'</section></div>';
}
function upload(ctx,kind,id){
 const notes=kind==='Notes',zip=kind==='Software',material=kind==='Study Material',articles=kind==='Articles';
 const accept=zip?'.zip':notes?'.pdf,.png,.jpg,.jpeg,.txt':articles?'.pdf':'.pdf,.txt,.doc,.docx,.pptx,image/*,video/*';
 const form=showForm(ctx,'Add to '+kind,field('title','Title (optional)',false)+
 (notes?'<label class="d-check"><input type="checkbox" name="undated"> Import without a date</label><label>Note date<input name="noteDate" type="date" max="'+key()+'" value="'+key()+'" required></label>':'')+
 '<label>'+(zip?'ZIP archives':notes?'PDF, JPG, PNG or text':articles?'PDF articles':'Documents, images or videos')+'<input type="file" name="attachments" multiple accept="'+accept+'"></label>'+
 (material?'<label>Website or YouTube link<input type="url" name="url" placeholder="https://"></label>':'')+
 (notes||kind==='Projects'?'<label>Write notes<textarea name="body" rows="5"></textarea></label>':''),'Save privately',async(d,form)=>{
  const files=[...form.elements.attachments.files];
  if(d.url){
   const url=new URL(d.url);
   if(!['http:','https:'].includes(url.protocol))throw Error('Use an HTTP or HTTPS link.');
   files.push(new File(['[InternetShortcut]\r\nURL='+url.href+'\r\n'],(d.title.trim()||url.hostname)+'.url',{type:'text/plain'}));
  }
  if(d.body?.trim())files.push(new File([d.body],(d.title.trim()||'Notes')+'.txt',{type:'text/plain'}));
  if(!files.length)throw Error('Add a file, a note or a link first.');
  const rows=[];
  for(const file of files){
   const ext=file.name.split('.').pop().toLowerCase();
   if(!file.size||zip&&ext!=='zip'||articles&&ext!=='pdf'||notes&&!['pdf','png','jpg','jpeg','txt'].includes(ext))throw Error('Check the file type and choose a non-empty file.');
   const type=({pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',txt:'text/plain',zip:'application/zip'})[ext]||file.type||'application/octet-stream';
   if(ext==='pdf'&&!(await file.slice(0,1024).text()).includes('%PDF-'))throw Error('Choose a valid PDF document.');
   if(zip&&await file.slice(0,2).text()!=='PK')throw Error('Choose a valid ZIP archive.');
   const name=files.length===1&&d.title.trim()?d.title.trim().replace(new RegExp('\\.'+ext.replace(/[^a-z0-9]/g,'')+'$','i'),'')+'.'+ext:file.name;
   rows.push({blob:file.slice(0,file.size,type),name,kind,link:id,project:kind==='Projects'?id:'',gallery:articles,progress:'Saved',url:ext==='url'?d.url:'',noteDate:d.noteDate||'',undated:!!d.undated});
  }
  await ctx.write(rows);
 });
 if(notes)attachScanner(form);
 if(notes)form.elements.undated.onchange=()=>{form.elements.noteDate.disabled=form.elements.undated.checked};
}
async function finish(ctx,s,id,button){
 const originals=ctx.state.files.filter(f=>f.link===id&&f.kind==='Notes'&&!f.final).sort((a,b)=>(a.noteDate||'').localeCompare(b.noteDate||'')||a.created.localeCompare(b.created));
 button.disabled=true;button.textContent='Compiling…';
 try{
  const {compile}=await import('./unit-pdf.js');
  const blob=await compile(originals,ctx.read);
  const name=path(s,id).replaceAll(' / ',' - ')+'.pdf';
  await ctx.write([{name,blob,kind:'Notes',link:id,final:true,inputs:originals.map(f=>f.id)}]);
  ctx.download(blob,name);await ctx.render();
 }finally{button.disabled=false;button.textContent='Complete unit'}
}
export async function mountDaily(ctx,page){
 const s=await settle(await transact()),today=key(),id=new URLSearchParams(location.hash.split('?')[1]).get('group')||'';
 const root=ctx.host;if(!root.isConnected)return;
 const requested=new URLSearchParams(location.hash.split('?')[1]).get('day');
 const recordDay=page==='today'&&canRecord(requested)?requested:today;
 const kind=section[page];
 root.innerHTML=(kind?'':'<nav class="daily-nav" aria-label="Productivity">'+toolsMenu.map(([k,v])=>
  `<a ${k===page?'class="selected" aria-current="page"':''} href="${href(k)}">${icon(k,16)}${v}</a>`
 ).join('')+'</nav>')+'<div class="sync-line"><span>'+icon('cloud',16)+'<span data-sync-status>'+esc(syncStatus()||'Checking Drive…')+'</span></span><a href="#workspace/settings">Drive settings '+icon('arrow',13)+'</a></div>'+
 (kind?library(ctx,s,page,id):page==='grid'?grid(s,today):page==='insights'?progress(s,today):page==='calendar'?calendar(s,today):summary(s,recordDay,ctx.displayName));
 if(!kind)bindPlanner(ctx,s,page,showForm,recordDay);
 if(kind==='Projects')bindProject(root,ctx,id,showForm);
 const entry=root.querySelector('#taskEntry');
 if(entry)entry.onsubmit=async event=>{
  event.preventDefault();
  const button=entry.querySelector('button');
  if(button.disabled)return;
  button.disabled=true;
  try{
   const name=entry.elements.namedItem('name').value;
   await transact(t=>updateTask(t,'add',{name},requireRecord(recordDay)));
   await ctx.render();
   document.querySelector('#taskEntry input')?.focus({preventScroll:true});
  }catch(error){button.disabled=false;ctx.toast(error.message)}
 };
 const selected=root.querySelector('.daily-nav .selected');
 if(selected){
  const nav=selected.parentElement;
  if(selected.offsetLeft+selected.offsetWidth>nav.clientWidth)
   nav.scrollLeft=selected.offsetLeft-(nav.clientWidth-selected.offsetWidth)/2;
 }
 root.onclick=async event=>{
  const button=event.target.closest('button');if(!button||button.dataset.action)return;
  const d=button.dataset;
  try{
   if(d.task){
    button.disabled=true;
    await transact(t=>updateTask(t,'toggle',{id:d.task},requireRecord(d.recordDay||recordDay)));
    await ctx.render();
    Array.from(document.querySelectorAll('[data-task]')).find(b=>b.dataset.task===d.task)?.focus({preventScroll:true});
    return;
   }
   if(d.editTask)return editTask(ctx,s.tasks.find(t=>t.id===d.editTask));
   if(d.modify)return editGroup(ctx,s,d.modify,page);
   if(d.restoreGroup){
    if(!confirm('Restore this project and its previously published items? Discontinued habits stay in history.'))return;
    await transact(t=>changeGroup(t,d.restoreGroup,{removed:false}));
    location.hash=href(page,d.restoreGroup);return ctx.render();
   }
   if(d.sortId){
    button.disabled=true;await transact(t=>reorderGroup(t,d.sortId,Number(d.sortStep)));await ctx.render();
    const target=Array.from(document.querySelectorAll('[data-sort-id]')).find(el=>el.dataset.sortId===d.sortId&&el.dataset.sortStep===d.sortStep);
    target?.closest('li')?.scrollIntoView({block:'nearest'});target?.focus({preventScroll:true});return;
   }
   if('new'in d||d.edit)return habitForm(ctx,s,s.habits.find(h=>h.id===d.edit));
   if(d.check){button.disabled=true;await transact(t=>{const h=t.habits.find(row=>row.id===d.check);if(h&&!h.stopped&&!h.archived)toggle(t,h.id,requireRecord(d.day))});return ctx.render()}
   if(d.move){offset=Math.min(0,offset+Number(d.move));return ctx.render()}
   if('group'in d||'childNew'in d){
    const child='childNew'in d;
    return showForm(ctx,'New '+(child?childLabel[kind]:parentLabel[kind]).toLowerCase(),field('name',child?childLabel[kind]:parentLabel[kind])+(kind==='Notes'&&!child?field('domain','Domain'):'')+
     (kind==='Projects'?'<label>Project summary<textarea name="summary" maxlength="650" rows="4"></textarea></label><label class="d-check"><input type="checkbox" name="listed"> Show this project in viewer mode</label>':''),'Create',async values=>{
     let target;
     await transact(t=>{target=resolve(t,kind,child?{parent:groups(t).find(g=>g.id===id)?.parent||id,child:'new',childName:values.name}:{parent:'new',parentName:values.name,domain:values.domain});
      if(kind==='Projects'){
       if(s.groups.some(g=>g.id===target)||isBuiltIn(target))throw Error('That project already exists. Open it to edit sharing.');
       changeGroup(t,target,{listed:!!values.listed,summary:values.summary.trim()});
      }
     });
     location.hash=href(page,target);
    });
   }
   if('upload'in d)return upload(ctx,kind,id);
   if('finish'in d)return await finish(ctx,s,id,button);
   if(d.open){
    const f=ctx.state.files.find(item=>item.id===d.open);
    if(f.url){const url=new URL(f.url);if(['https:','http:'].includes(url.protocol)){if(navigator.userAgent.includes('PortfolioStudioMobile'))location.assign(url.href);else window.open(url.href,'_blank','noopener')};return}
    const blob=await ctx.read(f);
    if(['text/plain','text/csv','text/markdown'].includes(f.type)){ctx.modal(f.name,'<pre style="white-space:pre-wrap">'+esc(await blob.text())+'</pre>');return}
    if(f.type.startsWith('image/')){
     const url=URL.createObjectURL(blob);ctx.modal(f.name,'<img style="max-width:100%" alt="Uploaded image" src="'+url+'">');
     document.querySelector('#modal').addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});return;
    }
    if(f.type.startsWith('video/')){
     const url=URL.createObjectURL(blob);ctx.modal(f.name,'<video controls style="width:100%" src="'+url+'"></video>');
     document.querySelector('#modal').addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});return;
    }
    ctx.modal(f.name,'<div id="reader"><div class="d-head"><button data-prev>Previous</button><output>Opening…</output><button data-next>Next</button></div><canvas style="width:100%"></canvas></div>');
    const {readPdf}=await import('./unit-pdf.js');await readPdf(blob,document.querySelector('#reader'));
   }
  }catch(err){button.disabled=false;ctx.toast(err.message)}
 };
}
