import {animate,stagger,spring} from './vendor/anime.esm.min.js';
import {categories,periods,points,key,shift,month,checked,toggle,validate,validDate,transact,record} from './quest-model.js';
import {shell,todayView,gridView,insightView,ic,esc,title} from './quest-view.js';
import {allowed,settings,notebook,labPage,mountLab,exportProject,exportWeek,saveFile,weeklyBreakdown} from './quest-extra.js';
const ui={today:key(),month:month(key()),tab:'daily',grid:'daily',span:7};
export function mountQuest(host,page,selectedProject) {
  const root=host.attachShadow({mode:'open'});
  root.innerHTML='<link rel="stylesheet" href="./quest.css"><link rel="stylesheet" href="./motion-board.css"><div id="shell"></div><dialog id="editor" aria-labelledby="dialog-title"></dialog><div id="notice" role="status" aria-live="polite"></div>';
  const $=selector=>root.querySelector(selector);
  const listeners=new AbortController();
  const {signal}=listeners;
  let scrollObserver;
  let data,dispose=null,generation=0,playing=[],timer,returnFocus=null,working=false;
  const channel='BroadcastChannel' in window?new BroadcastChannel('signal-quest-update'):null;
  function notify(msg){if(signal.aborted)return;$('#notice').textContent=msg;clearTimeout(timer);timer=setTimeout(()=>$('#notice').textContent='',3400)}
  function dialog(name,contents){const d=$('#editor');if(!d.open)returnFocus=root.activeElement;d.innerHTML='<div class="cardtop"><h2 id="dialog-title">'+esc(name)+'</h2><button type="button" class="icon" data-a="close" aria-label="Close dialog">'+ic('close')+'</button></div>'+contents;if(!d.open)d.showModal()}
  function close(){if($('#editor').open)$('#editor').close();if(returnFocus?.isConnected)returnFocus.focus();returnFocus=null}
  function stop(){scrollObserver?.disconnect();for(const a of playing)a.cancel();playing=[];dispose?.();dispose=null}
  function enter(){if(!allowed())return;const elements=root.querySelectorAll('#main>.heading,#main>.hero,.metric,#main .split>.card');if(elements.length)playing.push(animate(elements,{opacity:[.6,1],y:[7,0],duration:360,delay:stagger(35),ease:'out(3)'}))}
  function restoreFocus(attr,val,other){const nodes=root.querySelectorAll('['+attr+']');const next=[...nodes].find(el=>el.getAttribute(attr)===val&&(!other||el.dataset.date===other));next?.focus({preventScroll:true})}
  function draw(transition=false){
   if(signal.aborted)return;
   stop();const n=++generation;
   const views={today:todayView,grid:gridView,insights:(s,u)=>insightView(s,u)+weeklyBreakdown(s,u),settings,notebook:()=>notebook(selectedProject),motion:labPage};
   $('#shell').innerHTML=shell(page,ui.today);$('#main').innerHTML=views[page](data,ui);
   if(transition)enter();
   scrollObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;if(allowed())playing.push(animate(entry.target,{opacity:[.5,1],y:[10,0],duration:360,ease:'out(3)'}));scrollObserver.unobserve(entry.target)}});
   root.querySelectorAll('.card,.quest-row,.metric').forEach(el=>scrollObserver.observe(el));
   if(page==='motion')mountLab($('#main')).then(fn=>{if(n===generation)dispose=fn;else fn?.()}).catch(()=>notify('The instrument could not start.'));
  }
  async function edit(change){data=await transact(change);if(!signal.aborted)channel?.postMessage('changed')}
  function habitEditor(id=''){
   const h=data.habits.find(h=>h.id===id),f=h?.freq||(page==='grid'?ui.grid:ui.tab),has=!!h&&Object.keys(h.checks).length>0;
   const opts=(items,v)=>items.map(s=>'<option value="'+s+'" '+(s===v?'selected':'')+'>'+title(s)+'</option>').join('');
   dialog(h?'Edit habit':'Add a habit','<form id="habit-form" data-id="'+id+'"><label class="field">Habit name<input autofocus name="name" maxlength="80" required placeholder="e.g. Solve one circuit problem" value="'+esc(h?.name||'')+'"></label><div class="form-pair"><label class="field">Frequency<select name="freq" '+(has?'disabled':'')+'>'+opts(periods,f)+'</select></label><label class="field">Category<select name="category">'+opts(categories,h?.category||'Learning')+'</select></label></div><label class="field" id="target-field" '+(f==='daily'?'':'hidden')+'>Monthly target (optional)<input type="number" name="target" min="1" max="31" step="1" placeholder="Days per month" value="'+(h?.target||'')+'"></label><label class="field">Start date<input type="date" name="start" value="'+(h?.start||ui.today)+'" max="'+ui.today+'" required '+(has?'disabled':'')+'></label>'+(has?'<p class="note">Frequency and start date are fixed once you have check-ins. Archive this habit to start a different schedule.</p>':'')+'<div class="actions">'+(h&&!h.archived?'<button type="button" class="danger" data-archive="'+id+'">Archive habit</button>':'')+'<button class="primary" type="submit">Save habit</button></div></form>');
  }
  function celebrate(id,earned){
   if(!allowed())return;
   const row=root.querySelector('[data-toggle="'+CSS.escape(id)+'"]')?.closest('.quest-row');if(row){const g=row.querySelector('.glyph');playing.push(animate(g,{scale:[.8,1],ease:spring({stiffness:240,damping:14}),duration:350}))}
   const bar=$('.track i');if(bar&&earned){const xp=record(data).xp%100,old=(record(data).xp-earned)%100;playing.push(animate(bar,{width:[(old<=xp?old:0)+'%',xp+'%'],duration:500,ease:'out(3)'}))}
  }
  root.addEventListener('click',async e=>{
   const el=e.target.closest('button');if(!el)return;const d=el.dataset;
   if(d.a==='close'){close();return}
   if(working||!data)return;
   try{
    if(d.toggle){working=true;const h=data.habits.find(h=>h.id===d.toggle);await edit(s=>toggle(s,d.toggle,d.date,key()));const on=!!checked(data.habits.find(h=>h.id===d.toggle),d.date);draw();celebrate(d.toggle,on?points[h.freq]:0);restoreFocus('data-toggle',d.toggle,d.date);notify(on?'Quest complete · +'+points[h.freq]+' XP':'Check-in undone');return}
    if(d.tab||d.grid||d.month){if(d.tab)ui.tab=d.tab;if(d.grid)ui.grid=d.grid;if(d.month)ui.month=month(ui.month,Number(d.month));draw();if(d.tab)restoreFocus('data-tab',d.tab);if(d.grid)restoreFocus('data-grid',d.grid);if(d.month)restoreFocus('data-month',d.month);return}
    if(d.edit||d.a==='new'){habitEditor(d.edit);return}
    if(d.archive){dialog('Archive habit?','<p>Your history and XP will be kept. This habit will leave the quest log.</p><div class="actions"><button class="secondary" data-a="close">Cancel</button><button class="primary" data-confirm-archive="'+d.archive+'">Archive habit</button></div>');return}
    if(d.confirmArchive){working=true;await edit(s=>{const h=s.habits.find(h=>h.id===d.confirmArchive);if(h)h.archived=Object.values(h.checks).includes(key())?shift(key(),1):key()});close();draw();notify('Habit archived');return}
    if(d.a==='backup')saveFile('signal-quest-'+key()+'.json',JSON.stringify(data,null,2),'application/json');
    if(d.a==='restore')$('#restore-file').click();
    if(d.a==='motion-pref'){document.querySelector('[data-motion-toggle]')?.click();notify('Motion preference saved')}
    if(d.a==='project-export')exportProject($('#project-pick').value);
    if(d.a==='week-export')exportWeek(data,key());
   }catch(error){notify(error.message)}finally{working=false}
  },{signal});
  root.addEventListener('submit',async e=>{
   const form=e.target;if(!['habit-form','restore-form'].includes(form.id))return;e.preventDefault();if(working)return;working=true;
   try{
    if(form.id==='restore-form'){const replacement=pendingBackup;if(!replacement)throw Error('Choose a backup first.');await edit(s=>{s.habits=replacement.habits;if(replacement.sections)s.sections=replacement.sections});pendingBackup=null;notify('Backup restored')}
    else{const fd=new FormData(form),id=form.dataset.id,name=String(fd.get('name')).trim(),today=key();
     if(!name)throw Error('Enter a habit name.');
     await edit(s=>{const existing=s.habits.find(h=>h.id===id);
      if(id&&!existing)throw Error('This habit no longer exists.');
      const fixed=existing&&Object.keys(existing.checks).length, f=fixed?existing.freq:fd.get('freq'),first=fixed?existing.start:fd.get('start'),category=fd.get('category');
      if(!validDate(first)||first>today||!periods.includes(f)||!categories.includes(category))throw Error('Check your date and frequency.');
      if(s.habits.some(h=>h.id!==id&&!h.archived&&h.freq===f&&h.name.toLowerCase()===name.toLowerCase()))throw Error('A habit with this name already exists for that frequency.');
      const target=f==='daily'&&fd.get('target')?Number(fd.get('target')):null;
      if(target!==null&&(!Number.isInteger(target)||target<1||target>31))throw Error('Enter a monthly target between 1 and 31.');
      const h=existing||{id:crypto.randomUUID(),archived:'',checks:{}};Object.assign(h,{name,category,freq:f,start:first});if(target)h.target=target;else delete h.target;if(!existing)s.habits.push(h);
      if(page==='grid')ui.grid=f;else ui.tab=f;
     });notify('Habit saved')}
    close();draw();
   }catch(e){let msg=$('#editor .error');if(!msg){msg=document.createElement('p');msg.className='error';msg.setAttribute('role','alert');form.append(msg)}msg.textContent=e.message}finally{working=false}
  },{signal});
  let pendingBackup;
  root.addEventListener('change',async e=>{
   if(e.target.name==='freq'&&e.target.closest('#habit-form')){$('#target-field').hidden=e.target.value!=='daily';return}
   if(e.target.id==='range'){ui.span=Number(e.target.value);draw();$('#range')?.focus();return}
   if(e.target.id==='restore-file'&&e.target.files.length){try{const f=e.target.files[0];if(f.size>8000000)throw Error('Choose a backup smaller than 8 MB.');pendingBackup=validate(JSON.parse(await f.text()));dialog('Restore this backup?','<form id="restore-form"><p>Replace this browser’s tracker with '+pendingBackup.habits.length+' habits from your backup?</p><div class="actions"><button type="button" class="secondary" data-a="close">Cancel</button><button class="primary">Restore backup</button></div></form>')}catch(error){notify(error.message)}e.target.value=''}
  },{signal});
  async function refresh(){if(signal.aborted||document.hidden||$('#editor').open||working||!page)return;const today=key(),roll=ui.today!==today;const fresh=await transact();if(roll&&ui.month===month(ui.today))ui.month=month(today);ui.today=today;const changed=JSON.stringify(fresh)!==JSON.stringify(data);data=fresh;if(roll||changed)draw()}
  channel?.addEventListener('message',()=>refresh().catch(e=>notify(e.message)),{signal});
  document.addEventListener('visibilitychange',()=>refresh().catch(e=>notify(e.message)),{signal});
  const clock=setInterval(()=>{if(key()!==ui.today)refresh().catch(e=>notify(e.message))},60000);
  document.addEventListener('motionchange',()=>{if(data)draw()},{signal});
  if(ui.month===month(ui.today)) ui.month=month(key());
  ui.today=key();
  async function loadTracker(){
   try{
    data=await transact();
    if(!signal.aborted)draw(true);
   }catch{
    if(!signal.aborted)$('#shell').innerHTML='<section class="card"><h1>Device storage unavailable</h1><p>Allow site storage in this browser to save your habits.</p><a class="secondary" href="#home">Back to portfolio</a></section>';
   }
  }
  loadTracker();
  return () => {listeners.abort();++generation;stop();clearTimeout(timer);clearInterval(clock);channel?.close();};
}
