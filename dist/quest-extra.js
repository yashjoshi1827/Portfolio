import {projects} from './data.js';
import {ic,esc,title,heading} from './quest-view.js';
import {periods,start,end,shift,month,results,fmt,streak} from './quest-model.js';
import {mountBoard} from './motion-board.js';
export const allowed=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches && localStorage.getItem('yash-motion-paused')!=='true';
export function saveFile(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
export function settings(s){
 const archived=s.habits.filter(h=>h.archived);
 return heading('Workspace preferences','Settings','Manage your routines, animation preferences and backups.')+'<div class="stack"><section class="card"><h2>Device storage</h2><p class="note">This tracker saves check-ins in this browser. Export a backup before clearing site data or moving to another device.</p><div class="actions"><button class="secondary" data-a="backup">'+ic('save',16)+' Export backup</button><button class="secondary" data-a="restore">Restore backup</button><input type="file" id="restore-file" accept="application/json,.json" hidden></div></section><section class="card"><h2>Motion</h2><p class="note">Dashboard transitions follow your system’s reduced-motion setting. Full template previews play when you launch them.</p><button class="secondary" data-a="motion-pref">'+(localStorage.getItem('yash-motion-paused')==='true'?'Enable dashboard motion':'Pause dashboard motion')+'</button></section><section class="card"><h2>Archived habits</h2><p class="note">Archiving stops future check-ins and keeps your previous progress. Add a new habit to start another run.</p>'+ (archived.map(h=>'<div class="rank">'+esc(h.name)+'<small>'+esc(h.archived)+'</small></div>').join('')||'<p class="note">No archived habits.</p>')+'</section><section class="card"><h2>Engineering workspace</h2><p class="note">Manage your private project logs, files and publication settings.</p><a class="secondary" href="#workspace">Open owner workspace</a></section></div>';
}
export function notebook(selectedProject=''){
 return heading('Engineering workflow','My notebook','Turn project evidence and habit check-ins into material you can use.')+'<div class="stack"><section class="card"><h2>Notes by section</h2><p class="note">Organize lectures, personal projects and new learning in your private notebook.</p><a class="primary" href="#workspace/notes">Open notebook sections →</a></section><section class="card"><h2>Prepare a project source</h2><p class="note">Pick a portfolio project and download its brief. Add it to Google Notebook with your own lab notes, readings and test results.</p><label class="field">Project<select id="project-pick">'+projects.map(p=>'<option value="'+p.id+'" '+(p.id===selectedProject?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label><div class="actions"><button class="primary" data-a="project-export">'+ic('save',16)+' Download project brief</button><a class="secondary" target="_blank" rel="noopener" href="https://notebooklm.google.com/">Open Google Notebook</a></div></section><section class="card"><div class="kicker">Project case study</div><h2>Turn bench notes into a project update</h2><p class="note">For a line follower, add your wiring notes, sensor readings and PID trial log. Use the cited answer to update the portfolio’s Results and Next steps fields.</p><blockquote>From my trial log, compare sensor calibration, Kp, Ki, Kd, track conditions and observed errors. Cite the trial for each result. List measurements I still need before I can claim an improvement.</blockquote></section><section class="card"><div class="kicker">Weekly review</div><h2>Plan your next seven days</h2><p class="note">Download this week’s completion summary and add it as a source alongside your syllabus. Choose the habits and subjects you want to carry into next week.</p><button class="secondary" data-a="week-export">'+ic('save',16)+' Download weekly review</button><blockquote>Use my check-ins and syllabus to suggest three 25-minute ECE study sessions. Give each session one problem to solve and identify the source section it covers.</blockquote></section><section class="card"><div class="kicker">Website improvements</div><h2>Find friction in the daily workflow</h2><p class="note">Record where you hesitate during a check-in on your phone. Upload those observations with the website README. Use the cited findings as a shortlist for your next edit.</p><blockquote>Trace the steps from opening the site to recording a habit. For each difficulty in my observations, propose one small interface change and a repeatable test.</blockquote></section></div>';
}
export function exportProject(id){
 const p=projects.find(p=>p.id===id);if(!p)return;
 const data=['# '+p.name,p.subtitle,p.summary,'## Components and tools',p.stack,'## Documented work',...p.details.map(x=>'- '+x),'## Evidence to add','Record trial dates, conditions, measured results, limitations and links to your own logs.'];
 saveFile(p.id+'-brief.md',data.join('\n\n'),'text/markdown');
}
export function exportWeek(s,today){
 const last=shift(today,-6),lines=['# Weekly check-in review',last+' to '+today,'## Habits','| Habit | Frequency | Completed | Due |','| --- | --- | ---: | ---: |'];
 for(const h of s.habits){const r=results(h,last,today);if(r.due)lines.push('| '+h.name.replaceAll('|','\\|')+' | '+h.freq+' | '+r.done+' | '+r.due+' |')}
 saveFile('weekly-review-'+today+'.md',lines.join('\n'),'text/markdown');
}
export function weeklyBreakdown(s,u){
 const last=[u.today,shift(month(u.month,1),-1)].sort()[0],rows=[];
 for(let first=u.month;first<=last;){const to=[end('weekly',first),last].sort()[0],r=s.habits.filter(h=>h.freq==='daily').map(h=>results(h,first,to)),done=r.reduce((a,v)=>a+v.done,0),due=r.reduce((a,v)=>a+v.due,0),pct=due?Math.round(100*done/due):0;rows.push('<div class="weekline"><span>'+fmt(first,{day:'numeric',month:'short'})+' – '+fmt(to,{day:'numeric',month:'short'})+'</span><progress max="100" value="'+pct+'"></progress><b>'+done+'/'+due+'</b></div>');first=shift(to,1)}
 const habits=s.habits.filter(h=>h.freq==='daily'&&h.start<=last&&(!h.archived||h.archived>u.month));
 const detail=habits.map(h=>{const r=results(h,u.month,last),ds=Object.entries(h.checks).filter(([k])=>k>=u.month&&k<=last),longest=streak(Object.fromEntries(ds),last).best;return '<tr><th>'+esc(h.name)+'</th><td>'+r.done+'</td><td>'+(h.target||'—')+'</td><td>'+ (h.target?Math.round(r.done*100/h.target)+'%':'—')+'</td><td>'+longest+' d</td></tr>'}).join('');
 return '<section class="card below"><h2>Week by week</h2><p class="note">Daily habits completed out of those scheduled in each week of the selected month.</p>'+rows.join('')+'</section><section class="card below"><h2>Daily habit details</h2><p class="note">Set a monthly target when editing a daily habit. Best streak counts consecutive days within this month.</p><div class="table-pan details"><table><thead><tr><th>Habit</th><th>Check-ins</th><th>Target</th><th>Goal met</th><th>Best streak</th></tr></thead><tbody>'+detail+'</tbody></table></div></section>';
}
export const labPage=()=>heading('Interactive studies','Motion Lab','Explore animation techniques through engineering instruments and runnable templates.')+'<div class="stack"><div id="bench"></div><section class="card"><h2>Anime.js template library</h2><p class="note">Launch one example at a time. Close the preview to stop it.</p><div id="catalog">Loading templates…</div></section></div>';
let catalogPromise;
export async function mountLab(root){
 const cleanup=mountBoard(root.querySelector('#bench'),allowed);
 const target=root.querySelector('#catalog');
 try {
  catalogPromise ||= Promise.all(['sample-catalog','anime-examples','anime-layout-examples'].map(async f=>{const r=await fetch('./quest-assets/'+f+'.json');if(!r.ok)throw Error();return r.json()})).catch(e=>{catalogPromise=null;throw e});
  const [local,originals,layouts]=await catalogPromise;
  if(!target.isConnected)return cleanup;
  const layoutMap={qEqEjNZ:'grid-columns',VYjbVeW:'todo-list',PwzmxwR:'planets',dPXWQyv:'periodic-table',raLmQBN:'nav',OPXmBYv:'code',azZWRXO:'accordion'};
  const pens=[...originals,...layouts], indexed=new Set(local.map(x=>x.codepenId));
  const localItems=local.map(x=>({...x,pen:pens.find(p=>p.id===x.codepenId || (layoutMap[p.id]&&x.path.includes('/auto-layout/'+layoutMap[p.id]+'/')))?.source}));
  const studies={EaZmNWa:'logo',vENeqdN:'compose',pvjEzgz:'magnet',gbOqbVR:'ease',pvoGoxR:'starter'};
  const others=pens.filter(x=>!indexed.has(x.id)&&!layoutMap[x.id]).map(x=>({title:x.title.replace(/^Anime.js /,''),category:'Gallery adaptations',path:'samples/quest-variations/index.html#'+studies[x.id],source:x.source,adapted:true}));
  const catalog=[...localItems,...others];
  target.innerHTML='<label class="field">Example<select id="template">'+[...new Set(catalog.map(x=>x.category))].map(cat=>'<optgroup label="'+esc(cat)+'">'+catalog.map((x,i)=>x.category===cat?'<option value="'+i+'">'+esc(x.title)+'</option>':'').join('')+'</optgroup>').join('')+'</select></label><div class="actions"><button id="play-template" class="primary">'+ic('play',14)+' Run example</button><button class="secondary" id="stop-template" disabled>Stop</button><a class="secondary" id="source-template" target="_blank" rel="noopener">View original</a></div><p class="note" id="template-desc"></p><div id="template-stage"></div>';
  const q=id=>target.querySelector('#'+id),frame=q('template-stage');
  const stop=()=>{frame.replaceChildren();q('stop-template').disabled=true};
  const selected=()=>catalog[Number(q('template').value)];
  const set=()=>{stop();const x=selected();q('source-template').href=x.pen||x.source;q('template-desc').textContent=x.adapted?'Local adaptation · View original opens the author’s CodePen.':'Included on this site · Anime.js 4.5.0.'};
  q('template').onchange=set;q('stop-template').onclick=stop;q('play-template').onclick=()=>{stop();const x=selected(),i=document.createElement('iframe');i.title=x.title;i.referrerPolicy='no-referrer';i.src=x.path;i.setAttribute('allow','fullscreen');frame.append(i);q('stop-template').disabled=false};set();
 }catch{if(target.isConnected)target.textContent='The template list could not load. Reopen Motion Lab to retry.'}
 return cleanup;
}
