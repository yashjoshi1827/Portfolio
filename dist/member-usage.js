import {call} from './studio-sync.js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dayName=(iso,options={day:'numeric',month:'short'})=>new Date(iso+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',...options});
const plural=n=>n===1?'1 day':n+' days';

export function activityOverview(users){
 const approved=users.filter(u=>u.status==='approved');
 if(!approved.length)return '';
 const shared=approved.filter(u=>u.usage?.week?.length===7);
 const count=key=>shared.filter(u=>u.usage.week[6][key]).length;
 const today=shared[0]?.usage.week[6].date;
 const metric=(value,title)=>'<div><b>'+esc(value)+'</b><span>'+title+'</span></div>';
 const entries=shared.map(u=>{
  const s=u.usage,d=s.week[6],name=esc(u.realName||u.name);
  const last=iso=>iso===today?'Today':iso?dayName(iso):'No record';
  const status=d.used?'Active today':d.signed?'Signed in only':'No use today';
  const week=s.week.map(x=>{
   const desc=!x.covered?'Before sharing':x.used&&x.signed?'Signed in and active':x.used?'Active':x.signed?'Signed in only':'No activity';
   return '<div title="'+dayName(x.date)+' · '+desc+'"><span>'+dayName(x.date,{weekday:'short'}).slice(0,2)+'</span>'+
    '<b>'+Number(x.date.slice(-2))+'</b>'+flag(x,'signed')+flag(x,'used')+'</div>';
  }).join('');
  return '<details class="usage-row" data-used="'+d.used+'"><summary>'+
   '<span class="usage-person"><strong>'+name+'</strong><small>'+esc(u.name&&u.name!==u.realName?u.name+' · ':'')+status+'</small></span>'+
   '<span class="usage-week-count"><b>'+s.active7+'</b> / '+Math.min(7,s.coveredDays)+' days</span>'+
   '<span class="usage-run"><b>'+s.streak+'</b> day'+(s.streak===1?'':'s')+' in a row</span><i aria-hidden="true"></i></summary>'+
   '<div class="usage-breakdown"><div class="usage-week" role="group" aria-label="Seven days ending '+dayName(today)+'">'+
   '<div><span>Last</span><b>7 days</b><span>Sign-in</span><span>Active</span></div>'+week+'</div>'+
   '<div class="usage-totals"><div><b>Days</b><b>7d</b><b>30d</b><b>Streak</b><b>Last</b></div>'+
   '<div><span>Sign-in</span><span>'+s.login7+'</span><span>'+s.login30+'</span><span>'+s.loginStreak+'</span><span>'+last(s.lastLogin)+'</span></div>'+
   '<div><span>Active</span><span>'+s.active7+'</span><span>'+s.active30+'</span><span>'+s.streak+'</span><span>'+last(s.lastActive)+'</span></div></div>'+
   (s.coveredDays<30?'<small>Sharing for '+plural(s.coveredDays)+'. Earlier days are excluded.</small>':'')+'</div></details>';
 }).join('');
 return '<section class="usage-overview" aria-label="Member activity"><div class="usage-title"><h3>Member activity</h3>'+
  (today?'<small>'+dayName(today,{day:'numeric',month:'short',year:'numeric'})+' · IST</small>':'')+'</div>'+
  (shared.length?'<div class="usage-metrics">'+metric(count('signed'),'Signed in today')+metric(count('used'),'Active today')+
   metric(shared.filter(u=>u.usage.active7>0).length,'Active in 7 days')+metric(shared.length+' / '+approved.length,'Sharing usage')+'</div>'+
   '<div class="usage-controls"><span>Open a name for daily details</span><label><input type="checkbox" data-usage-filter> No use today</label></div>'+
   '<div class="usage-rows">'+entries+'</div><p hidden data-usage-empty>All members sharing usage were active today.</p>'+
   '<p class="usage-help">Only members who share appear here. A sign-in counts once a day. An active day requires an interaction inside the workspace. A streak counts consecutive days through today or yesterday. A full missed day ends it.</p>':
   '<p class="usage-help">No members are sharing usage yet. Members can choose to share in Profile &amp; sharing. Private accounts are excluded from activity counts.</p>')+'</section>';
}
function flag(x,key){
 const verb=key==='used'?'active':'signed in';
 const desc=!x.covered?'before sharing':x[key]?verb:'no '+(key==='used'?'activity':'sign-in');
 return '<span class="usage-flag '+(!x.covered?'outside':x[key]?'yes':'no')+'" role="img" aria-label="'+dayName(x.date)+' · '+desc+'">'+
  (!x.covered?'–':x[key]?'✓':'·')+'</span>';
}
export function bindActivityFilter(host){
 const filter=host.querySelector('[data-usage-filter]');
 if(!filter)return;
 filter.onchange=()=>{
  const rows=Array.from(host.querySelectorAll('.usage-row'));
  rows.forEach(row=>{row.hidden=filter.checked&&row.dataset.used==='true'});
  host.querySelector('[data-usage-empty]').hidden=rows.some(row=>!row.hidden);
 };
}

// The choice is private to an approved member session. Viewer mode never mounts it.
export function usageChoice(session,profile=false){
 if(session.status!=='active'||!session.admin||!Object.hasOwn(session,'usageSharing'))return '';
 const on=session.usageSharing===true;
 if(!profile&&session.usageSharing!==null)return '';
 const actions=on?'<button type="button" class="button small" data-sharing="off">Stop sharing and clear history</button>':
  '<button type="button" class="button small" data-sharing="on">Share usage</button>'+
  (session.usageSharing===null?'<button type="button" class="button small" data-sharing="off">Keep private</button>':'');
 return '<section id="usageChoice" class="usage-choice '+(profile?'panel':'container usage-intro')+'">'+
  '<div><strong>'+(on?'Usage sharing is on':profile?'Usage sharing is off':'Share usage with the owner?')+'</strong>'+
  '<p>The owner can see sign-in days, active days and both streaks for check-ins. The summary excludes your work, habits and health data. Sharing is optional. Change it anytime in Profile &amp; sharing. <a href="/privacy.html#sharing" target="_blank" rel="noopener">Privacy</a></p>'+
  '<small role="status"></small></div><div class="actions">'+actions+'</div></section>';
}

let saving=false, reporting=false, retryAfter=0, recordedDay='';
export function bindUsageChoice(session){
 const panel=document.querySelector('#usageChoice');
 if(!panel)return;
 panel.onclick=async event=>{
  const button=event.target.closest('[data-sharing]');
  if(!button||saving)return;
  const enabled=button.dataset.sharing==='on';
  if(!enabled&&session.usageSharing===true&&!confirm('Stop sharing and clear the usage summary in the owner register? Your workspace stays unchanged.'))return;
  saving=true;
  panel.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{
   const result=await call('usage-sharing','POST',{enabled});
   session.usageSharing=result.enabled;
   recordedDay='';retryAfter=0;
   const current=document.querySelector('#usageChoice');
   if(!current)return;
   if(current.classList.contains('usage-intro'))current.remove();
   else{
    current.outerHTML=usageChoice(session,true);
    bindUsageChoice(session);
    document.querySelector('#usageChoice [role=status]').textContent=enabled?'Saved. Sharing starts now.':'Usage is private.';
    document.querySelector('#usageChoice button')?.focus();
   }
  }catch{
   panel.querySelector('[role=status]').textContent='Could not confirm your choice. Check your connection and retry.';
  }finally{
   saving=false;panel.querySelectorAll('button').forEach(b=>b.disabled=false);
  }
 };
}

// No periodic heartbeat. The server determines the day and rejects payload data.
// A visible foreground action is sufficient. Never send the action or its target.
export function observeUsage(session){
 if(session.status!=='active'||!session.admin||!Object.hasOwn(session,'usageSharing'))return;
 const mark=async event=>{
  if(session.usageSharing!==true||saving||reporting||document.hidden||!event.isTrusted||
     !/^#(?:workspace|tools)(?:[/?]|$)/.test(location.hash)||event.target.closest?.('#usageChoice')||
     Date.now()<retryAfter)return;
  const day=new Date(Date.now()+330*60000).toISOString().slice(0,10);
  if(recordedDay===day)return;
  reporting=true;
  try{
   const result=await call('usage-day','POST');
   if(result.enabled)recordedDay=day;
   else session.usageSharing=false;
  }catch{retryAfter=Date.now()+60000}
  finally{reporting=false}
 };
 for(const event of ['click','change','wheel','touchstart']){
  document.addEventListener(event,mark,{passive:true,capture:true});
 }
}
