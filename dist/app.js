import {usageChoice,bindUsageChoice,observeUsage} from './member-usage.js';
import {initialSession,initialPublic} from './startup.js';
import {projectExhibits} from './project-panel.js';
import {confirmGoogle,credentials,bindCredentials,requestPage,bindRequest,sharePanel,bindShare,registerPanel,bindRegister,noteLibrary,personalHome} from './workspace-sharing.js';
import {selectAccount,waiting,flushWorkspace} from './studio-sync.js';
import {usePersonalDiary} from './quest-model.js';
import {groups} from './filing.js';
import {cleanProfile,safeType,profileFields,uploadedNote} from './presentation.js';
import {icon,silicon,shortcuts} from './design.js';
import {installMotion} from './transitions.js';
import {attachment,call,startSync,syncNow,reloadDrive,changed,applying,syncStatus} from './studio-sync.js';
import {paths} from './data.js';
import {mountDaily} from './daily.js';
import {drivePanel,driveAction,mountDrive,scheduleDrive} from './drive.js';
import {transact as trackerTransaction,award} from './quest-model.js';
import {toolPage,toolsMenu,canonical,collections,workspaceMenu} from './tool-routes.js';
import {profile,projects,skills,leadership} from './data.js';

import {loadGithub} from './github.js';
import {siteConfig} from './config.js';
import {configured,client,ownerSession,login,logout,publicContent,fetchBlob,syncCloud} from './cloud.js';
import {cleanRecord,fromRemote} from './sync-core.js';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=s=>s?new Date(s).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'';
const bytes=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
const button=(label,action,cls='',attrs='')=>`<button class="button ${cls}" data-action="${action}" ${attrs}>${label}</button>`;
const tags=a=>`<div class="tags">${a.map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div>`;
const pill=(s,c='')=>`<span class="status-pill ${c}">${esc(s)}</span>`;
const composeActions={
 'A place for the process':['journal','new-log'],'A timeline of the work':['journal','new-log'],
 'The notebook is ready':['writing','new-note'],'No announcements yet':['announcements','new-announcement'],
 'Start your engineering journal':['journal','new-log'],'No updates for this project yet':['journal','new-log'],
 'A notebook for your engineering work':['writing','new-note'],'Keep the evidence with the work':['files','add-files'],
 'What do you want to work toward?':['goals','new-goal'],'Share what is coming next':['announcements','new-announcement']
};
function addIcon(title){
 const target=composeActions[title];if(!user||!target)return '';
 const label=({journal:'Add project update',writing:'Add note',files:'Add file',goals:'Add goal',announcements:'Add announcement'})[target[0]];
 return '<button class="button empty-icon" data-compose="'+target[0]+'" data-command="'+target[1]+'" aria-label="'+label+'" title="'+label+'">+</button>';
}
const empty=(title,text,action='')=>`<div class="empty">${addIcon(title)}<h3>${title}</h3><p>${text}</p>${action}</div>`;
const fields=['objective','work','results','problems','next'];
const labels={objective:'Objective',work:'Work done',results:'Results',problems:'Problems',next:'Next steps'};
let db,state={logs:[],notes:[],files:[],goals:[],announcements:[]},route='',filter='All',search='',editorMode='visual',recorder=null,stream=null,recordChunks=[],recordProject=null,recordStarted=0,recordTimer=null,urls=[],storageError=false;
let user=null,syncing=false,syncTimer=null,syncMessage='Not synced yet';
let deployedContent={logs:[],notes:[],announcements:[]};
function publicRecords(store){return deployedContent[store]||[];}
const schema=['logs','notes','files','goals','announcements','blobs'];
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),4200);}
function dbOpen(name='yash-engineering-preview'){return new Promise((resolve,reject)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>schema.forEach(s=>r.result.createObjectStore(s,{keyPath:'id'}));r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function tx(store,method,value){
 if(memberRecords){
  const rows=memberRecords[store];
  if(method==='getAll')return Promise.resolve(structuredClone([...rows.values()]));
  if(method==='get')return Promise.resolve(structuredClone(rows.get(value)));
  if(method==='delete')rows.delete(value);else rows.set(value.id,structuredClone(value));
  return Promise.resolve();
 }
 return new Promise((resolve,reject)=>{if(!db)return reject(new Error('Device storage is unavailable.'));const t=db.transaction(store,method==='get'||method==='getAll'?'readonly':'readwrite');const r=t.objectStore(store)[method](value);t.oncomplete=()=>resolve(r.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||new Error('Storage transaction cancelled'));});}
async function load(){await Promise.all(Object.keys(state).map(async k=>state[k]=(await tx(k,'getAll')).filter(x=>!x._deleted)));}
async function persist(store,value){if(!user)throw new Error('Sign in to your workspace first.');value={...value,_dirty:true,_operation:crypto.randomUUID(),_syncError:null};const isNew=!state[store].some(item=>item.id===value.id);
 await tx(store,'put',value);await load();
 if(isNew&&value.project&&['files','logs','notes'].includes(store))await trackerTransaction(s=>award(s,'Projects',value.project));
 else queueSync();}
let ownerList=projects;
let booting=true,guestFrame=null;
let sessionInfo={},viewerToken=null,viewerError='',expiryTimer,viewDeadline=0,reviewList=[],memberRecords;
const personal=()=>!!(deployedContent.personal||sessionInfo.status==='active');
const waterline=()=>{
 const name=deployedContent.watermark||sessionInfo.watermark;
 return name?'<div class="brand-watermark" aria-label="Site creator">'+esc(name)+'</div>':'';
};
function viewerQuery(){
 if(viewerToken!==null)return '&view='+encodeURIComponent(viewerToken);
 return sessionInfo.status==='active'?'&mine=1':'';
}
function viewerURL(action,id){
 return '/api/portfolio?action='+action+'&id='+encodeURIComponent(id)+viewerQuery();
}
function reviewStatus(id,kind){
 return reviewList.find(r=>r.id===id&&r.kind===kind)?.status;
}
function noteButtons(f){
 const status=reviewStatus(f.id,'file');
 const label=ownerBrowser?'Verify & share':'Submit for review';
 const attrs='data-id="'+esc(f.id)+'"';
 return (status?'<small class="note-status">'+esc(status)+'</small>':'')+
  (status!=='pending'?button(status==='approved'?'Review updated file':label,'request-note','small',attrs):'')+
  (status?button('Withdraw','withdraw-note','small quiet',attrs):'');
}
function registerLink(){
 const match=ownerList.find(g=>g.name.trim().toLowerCase()==='personal workspace webapp');
 return match?'#workspace/projects?group='+encodeURIComponent(match.id):'#workspace/register';
}

function portfolioList(){
 const published=deployedContent.projectCatalog;
 if(!Array.isArray(published))return personal()?[]:projects;
 return published.filter(p=>/^[\w-]{1,90}$/.test(p.id)).map(({id,name,summary})=>{
  const original=!personal()&&projects.find(p=>p.id===id);
  if(original)return {...original,name,summary:summary??original.summary};
  return {id,name,summary,category:'Independent',type:'Project',period:'Project journal',tags:[],stack:'',details:[],art:'circuit',custom:true};
 });
}
const projectName=id=>(user?ownerList:portfolioList()).find(p=>p.id===id)?.name||'General';
const optionProjects=(id='')=>`<option value="">General / no project</option>${ownerList.map(p=>`<option value="${p.id}" ${p.id===id?'selected':''}>${esc(p.name)}</option>`).join('')}`;
const head=(eyebrow,title,desc='')=>`<div class="page-heading"><div class="eyebrow">${eyebrow}</div><h1>${title}</h1>${desc?`<p>${desc}</p>`:''}</div>`;
function art(type='maze',id='art'){let body='';if(type==='maze')body=`<g stroke="#346183" stroke-width="2" fill="none"><path d="M55 50h260v170H55z M55 90h40v90h40v-50h45v90 M95 50v40h85v40h50v-40h40v90h45 M135 50v40 M55 130h40 M55 180h40 M135 180h45 M230 130v90 M270 50v40 M270 180v40 M180 50v40"/></g><path d="M75 205v-90h40v-45h40v40h46v42h50v47h44" fill="none" stroke="#5fe6ff" stroke-width="2" stroke-dasharray="5 5" opacity=".8"/><circle cx="75" cy="205" r="4" fill="#5fe6ff"/><g transform="translate(272 185)"><rect x="-8" y="-9" width="45" height="25" rx="5" fill="#142a24" stroke="#5fe6ff"/><rect x="-4" y="-14" width="10" height="7" rx="2" fill="#5fe6ff"/><rect x="-4" y="14" width="10" height="7" rx="2" fill="#5fe6ff"/><circle cx="27" cy="3" r="4" fill="#5fe6ff"/><path d="M38-15q28 20 0 40 M47-23q38 29 0 57" stroke="#5fe6ff" opacity=".4" fill="none"/></g>`;
else if(type==='wave')body=`<path d="M30 150h320 M55 35v195" stroke="#36577d" stroke-width="1"/><path d="M30 150C50 150 55 75 75 75S100 225 122 225S150 75 174 75S200 225 225 225S250 75 275 75S300 225 325 225S344 130 352 130" fill="none" stroke="#5fe6ff" stroke-width="2"/><path d="M30 150c30-80 55 80 85 0s55 80 85 0s55 80 85 0s40 70 68 0" fill="none" stroke="#66a5a5" stroke-width="1.5" opacity=".45"/>`;
else if(type==='line')body=`<path d="M50 205V95q0-50 60-50h120q80 0 80 70t-80 65h-80q-35 0-35 40" stroke="#3d637f" stroke-width="23" fill="none"/><path d="M50 205V95q0-50 60-50h120q80 0 80 70t-80 65h-80q-35 0-35 40" stroke="#5fe6ff" stroke-width="1.5" stroke-dasharray="6 6" fill="none"/><g transform="translate(208 22)"><rect width="50" height="46" rx="7" fill="#18352a" stroke="#5fe6ff"/><rect x="-6" y="5" width="9" height="14" rx="2" fill="#5fe6ff"/><rect x="-6" y="28" width="9" height="14" rx="2" fill="#5fe6ff"/><rect x="44" y="5" width="9" height="14" rx="2" fill="#5fe6ff"/><rect x="44" y="28" width="9" height="14" rx="2" fill="#5fe6ff"/><path d="M18 15l17 8-17 8z" fill="#5fe6ff"/></g>`;
else if(type==='code')body=`<rect x="50" y="45" width="280" height="185" rx="9" fill="#0b1429" stroke="#46709a"/><path d="M50 76h280" stroke="#46709a"/><g fill="#7596cc"><circle cx="68" cy="61" r="3"/><circle cx="80" cy="61" r="3"/><circle cx="92" cy="61" r="3"/></g><path d="M95 110h80 M110 134h130 M110 156h100 M95 182h65" stroke="#5fe6ff" stroke-width="3"/><path d="M253 169l-10 10 10 10 M281 169l10 10-10 10 M270 164l-7 29" stroke="#83bcb1" fill="none" stroke-width="2"/>`;
else if(type==='map')body=`<g fill="none" stroke="#38567a"><circle cx="188" cy="143" r="98"/><circle cx="188" cy="143" r="68"/><circle cx="188" cy="143" r="35"/><path d="M188 32v220 M77 143h222"/></g><path d="M85 200l35-60 40 14 35-74 50 30 30-35" stroke="#5fe6ff" stroke-width="2" fill="none"/><g fill="#5fe6ff"><circle cx="85" cy="200" r="4"/><circle cx="120" cy="140" r="4"/><circle cx="160" cy="154" r="4"/><circle cx="195" cy="80" r="4"/><circle cx="245" cy="110" r="4"/></g>`;
else body=`<g fill="none" stroke="#4675a0" stroke-width="2"><rect x="130" y="83" width="118" height="104" rx="8"/><path d="M40 75h55v35h35 M248 110h45V60h40 M40 195h55v-35h35 M248 160h50v55h40 M165 83V45 M208 83V45 M165 187v47 M208 187v47"/></g><rect x="157" y="105" width="62" height="59" rx="3" fill="#1c3756" stroke="#5fe6ff"/><text x="187" y="139" text-anchor="middle" fill="#5fe6ff" font-size="11" font-family="monospace">ESP32</text><g fill="#5fe6ff"><circle cx="40" cy="75" r="4"/><circle cx="333" cy="60" r="4"/><circle cx="40" cy="195" r="4"/><circle cx="338" cy="215" r="4"/></g>`;
return `<svg class="art-svg" aria-label="Concept illustration" role="img" viewBox="0 0 380 270"><defs><pattern id="g-${id}" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="#77beff" opacity=".2"/></pattern></defs><rect width="380" height="270" fill="url(#g-${id})"/>${body}</svg>`;}
function card(p){return `<a class="project-card" href="#project/${p.id}"><div class="card-art">${art(p.art,p.id)}</div><div class="card-content"><div class="card-meta"><span>${esc(p.category)}</span><span>${esc(p.period)}</span></div><h3>${esc(p.name)} ${icon('arrow',17)}</h3><p>${esc(p.summary)}</p>${tags(p.tags)}</div></a>`;}
function nav(workspace=false){
 const path=canonical(location.hash.slice(1).split('?')[0]||'home');
 const publicLinks=[['home','Overview'],['projects','Projects'],['notes','Notes'],['articles','Articles'],['updates','Updates'],['gallery','Gallery']];
 const workspaceLinks=workspaceMenu.map(([k,name])=>[k?'workspace/'+k:'workspace',name]);
 const person=identity();
 const links=!user?publicLinks:[['home','Overview'],...collections.map(([key,name])=>['workspace/'+key,name]),['updates','Updates'],['gallery','Gallery'],['tools/today','Productivity']];
 const active=toolPage(path)?'tools/today':path.startsWith('project/')?'projects':path;
 const list=(items,current)=>items.map(([key,name])=>`<a href="#${key}" ${current===key?'class="active" aria-current="page"':''}>${name}</a>`).join('');
 const group=(label,items)=>`<section><h2>${label}</h2>${list(items,path)}</section>`;
 return `${waterline()}${preview?'<div class="viewer-strip">Viewer preview <a href="/#workspace">Return to workspace ↗</a></div>':''}<header class="topbar"><div class="container nav"><a class="brand" href="${user?'#workspace/profile':'#home'}" title="${user?'Edit public profile':'Home'}"><img class="workspace-logo" src="./icon-192.png" width="34" height="34" alt=""><b>${esc(person.name)}</b></a>
 <nav id="primary" class="navlinks" aria-label="Main navigation">${list(links,active)}</nav>
 <div class="nav-actions"><a class="button quiet account" href="#workspace" ${workspace?'aria-current="page"':''}>${icon('workspace',16)}${user?'Workspace':'Sign in'}</a>
 <button type="button" data-theme-switch aria-label="Switch theme">${icon('sun',20)}${icon('moon',19)}</button>
 <button type="button" id="toggle-nav" aria-label="All sections" title="All sections" aria-expanded="false" aria-controls="all-sections">${icon('menu',21)}</button></div>
 <nav id="all-sections" aria-label="All sections" hidden><div>${group('Personal Workspace',publicLinks)}${user?viewerToggle()+group('Productivity',toolsMenu.map(([k,t])=>['tools/'+k,t])):''}</div>
 ${user?group('Workspace',workspaceLinks.slice(0,6))+group('Manage',workspaceLinks.slice(6)):''}</nav></div>
 <div class="reading-progress" aria-hidden="true"></div></header>${user&&!preview&&path!=='workspace/profile'?usageChoice(sessionInfo):''}`;
}
function mobileLink(){
 const agent=navigator.userAgent||'';
 if(!/Android/i.test(agent)||agent.includes('PortfolioStudioMobile'))return '';
 const view=encodeURIComponent((location.hash.slice(1)||'home').split('?')[0]);
 const host='yashjoshiportfolio-zeta.vercel.app',fallback=encodeURIComponent('https://'+host+'/downloads/Personal-Workspace.apk');
 return '<a href="intent://'+host+'/mobile/open?view='+view+'#Intent;scheme=https;package=dev.yash.personalworkspace;S.browser_fallback_url='+fallback+';end">Open in Android app ↗</a>';
}
const foot=()=>{
 const person=identity();
 const github=person.githubUser?'<a href="https://github.com/'+esc(person.githubUser)+'">GitHub '+icon('arrow',14)+'</a>':'';
 const label=person.name==='Personal Workspace'?'Personal Workspace':esc(person.name)+' · Personal Workspace';
 return '<footer class="container foot"><span>'+label+'</span><a href="/privacy.html">Privacy Policy</a><a href="/terms.html">Terms of Service</a>'+
  (personal()?'':mobileLink()+'<a href="./downloads/Personal-Workspace.apk" download>Android app ↓</a>')+github+(user?button('Sign out','studio-signout','quiet'):'')+'</footer>';
};
function home(){
 const portfolio=portfolioList();
 const p=identity(),parts=p.name.split(/\s+/),first=parts.shift();
 if(personal())return personalHome(p,portfolio,portfolio.slice(0,3).map(card).join(''),user?shortcuts():'');
 const groups=p.skillsText.split('\n').map(line=>line.split(',').map(x=>x.trim()).filter(Boolean)).filter(x=>x.length);
 return `<div class="container"><section class="intro"><div class="intro-text"><div class="eyebrow">${esc(p.headline)}</div><h1><a href="${user?'#workspace/profile':'#home'}">${esc(first)} <span>${esc(parts.join(' '))}</span></a></h1><p>${esc(p.summary)}</p><div class="actions"><a class="button primary" href="${user?'#tools/today':'#gallery'}">${user?'Open habits':'View gallery'} ${icon('right')}</a>${button('Print résumé','print','quiet')}</div></div>${p.photo?'<div class="hero-photo"><img src="'+esc(p.photo)+'" alt="'+esc(p.name)+'"></div>':silicon()}</section>${user?shortcuts():'<div class="quick public-links">'+[['projects','Projects'],['notes','Notes'],['articles','Articles'],['gallery','Gallery'],['updates','Updates']].map(([k,label])=>'<a href="#'+k+'">'+label+icon('arrow',16)+'</a>').join('')+'</div>'}${!user&&!viewerToken?'<div class="workspace-intro"><div><strong>Personal Workspace</strong><p>Organize projects, notes and daily tasks in your Google Drive. Share selected work with a 12-hour viewer link.</p></div><div class="actions"><a class="text-link" href="#workspace">Request access</a><a class="text-link" href="/privacy.html">Privacy Policy</a></div></div>':''}<section class="skill-deck"><div class="eyebrow">Engineering toolkit</div><h2>Technical skills</h2><div class="skill-grid">${groups.map(([name,...tools])=>`<article><h3>${esc(name)}</h3>${tags(tools)}</article>`).join('')}</div></section><section class="section"><div class="section-head"><div><div class="eyebrow">01 / Selected work</div><h2>Featured projects</h2><p>Hardware, algorithms and the lessons in between.</p></div><a class="text-link" href="#projects">All ${portfolio.length} entries ${icon('arrow',15)}</a></div><div class="grid3">${portfolio.slice(0,3).map(card).join('')}</div></section><section class="section"><div class="section-head"><div><div class="eyebrow">02 / Foundation</div><h2>Academic record</h2></div></div><div class="two-col"><div class="panel"><div class="panel-label">Education</div><div class="education-top"><div><h3>${esc(p.degree)}</h3><p>${esc(p.college)}<br>${esc(p.location)}</p></div><div class="metric"><strong>${esc(p.cgpa)}</strong><small>CGPA / 10 · ${esc(p.asOf)}</small></div></div><div class="semester-row">${profile.semesters.map(x=>`<div><small>${x[0]}</small><strong>${x[1]}</strong></div>`).join('')}</div><details class="subject-list"><summary>Core subject highlights</summary><table><thead><tr><th>Subject</th><th>Grade</th><th>Marks</th></tr></thead><tbody>${profile.subjects.map(x=>`<tr>${x.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></details></div><div class="panel"><div class="panel-label">Semester IV · June 2026</div><h3>755 / 1025 marks</h3><p>22 credits earned this semester · 91 cumulative credits · Pass</p></div></div></section><section class="section"><div class="section-head"><div><div class="eyebrow">03 / Project résumé</div><h2>A closer look at the work</h2><p>Technical details and tools used in each project.</p></div></div><div class="resume-list">${portfolio.map(p=>`<article class="resume-entry"><small>${esc(p.period)} · ${esc(p.type.toUpperCase())}</small><h3 style="margin-top:11px"><a href="#project/${p.id}">${esc(p.name)} ${icon('arrow',15)}</a></h3><p>${esc(p.stack)}</p><ul class="bullets">${p.details.map(d=>`<li>${esc(d)}</li>`).join('')}</ul></article>`).join('')}</div></section><section class="section two-col"><div><div class="eyebrow">04 / Community</div><h2>Learning, then sharing.</h2><p>Core member & contributor · EtHOS, GBPIET<br><small>2023–Present</small></p><ul class="bullets">${leadership.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div><div><div class="eyebrow">05 / Interests</div><h2>What I want to explore</h2><p>Areas of interest that connect my electronics background with future work.</p>${tags(p.interests.split(',').map(v=>v.trim()).filter(Boolean))}<div class="spacer panel"><h3>Research & future goals</h3><p>${esc(p.goals)}</p><a class="text-link" href="#updates">See published updates ${icon('arrow',15)}</a></div></div></section><section class="section no-print"><div class="section-head"><div><div class="eyebrow">06 / Development</div><h2>Code & recent activity</h2></div>${pill('Public GitHub · on demand','gray')}</div><div class="panel two-col"><div><h3>@${esc(p.githubUser)}</h3><p>Explore my repositories and recent public work on GitHub.</p><a class="button quiet" href="https://github.com/${identity().githubUser}" target="_blank" rel="noopener noreferrer">Open GitHub profile ${icon('arrow',15)}</a></div><div><p>Load public repositories and their latest commits directly from GitHub. Your private repositories are never requested.</p>${button('Refresh public activity ↻','github-refresh','quiet')}<div id="githubResults" aria-live="polite"></div></div></div></section></div>`;}
function projectPage(id){const p=portfolioList().find(p=>p.id===id);if(!p)return head('404','Project not found','Choose an entry from the projects page.');const logs=publicRecords('logs').filter(x=>x.published.project===id).sort((a,b)=>b.updated.localeCompare(a.updated));return `<div class="container"><div class="page-heading"><a class="back" href="#projects">← All projects</a></div><section class="project-detail-header"><div><div class="eyebrow">${esc(p.category)} / ${esc(p.period)}</div><h1>${esc(p.name)}</h1><p>${esc(p.summary)}</p>${tags(p.tags)}</div><div class="hero-art">${art(p.art,'detail')}</div></section>${p.custom?`<div class="actions"><a class="button" href="#gallery">Gallery</a>${user?'<a class="button" href="#workspace/projects?group='+p.id+'">Project files</a>':''}</div>`:`<section class="signal-path">
<div class="eyebrow">System architecture</div><h2>Signal &amp; data flow</h2><ol>${paths[id].map((stage,i)=>`<li><small>${['INPUT','PROCESS','OUTPUT'][i]}</small><strong>${esc(stage)}</strong></li>`).join('')}</ol></section><div class="two-col"><div class="panel"><h3>Work & contribution</h3><ul class="bullets">${p.details.map(d=>`<li>${esc(d)}</li>`).join('')}</ul></div><div class="panel"><h3>Technical stack</h3><p>${esc(p.stack)}</p><h3 style="margin-top:25px">Reports & repository</h3><p>Shared files appear below, grouped by project section.</p><a class="text-link" href="https://github.com/${identity().githubUser}" target="_blank" rel="noopener noreferrer">Browse GitHub profile ↗</a> ${user?`<a class="button small" href="#workspace/projects?group=${p.id}">Open project files</a>`:'<a class="button small" href="#gallery">Gallery</a>'}</div></div>`}${deployedContent.gallery?.length?projectExhibits(id,deployedContent.gallery,viewerURL):''}${pdfShelf(id)}<section class="section"><div class="section-head"><div><h2>Project timeline</h2><p>Approved snapshots of project updates.</p></div>${user?`<a class="button small" href="#workspace/journal?project=${id}">Open project journal ↗</a>`:''}</div>${logs.length?`<div class="record-list">${logs.map(l=>logCard(l,true)).join('')}</div>`:empty('A place for the process','No updates have been published yet. The project journal keeps objectives, experiments, results and next steps together.')}</section></div>`;}
let preview=false,ownerBrowser=false;
const viewerToggle=()=>'<a class="button quiet" data-preview href="?preview=1#home">View as visitor</a>';
function identity(overrides=deployedContent.profile){
 if(guestFrame)return {name:'Personal Workspace',githubUser:''};
 if(personal())return {name:sessionInfo.name||'Personal Workspace',headline:'',summary:'',degree:'',college:'',location:'',cgpa:'',asOf:'',githubUser:'',interests:'',skillsText:'',goals:'',...cleanProfile(overrides)};
 return {name:profile.name,headline:'Electronics & communication · GBPIET',summary:profile.summary,
  degree:profile.degree,college:profile.college,location:profile.location,cgpa:profile.cgpa,asOf:'June 2026',
  githubUser:'yashjoshi1827',interests:profile.interests.join(', '),skillsText:skills.map(x=>x.join(', ')).join('\n'),
  goals:'My workspace keeps emerging ideas, reading notes and milestones together. Approved announcements appear in the updates section.',
  ...cleanProfile(overrides)};
}
function badge(p){
 return p.photo?'<img class="portrait" src="'+esc(p.photo)+'" alt="">':'<span class="monogram">'+esc(p.name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase())+'</span>';
}
const homeBlocks={links:'Quick links',skills:'Technical skills',featured:'Featured projects',education:'Academic record',resume:'Project résumé',community:'Community & interests',github:'GitHub activity'};
function homeSettings(p){
 const order=[...new Set([...(p.order||[]),...Object.keys(homeBlocks)])];
 return '<details class="home-settings"><summary>Homepage sections · order and visibility</summary><p>Checked sections appear below your introduction. Use the arrows to change their order.</p><ol class="ordered-sections">'+order.map(k=>'<li data-block="'+k+'"><label><input type="checkbox" '+(p.hidden?.includes(k)?'':'checked')+'>'+homeBlocks[k]+'</label><div class="sort-buttons"><button class="button" type="button" data-swap="-1" aria-label="Move '+homeBlocks[k]+' up">↑</button><button class="button" type="button" data-swap="1" aria-label="Move '+homeBlocks[k]+' down">↓</button></div></li>').join('')+'</ol></details>';
}
function applyHome(){
 const root=$('#main .intro')?.parentElement;
 if(!root)return;
 const p=identity(),keys=Object.keys(homeBlocks),nodes=[...root.children].slice(1);
 let count=0;
 for(const k of new Set([...(p.order||[]),...keys])){
  const el=nodes[keys.indexOf(k)];if(!el)continue;
  if(p.hidden?.includes(k)){el.remove();continue}
  const label=el.querySelector('.eyebrow');
  if(label&&/^\d+ \/ /.test(label.textContent))label.textContent=label.textContent.replace(/^\d+/,String(++count).padStart(2,'0'));
  root.append(el);
 }
}
function profilePage(saved){
 const p=identity(saved);
 const fields={name:'Display name',headline:'Headline',summary:'Introduction',location:'Location',degree:'Degree',college:'College or university',cgpa:'CGPA',asOf:'Result date',githubUser:'GitHub username',interests:'Interests, separated by commas',skillsText:'Skills · one group per line, e.g. Tools, MATLAB, Git',goals:'Research & future goals'};
 return head('Workspace / Profile','Your profile','Your name, photo and details appear on the homepage after Drive sync. Your sign-in account stays the same.')+
 usageChoice(sessionInfo,true)+(ownerBrowser||personal()?sharePanel():'')+'<form id="identityForm" class="panel identity"><div class="identity-photo"><div id="portraitPreview">'+badge(p)+'</div><label>Profile picture<input type="file" id="photoInput" accept="image/jpeg,image/webp,image/png"></label><button class="button quiet" type="button" id="removePhoto">Remove photo</button></div><div class="profile-fields">'+
 Object.entries(fields).map(([key,label])=>{
  const wide=profileFields[key]>200,attrs='id="bio-'+key+'" name="'+key+'" maxlength="'+profileFields[key]+'"'+(key==='name'?' required pattern=".*\\S.*"':key==='githubUser'?' pattern="[A-Za-z0-9][A-Za-z0-9\\x2d]{0,38}"':'');
  return '<label class="'+(wide?'wide':'')+'">'+label+(wide?'<textarea '+attrs+' rows="'+(key==='skillsText'?6:3)+'">'+esc(p[key])+'</textarea>':'<input '+attrs+' value="'+esc(p[key])+'">')+'</label>';
 }).join('')+'</div>'+homeSettings(p)+'<p role="status"></p><div class="actions"><button class="button primary" type="submit">Save public profile</button><a class="button" href="#home">Overview</a>'+viewerToggle()+'</div></form>';
}
async function portrait(file){
 if(!file||!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>12582912)throw Error('Choose a JPEG, PNG or WebP under 12 MB.');
 const image=await createImageBitmap(file);
 try{
  const side=Math.min(image.width,image.height),canvas=document.createElement('canvas');
  canvas.width=canvas.height=Math.min(384,side);
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,canvas.width,canvas.height);
  for(const q of [.86,.7,.5,.34]){const src=canvas.toDataURL('image/jpeg',q);if(cleanProfile({photo:src}).photo)return src}
  throw Error('Choose a smaller photo.');
 }finally{image.close()}
}
function bindIdentity(saved){
 const form=$('#identityForm');if(!form||!user)return;
 form.dataset.base=JSON.stringify(identity(saved));
 form.querySelector('.home-settings').onclick=e=>{
  const b=e.target.closest('[data-swap]');if(!b)return;
  const row=b.closest('li'),up=b.dataset.swap==='-1';
  if(up&&row.previousElementSibling)row.previousElementSibling.before(row);
  else if(!up&&row.nextElementSibling)row.nextElementSibling.after(row);
  b.focus();
 };
 const status=form.querySelector('[role=status]'),submit=form.querySelector('[type=submit]'),input=$('#photoInput'),box=$('#portraitPreview');
 const setPhoto=photo=>box.innerHTML=badge({photo,name:form.elements.name.value||'Profile'});
 input.onchange=async()=>{
  if(!input.files.length)return;
  submit.disabled=input.disabled=$('#removePhoto').disabled=true;
  try{setPhoto(await portrait(input.files[0]));status.textContent='Preview ready. Save to publish.'}
  catch(e){status.textContent=e.message}
  finally{submit.disabled=input.disabled=$('#removePhoto').disabled=false;input.value=''}
 };
 $('#removePhoto').onclick=()=>{setPhoto('');status.textContent='Save to remove the profile picture.'};
 form.onsubmit=async event=>{
  event.preventDefault();submit.disabled=true;
  try{
   const blocks=[...form.querySelectorAll('[data-block]')];
   const data=cleanProfile({...Object.fromEntries(new FormData(form)),order:blocks.map(x=>x.dataset.block),hidden:blocks.filter(x=>!x.querySelector('input').checked).map(x=>x.dataset.block),photo:box.querySelector('img')?.src});
   const latest=identity((await trackerTransaction()).profile);
   if(JSON.stringify(latest)!==form.dataset.base)throw Error('Your profile changed on another device. Copy your edits and reload before saving.');
   if(!data.name)throw Error('Provide a display name.');
   await trackerTransaction(s=>{s.profile=data});form.dataset.base=JSON.stringify(identity(data));
   status.textContent='Saving to Google Drive…';await syncNow();
   if(waiting())status.textContent='Keep this tab open until Drive sync finishes.';
   else {location.hash='home';toast('Profile saved to Drive.')}
  }catch(e){status.textContent=e.message}finally{submit.disabled=false}
 };
}
function galleryPublic(){
 const items=deployedContent.gallery||[];
 return '<div class="container showcase">'+head('Personal Workspace / Gallery','Project gallery','Builds, experiments and reports in order of upload.')+
 '<div class="gallery-controls"><div class="actions">'+['All','Reels','Documents','Photos'].map((v,i)=>'<button class="button" data-view="'+i+'" aria-pressed="'+(!i)+'">'+v+'</button>').join('')+'</div>'+
 '<select id="collectionFilter" aria-label="Filter gallery by collection"><option value="">All collections</option>'+[...new Set(items.map(f=>f.collection))].sort().map(c=>'<option>'+esc(c)+'</option>').join('')+'</select>'+
 '<select id="dateOrder" aria-label="Sort by upload date"><option>Newest first</option><option>Oldest first</option></select></div>'+
 '<div class="section-head"><p role="status" id="galleryCount"></p><div id="reelNav" hidden><button class="button" data-step="-1" aria-label="Previous video">↑</button> <button class="button" data-step="1" aria-label="Next video">↓</button></div></div>'+
 '<div id="galleryStream" tabindex="0" aria-label="Published gallery"></div>'+
 (user?'<p><a class="text-link" href="#workspace/files">Manage published files ↗</a></p>':'')+'</div>';
}
function bindGallery(){
 const stream=$('#galleryStream');if(!stream)return;
 const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
   if(isIntersecting&&target.preload==='none')target.preload='metadata';
   if(!isIntersecting)target.pause();
  }
 },{threshold:.18});
 window.addEventListener('hashchange',()=>observer?.disconnect(),{once:true});
 const group=$('#collectionFilter'),sort=$('#dateOrder'),filters=[...document.querySelectorAll('[data-view]')].filter(el=>el.tagName==='BUTTON');
 let view=0;
 const kind=f=>f.type.startsWith('video/')?1:f.type.startsWith('image/')?3:2;
 function update(){
  const rows=(deployedContent.gallery||[]).filter(f=>(!view||view===kind(f))&&(!group.value||f.collection===group.value));
  if(sort.selectedIndex)rows.reverse();
  filters.forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.view)===view));
  $('#galleryCount').textContent=rows.length+' published '+(rows.length===1?'entry':'entries');
  $('#reelNav').hidden=view!==1||rows.length<2;
  stream.className=view===1&&rows.length?'reels':'exhibits';
  stream.innerHTML=rows.map(f=>{
   const src=esc(viewerURL('media',f.id));
   const link='<a class="text-link" data-document="'+esc(f.name)+'" href="'+src+'" target="_blank" rel="noopener">Open document ↗</a>';
   const media=kind(f)===1?'<video controls playsinline preload="none" aria-label="'+esc(f.name)+'" src="'+src+'"></video>':kind(f)===3?'<a href="'+src+'" target="_blank" rel="noopener"><img loading="lazy" alt="'+esc(f.name)+'" src="'+src+'"></a>':'<div class="paper">'+icon('articles',42)+'<span>'+esc(f.type==='application/pdf'?'PDF':'DOCUMENT')+'</span></div>';
   return '<article class="exhibit"><div class="framing">'+media+'</div><div class="caption"><small>'+esc(f.collection)+' · '+esc(date(f.created))+'</small><h3>'+esc(f.name)+'</h3><p>'+esc(f.caption)+'</p>'+(kind(f)===2?link:'')+'</div></article>';
  }).join('')||'<div class="panel"><h3>'+(deployedContent.fromDrive?'No published entries here yet':'Gallery unavailable')+'</h3><p>'+(deployedContent.fromDrive?'Check another collection or come back for the next update.':'Please try again later.')+'</p></div>';
  observer?.disconnect();
  for(const el of stream.querySelectorAll('video,img')){
   if(el.tagName==='VIDEO')observer?.observe(el);
   el.onerror=()=>{const node=document.createElement('div');node.className='paper';node.textContent='Preview unavailable';
    const link=document.createElement('a');link.href=el.src;link.target='_blank';link.rel='noopener';link.textContent='Open original ↗';
    node.append(link);el.closest('.framing')?.replaceChildren(node)};
  }
  stream.scrollTop=0;
 }
 filters.forEach(b=>b.onclick=()=>{view=Number(b.dataset.view);update()});
 group.onchange=sort.onchange=update;
 stream.addEventListener('play',event=>{for(const v of stream.querySelectorAll('video'))if(v!==event.target)v.pause()},true);
 stream.onscroll=()=>{if(view===1)for(const v of stream.querySelectorAll('video'))if(Math.abs(v.closest('article').getBoundingClientRect().top-stream.getBoundingClientRect().top)>stream.clientHeight*.55)v.pause()};
 for(const b of document.querySelectorAll('[data-step]'))b.onclick=()=>stream.scrollBy({top:Number(b.dataset.step)*stream.clientHeight,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 stream.onclick=async e=>{
  const link=e.target.closest('[data-document]');
  if(!link||!document.documentElement.classList.contains('android-shell'))return;
  e.preventDefault();
  try{const r=await fetch(link.href);if(!r.ok)throw Error();download(await r.blob(),link.dataset.document)}
  catch{toast('The document could not be downloaded.')}
 };
 update();
}
function publishFile(file){
 if(!file||uploadedNote(file)||!safeType(file))return;
 modal('Publish to Gallery','<form id="publication"><p>'+(personal()?'People with your viewer link':'Visitors to your public page')+' can view or download '+esc(file.name)+' from the gallery after sync. Listed projects also show their shared files. Only share material you can publish. Check the file for personal information.</p>'+
 row('collection','Public collection name','<input id="collection" maxlength="80" required value="'+esc(file.collection||projectName(file.project)||'General')+'">')+
 row('caption','Progress caption','<textarea id="caption" maxlength="350">'+esc(file.caption)+'</textarea>')+formend('Publish to Gallery'));
 $('#publication').onsubmit=async e=>{
  e.preventDefault();
  try{await persist('files',{...file,shared:true,collection:$('#collection').value.trim(),caption:$('#caption').value.trim()});closeModal();await render();toast('Publication queued for Drive.')}
  catch(e){toast(e.message)}
 };
}
async function managePhones(){
 const {devices}=await call('devices');
 modal('Android pairings','<p>Includes unused codes. Revoke a lost phone here. Existing access ends within 15 minutes.</p>'+devices.map(row=>'<div class="device-row"><span>Android · '+esc(new Date(row.createdTime).toLocaleString())+'</span>'+button('Revoke','revoke-phone','small','data-id="'+esc(row.id)+'"')+'</div>').join('')+(!devices.length?'No phones or pending codes.':''));
}

function notesPublic(inside=false){const ns=publicRecords('notes');return `<div class="${inside?'article-window':'container'}">${head(inside?'Workspace':'Reading / Published','Articles','Published writing and selected PDFs.')}${inside?'<a class="text-link" href="#workspace/articles?view=files">Manage PDF files ↗</a>':''}${pdfShelf('articles')}<div class="filterbar">${['All',...new Set(ns.map(n=>n.published.category).filter(Boolean))].map(f=>`<button class="filter ${filter===f?'active':''}" data-filter="${esc(f)}">${esc(f)}</button>`).join('')}</div>${ns.length?`<div class="record-list">${ns.filter(n=>filter==='All'||n.published.category===filter).map(n=>`<article class="record"><div class="record-meta">${esc(n.published.category)} · ${date(n.published.at)}</div><h3>${esc(n.published.title)}</h3><div class="rendered">${markdown(n.published.markdown)}</div></article>`).join('')}</div>`:empty('The notebook is ready','No notes or articles have been published yet. Private drafts live in the workspace.')}<div class="spacer"></div></div>`;}
function updatesPublic(){const a=publicRecords('announcements');return `<div class="container">${head('Progress / What’s next','Updates & announcements','Upcoming work and approved project milestones. Private reminders remain in the workspace.')}<div class="two-col"><section><h2>Announcements</h2>${a.length?a.sort((a,b)=>b.updated.localeCompare(a.updated)).map(x=>`<article class="record"><small>${date(x.published.at)}</small><h3>${esc(x.published.title)}</h3><p>${esc(x.published.body)}</p></article>`).join(''):empty('No announcements yet','Upcoming work will appear here after it is reviewed and published.')}</section><section><h2>Project updates</h2>${publicRecords('logs').length?publicRecords('logs').map(x=>logCard(x,true)).join(''):empty('A timeline of the work','Project updates can include what worked, what did not, and the next experiment.')}</section></div><div class="section"><a class="text-link" href="#gallery">Explore the gallery ↗</a></div></div>`;}
function sidebar(page){
 const icons={journal:'projects',writing:'notes',files:'material',goals:'check',announcements:'articles',settings:'workspace'};
 return `<aside class="side"><button class="section-picker" aria-expanded="false" aria-label="Workspace sections">${icon('grid',16)}${workspaceMenu.find(([p])=>p===page)?.[1]||'Workspace'}${icon('chevron',18)}</button><div class="side-label">Workspace</div>${workspaceMenu.map(([p,t])=>
 `${p==='journal'?'<div class="side-label secondary">Manage</div>':''}<a href="#workspace${p?'/'+p:''}" ${p===page?'class="active" aria-current="page"':''}>${icon(icons[p]||p||'grid',16)}${t}</a>`
 ).join('')}<a href="#tools/today">${icon('today')}Productivity</a><a href="#workspace/profile">${icon('workspace')}Profile & sharing</a>${ownerBrowser?'<a href="'+registerLink()+'">Personal Workspace WEBAPP</a>':''}</aside>`;
}
function dashboard(){const due=state.goals.filter(g=>!g.done&&g.due&&new Date(g.due+'T23:59:59')<new Date());return `${head('Workspace','Dashboard')}<div class="actions"><a href="#workspace/profile" class="button">Edit profile</a>${viewerToggle()}</div>${shortcuts()}<div class="dashboard-actions">${button('+ Project update','new-log','primary')}${button('+ Capture an idea','new-note')}${button('◉ Record a video','record')}${button('+ Add a goal','new-goal')}</div><div class="stat-grid"><div class="stat"><span>Project updates</span><strong>${state.logs.length}</strong></div><div class="stat"><span>Notes & drafts</span><strong>${state.notes.length}</strong></div><div class="stat"><span>Open goals</span><strong>${state.goals.filter(g=>!g.done).length}</strong></div></div>${due.length?`<div class="callout warning">${due.length} goal${due.length===1?' is':'s are'} past the target date. <a href="#workspace/goals">Review goals →</a></div>`:''}<div class="two-col"><section><div class="section-head"><h2>Recent project updates</h2><a class="text-link" href="#workspace/journal">View all ↗</a></div>${state.logs.length?state.logs.slice().sort((a,b)=>b.updated.localeCompare(a.updated)).slice(0,3).map(l=>logCard(l)).join(''):empty('Start your engineering journal','Record an objective, the work, results, problems, and what comes next.',button('Write first update','new-log','small'))}</section><section><div class="section-head"><h2>Continue a project</h2></div>${ownerList.slice(0,3).map(p=>`<a class="record" style="display:block;margin-bottom:12px" href="#workspace/journal?project=${p.id}"><div class="record-meta">${esc(p.category)}</div><h3>${esc(p.name)} ↗</h3><small>${esc(p.subtitle)}</small></a>`).join('')}</section></div><div class="callout spacer">${esc(syncMessage)} · <a href="#workspace/settings">Sync status & account →</a><br>Keep the app open while uploads run. Export important work as a backup.</div>`;}
function logCard(l,pub=false){const v=pub?l.published:l;return `<article class="record"><div class="record-meta"><span>${esc(projectName(pub?v.project:l.project))}</span><span>${date(pub?v.at:l.updated)}</span>${pill(pub?'Published snapshot':l.published?'Draft + published snapshot':'Private draft',pub?'':'gray')}</div><h3>${esc(v.title)}</h3>${fields.map(f=>v[f]?`<details ${f==='objective'?'open':''}><summary>${labels[f]}</summary><p>${esc(v[f])}</p></details>`:'').join('')}${!pub?`<div class="actions">${button('Edit','edit-log','small',`data-id="${l.id}"`)}${button(l.published?'Update public snapshot':'Publish snapshot','publish-log','small',`data-id="${l.id}"`)}${l.published?button('Unpublish','unpublish-log','small quiet',`data-id="${l.id}"`):''}${button('Delete draft','delete-log','small quiet',`data-id="${l.id}"`)}</div>`:''}</article>`;}
function journal(){const target=new URLSearchParams(location.hash.split('?')[1]||'').get('project')||'';const pid=ownerList.find(p=>p.id===target)?.id||'';const logs=state.logs.filter(l=>(!pid||l.project===pid)&&(!l.project||ownerList.some(p=>p.id===l.project))).sort((a,b)=>b.updated.localeCompare(a.updated));return `${head('Workspace / Projects',pid?esc(projectName(pid)):'Project journal','Keep a guided record of objectives, work, results, problems and next steps.')}<div class="dashboard-actions">${button('+ New update','new-log','primary',`data-project="${pid}"`)}${button('◉ Record video','record','',`data-project="${pid}"`)}</div><div class="form-row"><label for="projectFilter">Project</label><select id="projectFilter">${optionProjects(pid).replace('General / no project','All projects')}</select></div>${logs.length?`<div class="record-list">${logs.map(l=>logCard(l)).join('')}</div>`:empty('No updates for this project yet','Your next experiment can be the first entry.',button('Write an update','new-log','small',`data-project="${pid}"`))}`;}
const defaults=['Class Notes','Self Notes','College Project','Personal Project','Software Based','New Learning'];
let customSections=[],selectedSection='',managedSections=false;
function sections(){return [...new Set([...(managedSections?[]:defaults),...customSections,...state.notes.map(n=>n.category).filter(Boolean)])]}
function notesWorkspace(){return `${head('Workspace / Notebook','Notes & writing','A simple editor for engineering notes, code practice, reading and research ideas.')}<div class="dashboard-actions">${button('+ New note','new-note','primary')}${button('+ Create section','new-section')}${button('Organize sections','organize-writing')}</div><label>Notebook section<select id="sectionFilter"><option value="">All sections</option>${sections().map(s=>`<option ${s===selectedSection?'selected':''}>${esc(s)}</option>`).join('')}</select></label><input class="search" id="noteSearch" type="search" placeholder="Search notes…" aria-label="Search notes" value="${esc(search)}"><div id="noteResults">${noteResults()}</div>`;}
function noteResults(){const ns=state.notes.filter(n=>!selectedSection||n.category===selectedSection).filter(n=>(n.title+' '+n.markdown+' '+n.category).toLowerCase().includes(search.toLowerCase())).sort((a,b)=>b.updated.localeCompare(a.updated));return ns.length?`<div class="record-list">${ns.map(n=>`<article class="record"><div class="record-meta"><span>${esc(n.category)}</span><span>${date(n.updated)}</span>${pill(n.published?(personal()?reviewStatus(n.id,'writing')||'Review required':'Draft + published snapshot'):'Private draft','gray')}</div><h3>${esc(n.title)}</h3><p>${esc(n.markdown.slice(0,180))}${n.markdown.length>180?'…':''}</p><div class="actions">${button('Edit note','edit-note','small',`data-id="${n.id}"`)}${button(personal()?'Submit for review':n.published?'Update public snapshot':'Publish snapshot','publish-note','small',`data-id="${n.id}"`)}${n.published?button('Unpublish','unpublish-note','small quiet',`data-id="${n.id}"`):''}${button('Delete','delete-note','small quiet',`data-id="${n.id}"`)}</div></article>`).join('')}</div>`:empty('A notebook for your engineering work','Add MATLAB practice, programming notes, reading summaries or a research question.');}
function fileCard(f,pub=false){return `<article class="file-card"><div class="file-media" data-media="${f.id}"></div><h3>${esc(f.name)}</h3><p>${esc(f.category)} · ${bytes(f.size)}<br>${esc(projectName(f.project))} · ${date(f.created)}</p>${pill(pub?'Published snapshot':f.shared?'Public · Gallery':f.published?'Private attachment':(f._syncError?'Upload needs attention':f._dirty?'Upload queued':f.cloudPath?'Private · cloud copy':'Private · device copy'),pub?'':'gray')}<div class="actions">${button('Download','download-file','small',`data-id="${f.id}"`)}${!pub?`${uploadedNote(f)?noteButtons(f):safeType(f)?button(f.shared?'Make private':'Publish to Gallery',f.shared?'studio-share':'publish-media','small',`data-id="${f.id}"`):''}${button('Delete','delete-file','small quiet',`data-id="${f.id}"`)}`:''}</div></article>`;}
function filesWorkspace(){return `${head('Workspace / Files','Files, gallery & recordings','Private attachments linked to your project, with cloud uploads and offline copies.')}<div class="dashboard-actions">${button('+ Add files','add-files','primary')}${button('◉ Record video','record')}</div><div class="callout">Only items you publish appear in the <a class="text-link" href="#gallery">public gallery ↗</a>. Choose a video, photo, report or document below.</div>${state.files.length?`<div class="file-grid">${state.files.slice().sort((a,b)=>b.created.localeCompare(a.created)).map(f=>fileCard(f)).join('')}</div>`:empty('Keep the evidence with the work','Add a diagram, MATLAB file, report, photo or project recording. Uploads run when you are signed in, online, and the app is open.')}`;}
function goalsWorkspace(){return `${head('Workspace / Direction','Goals & private reminders','Set a next step and a target date. Goals remain private.')}<div class="dashboard-actions">${button('+ New goal','new-goal','primary')}</div><div class="callout">The app shows reminders when you open the workspace. Use “Add to calendar” for a downloadable calendar reminder. Background push and email reminders are not connected.</div>${state.goals.length?`<div class="record-list">${state.goals.slice().sort((a,b)=>(a.done-b.done)||((a.due||'9999').localeCompare(b.due||'9999'))).map(g=>`<article class="record ${!g.done&&g.due&&new Date(g.due+'T23:59:59')<new Date()?'reminder-due':''}"><div class="record-meta">${pill(g.done?'Completed':'Private goal',g.done?'':'gray')}<span>${g.due?'Target: '+date(g.due+'T12:00:00'):'No target date'}</span></div><h3>${esc(g.title)}</h3><p>${esc(g.body||'')}</p><div class="actions">${button(g.done?'Reopen':'Mark complete','toggle-goal','small',`data-id="${g.id}"`)}${button('Edit','edit-goal','small quiet',`data-id="${g.id}"`)}${g.due?button('Add to calendar ↓','calendar','small quiet',`data-id="${g.id}"`):''}${button('Delete','delete-goal','small quiet',`data-id="${g.id}"`)}</div></article>`).join('')}</div>`:empty('What do you want to work toward?','Create a private milestone, study goal, experiment or application deadline.')}`;}
function announcementWorkspace(){return `${head('Workspace / Sharing','Public announcements','Write an upcoming-work announcement, review it, then publish a snapshot.')}<div class="dashboard-actions">${button('+ Draft announcement','new-announcement','primary')}</div><div class="callout">Publishing approves a separate public snapshot. It becomes visible to visitors after a successful cloud sync; later draft edits stay private.</div>${state.announcements.length?`<div class="record-list">${state.announcements.map(a=>`<article class="record"><div class="record-meta">${pill(a.published?'Draft + published snapshot':'Private draft','gray')}<span>${date(a.updated)}</span></div><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p><div class="actions">${button('Edit','edit-announcement','small',`data-id="${a.id}"`)}${button(a.published?'Update public snapshot':'Publish snapshot','publish-announcement','small',`data-id="${a.id}"`)}${a.published?button('Unpublish','unpublish-announcement','small quiet',`data-id="${a.id}"`):''}${button('Delete','delete-announcement','small quiet',`data-id="${a.id}"`)}</div></article>`).join('')}</div>`:empty('Share what is coming next','Announcements are separate from private goals and reminders.')}`;}
function settings(){if(user?.id==='personal-device')return ownerPanel();return `${head('Workspace / Account','Your work, across devices.','Private drafts sync to your account. Only approved text snapshots are public.')}<section class="panel"><h2>Cloud account</h2><p>${esc(user?.email||'')}</p><p id="syncStatus" role="status">${esc(syncMessage)}</p><div class="actions">${button('Sync now','cloud-sync','primary')}${button('Change password','cloud-password')}${button('Sign out','cloud-logout','quiet')}</div><p class="help">Offline work is available on a device where you previously signed in. Signing out locks the workspace here and retains pending drafts for your next sign-in.</p></section><section class="section"><h2>Upload queue & conflicts</h2><div id="queueDetails">Loading queue…</div></section><section class="panel"><h2>Install on your devices</h2><p>Android: open this site in Chrome → ⋮ → Add to Home screen → Install. Windows: use the install icon in Chrome or Edge.</p><button class="button primary" data-install>Install engineering journal ↗</button><p class="help">This is an installable web app, not an APK. Keep it open for syncing and uploads; Android may pause work when the app is closed.</p></section><section class="section"><h2>Bring your existing work</h2><p>Import drafts saved by the previous version on this browser. The originals remain intact. Imported text starts private, even if it had a local preview snapshot.</p>${button('Import previous device workspace','cloud-migrate')}<div class="actions spacer">${button('Export text records ↓','export')}${button('Import text export','import')}${button('Check device storage','storage')}</div><p id="storageInfo" class="help"></p><p class="help">Text exports omit attachment bytes. Download important files separately. Cloud storage is not an independent backup.</p></section><section class="panel"><h2>Connection status</h2><p>Email/password, private uploads and text sync: configured when your backend setup is complete.</p><p>Google Drive / Photos: Not connected. Public media, expiring share links and background push reminders: not implemented in this release.</p><p>Storage: 45 MB per file in this app; Supabase Free currently includes 1 GB. A regular video archive will need a larger storage provider. Failed uploads stay on the originating device.</p></section>`;}
function loginPage(){
 const ready=sessionInfo.passwordEnabled;
 const saved=location.hash==='#workspace?login=created';
 return '<main id="main" class="container section sign-in"><section class="panel"><div class="eyebrow">Account</div><h1>Personal Workspace</h1>'+connectionNotice()+
  '<p class="policy-info">Google verifies your email for registration and recovery. Access requires owner approval. <a href="/privacy.html">Privacy Policy</a> · <a href="/terms.html">Terms of Service</a></p>'+
  (ready?(saved?'<p class="callout" role="status">Login saved. Sign in with your ID and password.</p>':'')+credentials()+
   '<p class="login-divider">First visit, pending approval or owner access</p>':'<p>Verify your Google account to get started.</p>')+
  '<a class="button '+(ready?'quiet':'primary')+'" href="/api/portfolio?action=login">Continue with Google</a></section></main>';
}
async function writeEntries(entries){
 if(!user||!entries.length)throw Error('Sign in first.');
 const created=new Date().toISOString();
 const rows=entries.map(({blob,...meta})=>({blob,row:{...meta,id:crypto.randomUUID(),type:blob.type,size:blob.size,created,category:meta.kind,published:false}}));
 if(memberRecords){
  for(const {blob,row} of rows){await tx('files','put',row);await tx('blobs','put',{id:row.id,blob})}
 }else await new Promise((resolve,reject)=>{
  const t=db.transaction(['files','blobs'],'readwrite');
  t.oncomplete=resolve;t.onabort=()=>reject(t.error||Error('Could not save these files.'));
  for(const {blob,row} of rows){t.objectStore('files').add(row);t.objectStore('blobs').add({id:row.id,blob})}
 });
 await load();
 await trackerTransaction(s=>{for(const {row} of rows)if(!row.final)award(s,row.kind,row.link)});

}
async function renderTool(page,inside=false){
 document.title=(inside?'Workspace':'Productivity')+' · '+identity().name;
 const content=inside?`<div class="workspace">${sidebar(page)}<main id="main" class="workspace-main daily collection"></main></div>`:'<main id="main" class="daily container"></main>';
 $('#app').innerHTML=nav(inside)+content+foot();
 await mountDaily({host:$('#main'),state,displayName:identity().name,projects:personal()?[]:projects,owner:ownerBrowser,noteButtons,registerPanel,logCard,updateFile:f=>persist("files",f),modal,close:closeModal,render,write:writeEntries,download,toast,read:async f=>(await getFileEntry(f)).blob},page);
}
async function render(){
 const previous=$('#main');
 const same=previous?.dataset.view===location.hash;
 const scroll=same?Array.from(document.querySelectorAll('.table-scroll,.daily-nav,.side')).map(x=>x.scrollLeft):[];
 const focused=same&&document.activeElement?.matches('[data-check]')?document.activeElement.dataset:null;
 if(viewerError){closeViewer(viewerError);return}
 if(sessionInfo.status&&!sessionInfo.admin){
  $('#app').innerHTML=waterline()+connectionNotice()+requestPage(sessionInfo);bindRequest();return;
 }
 if(user&&(/^#workspace\/(notes|writing|files)/.test(location.hash)||
  location.hash.startsWith('#workspace/projects')&&state.files.some(uploadedNote))){
  try{reviewList=(await call('note-status')).reviews}catch(e){toast(e.message)}
 }
 await drawPage();
 if(!user)bindCredentials();
 if($('#ownerRegister'))await bindRegister(modal);
 if($('#generateViewer'))bindShare();
 if($('#usageChoice'))bindUsageChoice(sessionInfo);
 const current=$('#main');
 if(current)current.dataset.view=location.hash;
 const side=document.querySelector('.side'),selected=side?.querySelector('a.active');
 if(!same&&selected&&side.scrollWidth>side.clientWidth)side.scrollLeft=selected.getBoundingClientRect().left-side.getBoundingClientRect().left-10;
 if(same){
  document.querySelectorAll('.table-scroll,.daily-nav,.side').forEach((node,i)=>{if(scroll[i]!==undefined)node.scrollLeft=scroll[i]});
  if(focused)Array.from(document.querySelectorAll('[data-check]')).find(x=>x.dataset.check===focused.check&&x.dataset.day===focused.day)?.focus({preventScroll:true});
 }
 document.dispatchEvent(new CustomEvent('studio-render',{detail:{same}}));
}
async function drawPage(){
 if(user?.id==='personal-device')ownerList=groups(await trackerTransaction()).filter(g=>g.kind==='Projects'&&!g.parent).map(g=>({category:'Project',subtitle:'Open journal',...(!personal()&&projects.find(p=>p.id===g.id)),...g}));
 urls.forEach(u=>URL.revokeObjectURL(u));urls=[];route=location.hash.slice(1).split('?')[0]||'home';if(route==='portfolio')route='home';
 const dest=canonical(route);
 if(dest!==route){history.replaceState(null,'','#'+dest+location.hash.slice(route.length+1));route=dest}
 const tool=toolPage(route);
 if(tool&&!user){$('#app').innerHTML=nav()+loginPage()+foot();return}
 if(tool)return renderTool(tool);
 document.title=identity().name+' — Personal Workspace';let profileDataForPage;const ws=route.startsWith('workspace');if(ws&&!user){$('#app').innerHTML=nav(true)+loginPage()+foot();return;}let body='';if(ws){const page=route.split('/')[1]||'';if(collections.some(([k])=>k===page)&&(page!=='articles'||new URLSearchParams(location.hash.split('?')[1]).get('view')==='files'))return renderTool(page,true);
 const profileData=profileDataForPage=page==='profile'?(await trackerTransaction()).profile:null;
 if(page==='writing'){const notebook=await trackerTransaction();customSections=notebook.sections||[];managedSections=!!notebook.managedSections;}const views={'':dashboard,register:ownerBrowser?registerPanel:dashboard,profile:()=>profilePage(profileData),journal,writing:notesWorkspace,articles:()=>notesPublic(true),files:filesWorkspace,goals:goalsWorkspace,announcements:announcementWorkspace,settings};body=`<div class="workspace">${sidebar(page)}<main id="main" class="workspace-main">${storageError?'<div class="callout warning">Device storage is unavailable. Changes cannot be saved in this browser.</div>':''}${(views[page]||dashboard)()}</main></div>`;}else{if(route==='home')body=home();else if(route==='projects')body=`<div class="container">${head('Personal Workspace / Projects','Projects',personal()?'':'Projects and learning activities across electronics, robotics, signal processing and software.')}${pdfShelf('projects')}<div class="filterbar">${['All',...new Set(portfolioList().map(p=>p.category))].map(f=>`<button class="filter ${filter===f?'active':''}" data-filter="${esc(f)}">${esc(f)}</button>`).join('')}</div><div class="grid3">${portfolioList().filter(p=>filter==='All'||p.category===filter).map(card).join('')}</div><div class="section"></div></div>`;else if(route.startsWith('project/'))body=projectPage(route.split('/')[1]);else if(route==='notes')body=noteLibrary(deployedContent.studyNotes||[],viewerURL);else if(route==='articles')body=notesPublic();else if(route==='updates')body=updatesPublic();else if(route==='gallery')body=galleryPublic();else body=`<div class="container">${head('404','Page not found')}<a class="button" href="#home">Back to Personal Workspace</a></div>`;body=`<main id="main">${deployedContent.unavailable?'<p class="container callout" role="status">Shared work is temporarily unavailable. Retrying…</p>':''}${body}</main>`;}$('#app').innerHTML=nav(ws)+body+foot();mountDrive();bindIdentity(ws?profileDataForPage:undefined);bindGallery();if(route==='home')applyHome();
 if($('#folder-status'))checkFolders($('#folder-status'));
 await hydrateMedia();if($('#queueDetails'))await showQueue();if(ws&&composePending){const draft=composePending;composePending=null;await doAction(draft.command,{dataset:{project:draft.project}});if(draft.topic&&document.querySelector("#noteForm [name=title]"))document.querySelector("#noteForm [name=title]").value=draft.topic+" — ";}}
async function hydrateMedia(){for(const el of document.querySelectorAll('[data-media]')){const f=state.files.find(x=>x.id===el.dataset.media);if(!f||!/^image\/|^video\//.test(f.type))continue;try{const entry=await tx('blobs','get',f.id);if(!el.isConnected)continue;if(!entry){if(f.cloudPath||user?.id==='personal-device')el.innerHTML=button('Load private preview','cloud-preview','small',`data-id="${f.id}"`);continue;}const u=URL.createObjectURL(entry.blob);urls.push(u);if(f.type.startsWith('image/')){const img=document.createElement('img');img.src=u;img.alt=f.name;img.loading='lazy';el.append(img);}else{const v=document.createElement('video');v.controls=true;v.preload='metadata';v.src=u;el.append(v);}}catch{}}}
function modal(title,body){$('#modalTitle').textContent=title;$('#modalBody').innerHTML=body;$('#modal').showModal();}
function closeModal(){if(recorder?.state==='recording'){toast('Stop recording before closing.');return;}stopStream();$('#modal').close();}
const row=(id,label,content)=>`<div class="form-row"><label for="${id}">${label}</label>${content}</div>`;
const textfield=(id,value='',required=false)=>`<input id="${id}" name="${id}" value="${esc(value)}" ${required?'required':''} maxlength="220">`;
const textarea=(id,value='',required=false)=>`<textarea id="${id}" name="${id}" ${required?'required':''}>${esc(value)}</textarea>`;
const formend=(label='Save private draft')=>`<div class="actions"><button class="button primary" type="submit">${label}</button><button class="button quiet" type="button" data-action="close">Cancel</button></div></form>`;
function editLog(id,project){const l=state.logs.find(x=>x.id===id)||{};modal(id?'Edit project update':'New project update',`<form id="logForm" data-id="${id||''}">${row('title','Update title',textfield('title',l.title,true))}${row('project','Project',`<select id="project" name="project" required><option value="">Select a project</option>${ownerList.map(p=>`<option value="${p.id}" ${p.id===(l.project||project)?'selected':''}>${esc(p.name)}</option>`).join('')}</select>`)}${fields.map(f=>row(f,labels[f],textarea(f,l[f]))).join('')}<p class="help">Saving leaves any published snapshot unchanged.</p>${formend()}`);}
function inline(text){return esc(text).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*(.+?)\*/g,'<em>$1</em>');}
function markdown(text){let code=false,items=false,out=[];for(const line of String(text||'').split('\n')){if(line.startsWith('```')){if(items){out.push('</ul>');items=false;}out.push(code?'</code></pre>':'<pre><code>');code=!code;continue;}if(code){out.push(esc(line)+'\n');continue;}if(line.startsWith('- ')){if(!items){out.push('<ul>');items=true;}out.push('<li>'+inline(line.slice(2))+'</li>');continue;}if(items){out.push('</ul>');items=false;}if(line.startsWith('## '))out.push('<h2>'+inline(line.slice(3))+'</h2>');else if(line.trim())out.push('<p>'+inline(line)+'</p>');else out.push('<br>');}if(code)out.push('</code></pre>');if(items)out.push('</ul>');return out.join('');}
function toMarkdown(root){function walk(n){if(n.nodeType===3)return n.textContent;if(n.nodeType!==1)return '';const x=[...n.childNodes].map(walk).join('');switch(n.tagName){case 'STRONG':case 'B':return '**'+x+'**';case 'EM':case 'I':return '*'+x+'*';case 'H2':return '\n## '+x+'\n';case 'LI':return '\n- '+x;case 'PRE':return '\n```\n'+n.textContent+'\n```\n';case 'CODE':return '`'+x+'`';case 'BR':return '\n';case 'DIV':case 'P':return x+'\n';case 'SCRIPT':case 'STYLE':return '';default:return x;}}return [...root.childNodes].map(walk).join('').replace(/\n{3,}/g,'\n\n').trim();}
function editorHTML(md){return `<div class="editor-toolbar"><button type="button" data-action="format" data-format="bold"><b>B</b></button><button type="button" data-action="format" data-format="italic"><i>I</i></button><button type="button" data-action="format" data-format="heading">H2</button><button type="button" data-action="format" data-format="list">List</button></div><div class="rich-editor" id="richEditor" contenteditable="true" role="textbox" aria-label="Note content" aria-multiline="true" data-placeholder="What did you learn or want to explore?">${markdown(md)}</div>`;}
function editNote(id){const n=state.notes.find(x=>x.id===id)||{};editorMode='visual';modal(id?'Edit note':'New note',`<form id="noteForm" data-id="${id||''}">${row('title','Title',textfield('title',n.title,true))}<div class="form-grid">${row('category','Section',`<select id="category" name="category">${sections().map(c=>`<option ${c===(n.category||selectedSection)?'selected':''}>${esc(c)}</option>`).join('')}</select>`)}${row('project','Project',`<select id="project" name="project">${optionProjects(n.project)}</select>`)}</div><div class="filterbar"><button type="button" class="filter active" data-action="editor-mode" data-mode="visual">Visual editor</button><button type="button" class="filter" data-action="editor-mode" data-mode="markdown">Markdown</button></div><div id="editorHost">${editorHTML(n.markdown||'')}</div><p class="help">The editor supports headings, bold, italic, lists and code blocks. Advanced equations, tables and document import are planned. Save does not alter an existing published snapshot.</p>${formend()}`);}
function editGoal(id){const g=state.goals.find(x=>x.id===id)||{};modal(id?'Edit private goal':'New private goal',`<form id="goalForm" data-id="${id||''}">${row('title','Goal',textfield('title',g.title,true))}${row('due','Target date',`<input id="due" name="due" type="date" value="${g.due||''}">`)}${row('body','Next action or reminder',textarea('body',g.body))}<p class="help">Private goal. This is not a public announcement.</p>${formend('Save private goal')}`);}
function editAnnouncement(id){const a=state.announcements.find(x=>x.id===id)||{};modal(id?'Edit announcement':'Draft an announcement',`<form id="announcementForm" data-id="${id||''}">${row('title','Announcement title',textfield('title',a.title,true))}${row('body','What is coming next?',textarea('body',a.body,true))}<p class="help">Save as a private draft first. You can then publish a separate snapshot to the viewer page.</p>${formend()}`);}
function addFiles(){modal('Add private files',`<form id="fileForm">${row('files','Files',`<input id="files" name="files" type="file" multiple required>`)}<div class="form-grid">${row('category','Section',`<select id="category" name="category">${['Project files','Photos & videos','MATLAB','Programming','Engineering notes','References','Marksheets','Private documents'].map(c=>`<option>${c}</option>`).join('')}</select>`)}${row('project','Project',`<select id="project" name="project">${optionProjects()}</select>`)}</div><p class="help">Files are private. Personal workspace backups include your attachments. Maximum upload size: 45 MB.</p>${formend('Save files on device')}`);}
function recordModal(project){if(!ownerList.length)return toast('Create a project in Workspace first.');recordProject=project||ownerList[0].id;modal('Record a project update',`${row('recordProject','Project',`<select id="recordProject">${ownerList.map(p=>`<option value="${p.id}" ${p.id===recordProject?'selected':''}>${esc(p.name)}</option>`).join('')}</select>`)}<video id="cameraPreview" class="camera-preview" muted playsinline autoplay></video><div id="recordStatus" class="record-status">Camera is off. Start when you are ready.</div><div class="actions">${button('Start recording','start-record','primary')}${button('Stop & save','stop-record','','disabled')}${button('Upload an existing video','record-file','quiet')}</div><p class="help">The recording is saved on this device and queued for private cloud upload (45 MB limit). Keep this screen open while recording. Download a copy after recording for backup.</p>`);}
function stopStream(){stream?.getTracks().forEach(t=>t.stop());stream=null;clearInterval(recordTimer);}
async function startRecording(){if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw new Error('Recording is unavailable in this browser. Upload an existing video instead.');$('[data-action="start-record"]').disabled=true;try{stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1280},height:{ideal:720}},audio:true});$('#cameraPreview').srcObject=stream;recordChunks=[];const mime=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t));recorder=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:500000,audioBitsPerSecond:32000}:undefined);recorder.ondataavailable=e=>{if(e.data.size)recordChunks.push(e.data);if(recordChunks.reduce((n,c)=>n+c.size,0)>=43*1024*1024&&recorder.state==='recording'){recorder.stop();toast('Recording stopped near the cloud file limit.');}};recorder.onerror=e=>{$('#recordStatus').textContent='Recording error. Try a local camera app and upload the result.';stopStream();};recorder.onstop=async()=>{clearInterval(recordTimer);const blob=new Blob(recordChunks,{type:recorder.mimeType||'video/webm'});stopStream();const ext=blob.type.includes('mp4')?'mp4':'webm';try{await saveFile(blob,projectName(recordProject)+' '+new Date().toISOString().slice(0,10)+'.'+ext,'Photos & videos',recordProject);$('#modal').close();location.hash='workspace/files';await render();toast('Recording saved on this device. Download a backup copy.');}catch(err){const u=URL.createObjectURL(blob);$('#recordStatus').innerHTML=`Could not save in browser storage. <a class="button" href="${u}" download="project-recording.${ext}">Download recording now</a>`;urls.push(u);toast('Device storage failed. Download your recording before closing.');}recordChunks=[];};recordProject=$('#recordProject').value;$('#recordProject').disabled=true;recorder.start(1000);recordStarted=Date.now();recordTimer=setInterval(()=>{$('#recordStatus').textContent='Recording · '+Math.floor((Date.now()-recordStarted)/1000)+' seconds · keep this window open';},1000);$('[data-action="stop-record"]').disabled=false;}catch(err){stopStream();$('[data-action="start-record"]').disabled=false;throw err;}}
async function saveFile(blob,name,category,project){const id=crypto.randomUUID();const f={id,name,type:blob.type||'application/octet-stream',size:blob.size,category,project,...(project&&blob.type.startsWith('video/')?{projectArea:'video'}:{}),created:new Date().toISOString(),published:false};await tx('blobs','put',{id,blob});try{await persist('files',f);}catch(err){await tx('blobs','delete',id);throw err;}return f;}
function download(blob,name){const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),60000);}
function calendar(g){const clean=s=>String(s).replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');const d=g.due.replaceAll('-','');const end=new Date(g.due+'T12:00:00');end.setDate(end.getDate()+1);const endDate=[end.getFullYear(),String(end.getMonth()+1).padStart(2,'0'),String(end.getDate()).padStart(2,'0')].join('');const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Personal Workspace//EN','BEGIN:VEVENT','UID:'+g.id+'@personal-workspace','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z/,'Z'),'DTSTART;VALUE=DATE:'+d,'DTEND;VALUE=DATE:'+endDate,'SUMMARY:'+clean(g.title),'DESCRIPTION:'+clean(g.body||''),'BEGIN:VALARM','TRIGGER:-PT12H','ACTION:DISPLAY','DESCRIPTION:Goal reminder','END:VALARM','END:VEVENT','END:VCALENDAR'];download(new Blob([lines.join('\r\n')],{type:'text/calendar'}),'goal-reminder.ics');toast('Calendar file downloaded. Import it into your calendar.');}
async function openPersonal(){
 if(!sessionInfo.admin)throw Error('Sign in to open your workspace.');
 if(personal()){
  usePersonalDiary();
  memberRecords=Object.fromEntries(schema.map(key=>[key,new Map()]));
  user={id:'personal-device',email:sessionInfo.email};return;
 }
 const name=localStorage.getItem('portfolio-personal-db')||'portfolio-personal';
 db=await dbOpen(name);await load();localStorage.setItem('portfolio-personal-db',name);
 user={id:'personal-device',email:'Personal device'};syncMessage='Saved on this device';
}
async function driveSnapshot(){
 if(memberRecords){
  const {blobs,...records}=Object.fromEntries(schema.map(key=>[key,structuredClone([...memberRecords[key].values()])]));
  return {records,attachments:blobs};
 }
 const transaction=db.transaction(schema,'readonly');
 const entries=await Promise.all(schema.map(name=>new Promise((resolve,reject)=>{
  const req=transaction.objectStore(name).getAll();req.onsuccess=()=>resolve([name,req.result]);req.onerror=()=>reject(req.error)
 })));
 const {blobs,...records}=Object.fromEntries(entries);
 const active=new Set(records.files.filter(f=>!f._deleted).map(f=>f.id));
 const attachments=blobs.filter(b=>active.has(b.id));
 return {records,attachments};
}
async function backupSnapshot(){
 const snapshot=await driveSnapshot();
 const local=new Set(snapshot.attachments.map(item=>item.id));
 for(const f of snapshot.records.files){
  if(!f._deleted&&!local.has(f.id))snapshot.attachments.push({id:f.id,blob:await attachment(f.id,f.type)});
 }
 return snapshot;
}
async function restoreDrive(records,blobs,tracker){
 for(const store of Object.keys(state))if(!Array.isArray(records?.[store])||records[store].some(r=>typeof r?.id!=='string'))throw Error('Invalid workspace backup.');
 if(memberRecords){
  const next=Object.fromEntries(schema.map(key=>[key,new Map((key==='blobs'?blobs:records[key]).map(r=>[r.id,structuredClone(r)]))]));
  await trackerTransaction(s=>Object.assign(s,{sections:[],managedSections:false,tasks:[],planner:{}},tracker,{personal:true,profile:{name:sessionInfo.name,...cleanProfile(tracker.profile)}}));
  memberRecords=next;await load();return;
 }
 const name='portfolio-personal-'+crypto.randomUUID(),next=await dbOpen(name);
 try{
  await new Promise((resolve,reject)=>{const t=next.transaction(schema,'readwrite');t.oncomplete=resolve;t.onabort=()=>reject(t.error);for(const store of schema)for(const row of store==='blobs'?blobs:records[store])t.objectStore(store).put(row)});
  await trackerTransaction(s=>{s.profile=cleanProfile(tracker.profile);s.habits=tracker.habits;s.tasks=tracker.tasks||[];s.planner=tracker.planner||{};s.sections=tracker.sections||[];s.managedSections=!!tracker.managedSections;s.groups=tracker.groups||[]});
  localStorage.setItem('portfolio-personal-db',name);
 }catch(e){next.close();throw e}
 const previous=db;db=next;previous?.close();await load();if(previous?.name.startsWith('portfolio-personal-')&&previous.name!==name)indexedDB.deleteDatabase(previous.name);
}
let composePending=null;
document.addEventListener('tracker-saved',()=>{if(user?.id==='personal-device')queueSync()});
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-compose]');if(!b)return;
 composePending={topic:b.dataset.topic,command:b.dataset.command,project:route.startsWith('project/')?route.slice(8):new URLSearchParams(location.hash.split('?')[1]).get('project')||''};
 const path='#workspace/'+b.dataset.compose;if(location.hash!==path)location.hash=path;else await render();
});
function organizeWriting(){
 const names=sections();
 modal('Organize notebook sections','<form id="writingOrder"><p>Rename a section or move it in the list. Published snapshots stay unchanged.</p><ol class="ordered-sections">'+names.map(name=>'<li><input maxlength="60" aria-label="Section name" value="'+esc(name)+'" required><div class="sort-buttons"><button class="button" type="button" data-shift="-1" aria-label="Move up">↑</button><button class="button" type="button" data-shift="1" aria-label="Move down">↓</button></div></li>').join('')+'</ol><p role="alert"></p>'+formend('Save sections'));
 const form=$('#writingOrder');
 const old=new Map([...form.querySelectorAll('input')].map((el,i)=>[el,names[i]]));
 form.onclick=e=>{
  const b=e.target.closest('[data-shift]');if(!b)return;
  const row=b.closest('li'),up=b.dataset.shift==='-1';
  if(up&&row.previousElementSibling)row.previousElementSibling.before(row);
  else if(!up&&row.nextElementSibling)row.nextElementSibling.after(row);
  b.focus();
 };
 form.onsubmit=async e=>{
  e.preventDefault();const save=form.querySelector('[type=submit]');save.disabled=true;
  try{
   const map=new Map([...form.querySelectorAll('input')].map(el=>[old.get(el),el.value.trim()]));
   const order=[...map.values()];
   if(order.some(n=>!n)||new Set(order.map(n=>n.toLowerCase())).size!==order.length)throw Error('Use a different non-empty name for each section.');
   const edits=state.notes.filter(n=>map.has(n.category)&&map.get(n.category)!==n.category);
   if(memberRecords){
    for(const note of edits)await tx('notes','put',{...note,category:map.get(note.category),updated:new Date().toISOString()});
   }else if(edits.length)await new Promise((resolve,reject)=>{
    const t=db.transaction('notes','readwrite');t.oncomplete=resolve;t.onabort=()=>reject(t.error);
    for(const note of edits)t.objectStore('notes').put({...note,category:map.get(note.category),updated:new Date().toISOString()});
   });
   await load();await trackerTransaction(t=>{t.managedSections=true;t.sections=order});
   selectedSection=map.get(selectedSection)||'';closeModal();await render();
  }catch(err){save.disabled=false;form.querySelector('[role=alert]').textContent=err.message}
 };
}
if(/PortfolioStudioMobile\/4\.[123]\b/.test(navigator.userAgent||'')){
 window.workspaceExit=()=>doAction('studio-signout').catch(error=>toast(error.message));
}
async function doAction(action,el){
 if(action==='request-note'||action==='withdraw-note'){
  const withdraw=action==='withdraw-note';
  if(!withdraw&&!confirm(ownerBrowser?'I verified this version and approve sharing it with viewers.':'Send this version to the site owner for review?'))return;
  el.disabled=true;
  try{
   await flushWorkspace();
   await call('submit-note','POST',{id:el.dataset.id,kind:'file',withdraw});
   await refreshPublic();await render();
   toast(withdraw?'Note withdrawn.':ownerBrowser?'Verified note shared.':'Note sent for review.');
  }finally{el.disabled=false}
  return;
 }

 if(user&&action==='organize-writing')return organizeWriting();
if(action==='cloud-preview'&&user?.id==='personal-device'){
 const f=state.files.find(f=>f.id===el.dataset.id);
 await getFileEntry(f);await render();return;
}
if(action==='studio-signout'){if(user&&waiting())await flushWorkspace();await call('logout','POST');if(window.workspaceExit){location.assign('/mobile/sign-out');return}history.replaceState(null,'','/');location.reload();return}
 if(action==='studio-read'){if(!user)throw Error('Owner sign-in required.');const f=state.files.find(x=>x.id===el.dataset.id);const entry=await getFileEntry(f);if(!entry)throw Error('PDF not available.');const url=URL.createObjectURL(entry.blob);urls.push(url);modal(esc(f.name),'<p><a class="button" href="'+url+'" target="_blank" rel="noopener">Open document ↗</a></p><iframe title="PDF document" class="pdf-reader" src="'+url+'"></iframe>');return}
 if(action==='organize'){
  el.disabled=true;try{await syncNow(true,true);toast(syncStatus())}finally{el.disabled=false}return
 }
 if(action==='repair-copy'){
  const {value}=await call('repair-value','POST');
  try{await navigator.clipboard.writeText(value);toast('Copied. Paste into the sensitive DRIVE_RECONNECT value on Vercel.')}
  catch{modal('Protected Vercel value','<p>Copy this only into DRIVE_RECONNECT. Never share it.</p><textarea readonly>'+esc(value)+'</textarea>');$('#modal textarea').select()}
  return
 }
 if(action==='studio-sync'){await syncNow();toast(syncStatus());return}
 if(action==='studio-load'){if(confirm('Replace local edits with the latest Drive workspace?'))await reloadDrive();return}
 if(user&&action==='publish-media')return publishFile(state.files.find(f=>f.id===el.dataset.id));
 if(user&&action==='phones')return managePhones();
 if(user&&action==='revoke-phone'){
  if(!confirm('Revoke this Android pairing?'))return;
  await call('revoke','POST',{id:el.dataset.id});closeModal();return managePhones();
 }
 if(action==='copy-pair'){
  try{await navigator.clipboard.writeText($('#pairCode').value);el.textContent='Copied'}
  catch{$('#pairCode').select();toast('Select Copy to use this code.')}return;
 }
 if(action==='studio-pair'){const entry=await call('pair','POST');modal('Connect Android', '<p>Paste this one-time code into Devices &amp; sync within 10 minutes. The app will renew access automatically. Keep the code private.</p><textarea id="pairCode" readonly>'+esc(entry.token)+'</textarea>'+button('Copy code','copy-pair'));return}
 if(action==='studio-pdf'){if(!user)throw Error('Owner sign-in required.');pdfForm(el.dataset.project);return}
 if(action==='studio-progress'){if(!user)throw Error('Owner sign-in required.');const f=state.files.find(x=>x.id===el.dataset.id);f.progress=({Saved:'Reading',Reading:'Finished',Finished:'Saved'})[f.progress]||'Reading';await persist('files',f);await render();return}
 if(action==='studio-share'){if(!user)throw Error('Owner sign-in required.');const f=state.files.find(x=>x.id===el.dataset.id);if(uploadedNote(f))throw Error('Use the note review controls to share this file.');if(!f.shared&&!confirm('Make this file available to every viewer?'))return;f.shared=!f.shared;await persist('files',f);await render();return}
 if(['drive-import','drive-export'].includes(action)&&user?.id==='personal-device')return driveAction(action,{snapshot:backupSnapshot,restore:restoreDrive});
 if(action.startsWith('cloud-'))throw Error('Use Drive & devices for owner settings.');if(!['print','github-refresh'].includes(action)&&!user)throw new Error('Sign in to edit the workspace.');if(action==='publish-file')throw new Error('Cloud files remain private in this release.');const id=el.dataset.id;const mapping={log:'logs',note:'notes',goal:'goals',announcement:'announcements',file:'files'};
if(action.startsWith('publish-')){const kind=action.slice(8),store=mapping[kind],v=state[store].find(x=>x.id===id);if(!v)return;modal('Review before publishing',`<p>${personal()&&store==='notes'?'The site owner will review this snapshot before it appears in viewer mode.':'Visitors with access to this workspace can read this snapshot after sync.'} Future draft edits remain private until you approve another snapshot.</p><div class="record"><h3>${esc(v.title||v.name)}</h3>${kind==='note'?`<div class="rendered">${markdown(v.markdown)}</div>`:kind==='log'?fields.map(f=>v[f]?`<h4>${labels[f]}</h4><p>${esc(v[f])}</p>`:'').join(''):`<p>${esc(v.body||v.category||'')}</p>`}</div><div class="actions">${button(personal()&&store==='notes'?'Submit for review':'Approve public snapshot','confirm-publish','primary',`data-id="${id}" data-store="${store}"`)}${button('Cancel','close','quiet')}</div>`);return;}
if(action==='confirm-publish'){const store=el.dataset.store,v=state[store].find(x=>x.id===id);if(!v)return;const copy=cleanRecord(v);delete copy.published;v.published=store==='files'?true:{...copy,at:new Date().toISOString()};await persist(store,v);closeModal();
 if(store==='notes'&&personal()){
  await flushWorkspace();
  await call('submit-note','POST',{id,kind:'writing'});
  await render();toast('Note submitted for owner approval.');return;
 }
 await render();toast(user?.id==='personal-device'?'Publication queued for Drive.':'Public snapshot queued for cloud sync.');return;}
if(action.startsWith('unpublish-')){const store=mapping[action.slice(10)],v=state[store].find(x=>x.id===id);v.published=null;await persist(store,v);if(store==='notes'&&personal())await call('submit-note','POST',{id,kind:'writing',withdraw:true});await render();toast('Unpublish queued. The online snapshot remains visible until sync succeeds.');return;}
if(action.startsWith('delete-')){const store=mapping[action.slice(7)],v=state[store].find(x=>x.id===id);modal('Delete this record?',`<p>${esc(v.title||v.name)} will be deleted across your devices after sync, including any public snapshot. This cannot be undone in the app.</p><div class="actions">${button('Delete record','confirm-delete','danger',`data-store="${store}" data-id="${id}"`)}${button('Keep it','close','quiet')}</div>`);return;}
switch(action){case 'confirm-delete':await markDeleted(el.dataset.store,id);await load();closeModal();await render();toast('Deletion queued for sync.');break;case 'new-log':editLog(null,el.dataset.project);break;case 'edit-log':editLog(id);break;case 'new-section':modal('Create notebook section','<form id="sectionForm"><label>Section name<input name="section" maxlength="60" required autofocus></label>'+formend('Create section'));break;case 'new-note':editNote();break;case 'edit-note':editNote(id);break;case 'new-goal':editGoal();break;case 'edit-goal':editGoal(id);break;case 'new-announcement':editAnnouncement();break;case 'edit-announcement':editAnnouncement(id);break;case 'close':closeModal();break;case 'add-files':addFiles();break;case 'record':recordModal(el.dataset.project);break;case 'record-file':closeModal();addFiles();$('#files').accept='video/*';$('#category').value='Photos & videos';$('#project').value=recordProject;break;case 'start-record':await startRecording();break;case 'stop-record':if(recorder?.state==='recording'){el.disabled=true;$('#recordStatus').textContent='Saving recording on this device…';recorder.stop();}break;case 'download-file':{const f=state.files.find(x=>x.id===id),b=await getFileEntry(f);if(!b)throw new Error('This file is not available on this device.');download(b.blob,f.name);break;}case 'toggle-goal':{const g=state.goals.find(x=>x.id===id);g.done=!g.done;await persist('goals',g);await render();break;}case 'calendar':calendar(state.goals.find(x=>x.id===id));break;case 'print':window.print();break;case 'github-refresh':await loadGithub(identity().githubUser);break;case 'format':{const editor=$('#richEditor');if(!editor)return;editor.focus();const f=el.dataset.format;if(f==='heading')document.execCommand('formatBlock',false,'h2');else if(f==='list')document.execCommand('insertUnorderedList');else document.execCommand(f);break;}case 'editor-mode':{if(editorMode===el.dataset.mode)return;const md=editorMode==='visual'?toMarkdown($('#richEditor')):$('#markdownEditor').value;editorMode=el.dataset.mode;$('#editorHost').innerHTML=editorMode==='visual'?editorHTML(md):`<textarea id="markdownEditor" aria-label="Markdown content" style="min-height:280px;font-family:monospace">${esc(md)}</textarea>`;document.querySelectorAll('[data-action="editor-mode"]').forEach(b=>b.classList.toggle('active',b.dataset.mode===editorMode));break;}case 'export':{const payload={format:'yash-journal-text-v1',exportedAt:new Date().toISOString(),records:Object.fromEntries(Object.entries(state).map(([k,rows])=>[k,rows.map(cleanRecord)])),warning:'File metadata only. Download binary attachments separately.'};download(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),'yash-journal-text-export.json');toast('Text records exported. Media bytes are not included.');break;}case 'import':modal('Import text records',`<form id="importForm">${row('importFile','Export JSON',`<input type="file" id="importFile" name="importFile" accept="application/json" required>`)}<p class="help">Imported items get new IDs and stay private. File metadata is not imported because the binary files must be added separately.</p>${formend('Import as private drafts')}`);break;case 'storage':{const s=await navigator.storage?.estimate?.();$('#storageInfo').textContent=s?'Browser usage: '+bytes(s.usage||0)+' of approximately '+bytes(s.quota||0)+'. This quota is controlled by the browser.':'Storage estimate unavailable.';break;}}}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-action]');if(el){e.preventDefault();try{await doAction(el.dataset.action,el);}catch(err){toast(err.message||'The action could not be completed.');}}const f=e.target.closest('[data-filter]');if(f){filter=f.dataset.filter;await render();}});
document.addEventListener('change',e=>{if(e.target.id==='sectionFilter'){selectedSection=e.target.value;$('#noteResults').innerHTML=noteResults()}});
document.addEventListener('input',e=>{if(e.target.id==='noteSearch'){search=e.target.value;$('#noteResults').innerHTML=noteResults();}});
document.addEventListener('change',e=>{if(e.target.id==='projectFilter')location.hash='workspace/journal'+(e.target.value?'?project='+e.target.value:'');});
document.addEventListener('paste',e=>{if(e.target.closest('#richEditor')){e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));}});
document.addEventListener('submit',async e=>{const f=e.target;if(!['sectionForm','logForm','noteForm','goalForm','announcementForm','fileForm','importForm'].includes(f.id))return;e.preventDefault();if(!user){toast('Sign in first.');return;}const submit=f.querySelector('[type="submit"]');submit.disabled=true;const data=Object.fromEntries(new FormData(f)),id=f.dataset.id||crypto.randomUUID(),now=new Date().toISOString();try{if(f.id==='sectionForm'){const name=data.section.trim();if(!name)throw Error('Enter a section name.');if(sections().some(s=>s.toLowerCase()===name.toLowerCase()))throw Error('This section already exists.');await trackerTransaction(s=>{s.sections=[...new Set([...(s.sections||[]),name])]});selectedSection=name;}else if(f.id==='logForm'){const old=state.logs.find(x=>x.id===id)||{};await persist('logs',{...old,...data,id,title:data.title.trim(),updated:now});}else if(f.id==='noteForm'){const old=state.notes.find(x=>x.id===id)||{};await persist('notes',{...old,...data,id,title:data.title.trim(),markdown:editorMode==='visual'?toMarkdown($('#richEditor')):$('#markdownEditor').value,updated:now});}else if(f.id==='goalForm'){const old=state.goals.find(x=>x.id===id)||{done:false};await persist('goals',{...old,...data,id,title:data.title.trim(),updated:now});}else if(f.id==='announcementForm'){const old=state.announcements.find(x=>x.id===id)||{};await persist('announcements',{...old,...data,id,title:data.title.trim(),updated:now});}else if(f.id==='fileForm'){const fs=[...$('#files').files];for(const file of fs){submit.textContent='Saving '+file.name+'…';await saveFile(file,file.name,data.category,data.project);}}else if(f.id==='importForm'){const file=$('#importFile').files[0];if(file.size>5*1024*1024)throw new Error('Text export must be under 5 MB.');const imported=JSON.parse(await file.text());if(imported.format!=='yash-journal-text-v1'||!imported.records)throw new Error('This is not a supported journal export.');const clean=[];for(const [store,props] of Object.entries({logs:['title','project',...fields],notes:['title','project','category','markdown'],goals:['title','body','due'],announcements:['title','body']})){const records=imported.records[store]||[];if(!Array.isArray(records)||records.length>1000)throw new Error('Invalid export size or format.');for(const item of records){if(!item||typeof item.title!=='string')throw new Error('Invalid record in export.');const n={id:crypto.randomUUID(),updated:now,published:null};for(const k of props){if(item[k]!=null&&typeof item[k]!=='string')throw new Error('Invalid text field.');n[k]=(item[k]||'').slice(0,200000);}if(n.project&&!ownerList.some(p=>p.id===n.project))n.project='';if(store==='goals'){if(n.due&&!/^\d{4}-\d{2}-\d{2}$/.test(n.due))n.due='';n.done=false;}clean.push([store,n]);}}for(const [store,n] of clean)await persist(store,n);await load();}closeModal();await render();toast(f.id==='fileForm'?'Files added. Keep this page open until Drive sync finishes.':f.id==='importForm'?'Text records imported as private drafts.':'Saved here and queued for cloud sync. Published snapshots are unchanged.');}catch(err){submit.disabled=false;toast(err.message||'Could not save. Check device storage.');}});
$('#closeModal').addEventListener('click',closeModal);$('#modal').addEventListener('cancel',e=>{if(recorder?.state==='recording'){e.preventDefault();toast('Stop recording before closing.');}else stopStream();});
document.addEventListener('click',e=>{
 const skip=e.target.closest('.skip[href="#main"]');
 if(!skip)return;
 const main=$('#main');if(main){e.preventDefault();main.tabIndex=-1;main.focus();}
});
// During the first Drive read a signed-out visitor can already sign in.
// Keep protected routes and viewer links behind their normal validation.
function showGuestRoute(){
 if(!guestFrame)return;
 const path=canonical(location.hash.slice(1).split('?')[0]);
 if(path.startsWith('workspace')||toolPage(path)){
  $('#app').innerHTML=nav(true)+loginPage()+foot();
  bindCredentials();
  document.dispatchEvent(new CustomEvent('studio-render',{detail:{same:false}}));
 }else if(!guestFrame.isConnected)$('#app').replaceChildren(guestFrame);
}
window.addEventListener('hashchange',()=>{
 filter='All';search='';
 if(booting){showGuestRoute();return}
 render();if(!user)refreshViewer();
 window.scrollTo({top:0,behavior:'instant'});
});
window.addEventListener('beforeunload',e=>{if(recorder?.state==='recording'){e.preventDefault();e.returnValue='';}});
function settle(store,id,change){return new Promise((resolve,reject)=>{
 if(!db)return reject(new Error('Workspace is locked.'));
 const t=db.transaction(store,'readwrite'),os=t.objectStore(store),r=os.get(id);let result;
 r.onsuccess=()=>{try{result=change(r.result);if(result)os.put(result);}catch(e){t.abort();reject(e);}};
 t.oncomplete=()=>resolve(result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||new Error('Device write cancelled'));
});}
async function markDeleted(store,id){const value=await tx(store,'get',id);if(!value)return;await persist(store,{...value,_deleted:true,published:null});}
async function getFileEntry(file){
 let local=await tx('blobs','get',file.id);if(local)return local;
 if(user?.id==='personal-device'){
  const blob=await attachment(file.id,file.type);
  try{await tx('blobs','put',{id:file.id,blob})}catch{}
  return {id:file.id,blob};
 }
 if(!file.cloudPath||!user||!navigator.onLine)return null;
 const blob=await fetchBlob(file);local={id:file.id,blob};
 try{await tx('blobs','put',local);}catch{toast('Opened from cloud, but device storage is full.');}return local;
}
function queueSync(){if(user?.id==='personal-device'){if(!applying())changed();return}clearTimeout(syncTimer);if(user&&navigator.onLine)syncTimer=setTimeout(()=>runSync(),1600);}
async function runSync(){if(user?.id==='personal-device'){toast('Open Setup & export to save to Google Drive.');return;}
 if(!user)return;if(syncing){queueSync();return;}
 if(!navigator.onLine){syncMessage='Offline · changes stay queued on this device';await showQueue();return;}
 syncing=true;const activeUser=user;
 const notify=message=>{syncMessage=message;const el=$('#syncStatus');if(el)el.textContent=message;};
 const job=async()=>{
  notify('Syncing…');
  const result=await syncCloud({user:activeUser,read:(store,id)=>tx(store,id?'get':'getAll',id),settle,notify});
  if(user?.id!==activeUser.id)return;
  await load();
  const pub=await publicContent();if(pub)deployedContent=pub;
  for(const f of await tx('files','getAll'))if(f._deleted&&!f._dirty&&!f._conflict&&!f._syncError&&!f.cloudPath)await tx('blobs','delete',f.id);
  const records=(await Promise.all(Object.keys(state).map(k=>tx(k,'getAll')))).flat();
  const pending=records.filter(x=>x._dirty||x._syncError||x._conflict).length;
  notify(pending?`${pending} record(s) need syncing or review. See the queue below.`:'Synced at '+new Date().toLocaleTimeString());
  if(!$('#identityForm')&&!$('#modal').open&&!document.activeElement?.matches('input,textarea,[contenteditable]'))await render();else await showQueue();
 };
 try{if(navigator.locks)await navigator.locks.request('yash-sync-'+activeUser.id,job);else await job();}
 catch(e){notify('Sync paused: '+e.message);await showQueue();}
 finally{syncing=false;}
}
async function showQueue(){
 const el=$('#queueDetails');if(!el||!db)return;
 const groups=await Promise.all(Object.keys(state).map(async store=>(await tx(store,'getAll')).map(x=>({store,...x}))));
 const records=groups.flat().filter(x=>x._dirty||x._conflict||x._syncError);
 el.innerHTML=records.length?records.map(x=>`<article class="record"><h3>${esc(x.title||x.name||'Deleted record')}</h3><p>${esc(x._conflict?'Conflict: review both versions':x._syncError|| (x._deleted?'Deletion queued':'Waiting to upload'))}</p>${x._conflict?button('Review conflict','cloud-conflict','small',`data-store="${x.store}" data-id="${x.id}"`):''}</article>`).join(''):'<p>No pending changes on this device.</p>';
}
async function cloudAction(action,el){
 if(!user)throw new Error('Sign in first.');
 if(action==='cloud-sync'){await runSync();return;}
 if(action==='cloud-preview'){const file=state.files.find(f=>f.id===el.dataset.id);if(!file)throw new Error('File not found.');el.disabled=true;el.textContent='Downloading…';try{await getFileEntry(file);await render();}catch(e){el.disabled=false;el.textContent='Retry preview';throw e;}return;}
 if(action==='cloud-logout'){
  if(syncing)throw new Error('Wait for the current sync to finish before signing out.');
  if(recorder?.state==='recording')throw new Error('Stop recording first.');
  await logout();clearTimeout(syncTimer);user=null;db?.close();db=null;for(const k of Object.keys(state))state[k]=[];closeModal();await render();return;
 }
 if(action==='cloud-password'){
  modal('Change your password',`<form id="cloudPassword"><div class="form-row"><label for="newPassword">New password (at least 12 characters)</label><input id="newPassword" name="password" type="password" autocomplete="new-password" minlength="12" required></div><div class="form-row"><label for="repeatPassword">Repeat new password</label><input id="repeatPassword" name="repeat" type="password" autocomplete="new-password" minlength="12" required></div><p id="passwordError" role="alert"></p>${formend('Update password')}`);return;
 }
 if(action==='cloud-migrate'){
  const legacy=await dbOpen();let count=0;
  const oldRead=(store,id)=>new Promise((resolve,reject)=>{const r=legacy.transaction(store).objectStore(store)[id?'get':'getAll'](id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  try{for(const store of Object.keys(state))for(const item of await oldRead(store)){
   if(await tx(store,'get',item.id))continue;
   if(store==='files'){const binary=await oldRead('blobs',item.id);if(!binary)continue;await tx('blobs','put',binary);}
   await persist(store,{...cleanRecord(item),published:null});count++;
  }}finally{legacy.close();}
  await render();toast(count+' previous records imported as private drafts.');return;
 }
 const store=el.dataset.store,id=el.dataset.id;
 if(!Object.keys(state).includes(store))throw new Error('Invalid record type.');
 const item=await tx(store,'get',id);if(!item?._conflict)throw new Error('This conflict is already resolved.');
 if(action==='cloud-conflict'){
  modal('Review both versions',`<p>Choose the version to keep. Keeping this device’s version queues it against the latest cloud revision. You can export both copies first.</p><h3>This device ${item._deleted?'(deleted)':''}</h3><pre style="max-height:240px;overflow:auto">${esc(JSON.stringify(cleanRecord(item),null,2))}</pre><h3>Cloud ${item._conflict.deleted?'(deleted)':''}</h3><pre style="max-height:240px;overflow:auto">${esc(JSON.stringify(item._conflict.payload,null,2))}</pre><div class="actions">${button('Download both copies','cloud-conflict-export','quiet',`data-store="${store}" data-id="${id}"`)}${button('Keep this device’s version','cloud-keep-local','',`data-store="${store}" data-id="${id}"`)}${button('Use cloud version','cloud-keep-remote','',`data-store="${store}" data-id="${id}"`)}</div>`);return;
 }
 if(action==='cloud-conflict-export'){download(new Blob([JSON.stringify({device:cleanRecord(item),cloud:item._conflict},null,2)],{type:'application/json'}),'conflict-'+id+'.json');return;}
 if(action==='cloud-keep-local')await persist(store,{...item,_revision:item._conflict.revision,_conflict:null});
 if(action==='cloud-keep-remote')await tx(store,'put',fromRemote({...item._conflict,id}));
 closeModal();await load();await render();queueSync();
}
document.addEventListener('submit',async e=>{
 if(!['cloudLogin','cloudPassword'].includes(e.target.id))return;e.preventDefault();
 const form=e.target,submit=form.querySelector('[type="submit"]'),data=new FormData(form);submit.disabled=true;
 try{
  if(form.id==='cloudLogin'){
   const verified=await login(data.get('email'),data.get('password'));if(!verified)throw new Error('Sign-in did not complete.');
   user=verified;db=await dbOpen('yash-cloud-'+user.id);storageError=false;await load();await render();queueSync();
  }else{
   if(data.get('password')!==data.get('repeat'))throw new Error('Passwords do not match.');
   const {error}=await client.auth.updateUser({password:data.get('password')});if(error)throw error;closeModal();toast('Password updated.');
  }
 }catch(e){const target=form.querySelector('[role="alert"]');if(target)target.textContent=e.message;submit.disabled=false;}
});
window.addEventListener('online',()=>{if(user)syncNow().catch(e=>toast(e.message))});
window.addEventListener('offline',()=>{syncMessage=memberRecords?'Offline · keep this tab open until Drive sync finishes':'Offline · work is saved on this device until you reconnect';const el=$('#syncStatus');if(el)el.textContent=syncMessage;});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&user&&user.id!=='personal-device'&&!$('#modal').open)queueSync();});
if(client)client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')setTimeout(()=>{localStorage.removeItem('yash-verified-owner');clearTimeout(syncTimer);user=null;db?.close();db=null;for(const k of Object.keys(state))state[k]=[];if($('#modal').open)closeModal();render();},0);});

let refreshSequence=0;
function closeViewer(reason){
 clearTimeout(expiryTimer);
 deployedContent={};
 viewerError=reason;
 document.title='Personal Workspace';
 $('#modal')?.close();
 $('#modalBody').replaceChildren();
 $('#app').innerHTML='<main class="container section sign-in"><section class="panel"><div class="eyebrow">Personal Workspace</div><h1>Viewer link unavailable</h1><p>'+esc(reason)+'</p></section></main>';
}
async function refreshPublic(first=false){
 const seq=++refreshSequence;
 try{
  const data=await (first?initialPublic(viewerQuery()):call('public'+viewerQuery()));
  if(seq!==refreshSequence)return;
  if(viewerToken!==null){
   if(!data.expires||data.expires<=Date.now())return closeViewer('This link has expired. Ask for a new link.');
   viewDeadline=data.expires;
   clearTimeout(expiryTimer);
   expiryTimer=setTimeout(()=>closeViewer('This link has expired. Ask for a new link.'),data.expires-Date.now());
  }
  deployedContent={...data,fromDrive:true};
  if(route==='projects'&&!portfolioList().some(p=>p.category===filter))filter='All';
  viewerError='';
 }catch(error){
  if(seq!==refreshSequence)return;
  if(viewerToken!==null)return closeViewer(error.message);
  if(personal()&&!deployedContent.fromDrive)deployedContent={personal:true,profile:{name:sessionInfo.name},projectCatalog:[]};
  if(!user&&!preview&&(sessionInfo.configured||deployedContent.fromDrive)){
   deployedContent={profile:deployedContent.profile,projectCatalog:[],unavailable:true};
  }
  if(user||preview)toast(error.message);
 }
}
async function refreshViewer(){
 if(document.hidden||user||(sessionInfo.status&&!sessionInfo.admin))return;
 if(viewDeadline&&Date.now()>=viewDeadline)return closeViewer('This link has expired. Ask for a new link.');
 const previous=JSON.stringify(deployedContent);
 await refreshPublic();
 if(!viewerError&&!$('#credentials')&&JSON.stringify(deployedContent)!==previous)await render();
}
const connectionMessages={
 database:'New accounts require a Neon database connection on this deployment.',
 connected:'Drive connected. New uploads are filed automatically.',
 renewed:'Access restored for this browser. Finish the Vercel step below to restore other devices.',
 timeout:'The sign-in link expired. Start again in the same browser and allow cookies.',
 cancelled:'Google access was cancelled. Your existing files are unchanged.',
 denied:'Google did not grant access. If the consent screen says the app is being tested, ask the owner to add your Google account as a test user. Then try again.',
 permission:'Approve both requested Drive permissions in Google and try again.',
 workspace:'Drive could not verify the existing workspace. Check DRIVE_STATE_ID and the OAuth project in Vercel. Do not create another workspace.',
 owner:'Choose the verified website owner account.',client:'Check the Google client ID and secret in Vercel.',
 identity:'Google could not verify your email. Reconnect with the owner account.',
 expired:'The authorization code expired. Start a new connection below.',
 exchange:'Google could not issue an access token. Check your connection and retry.',
 storage:'Drive could not finish creating the folders. Check your storage quota and Drive API access, then try again.'
};
function connectionNotice(){
 const code=new URLSearchParams(location.hash.split('?')[1]).get('drive');
 if(!Object.hasOwn(connectionMessages,code))return '';
 return '<p class="callout" role="status">'+connectionMessages[code]+'</p>';
}
function ownerPanel(){
 const rows=[['projects','Projects','Project / Reports, video journal, schematics, code and simulations'],['notes','Notes','Domain / Subject / Unit / Month or compiled PDF'],['material','Study Material','Collection / Papers, links and videos'],['software','Software','Software / Topic / Archives'],['articles','Articles','PDFs and reading material'],['files','Files','Category / File type']];
 return `<div class="page-heading"><div class="eyebrow">Setup & export</div><h1>Drive & devices</h1></div>
 ${connectionNotice()}
 <div class="drive-layout"><div class="drive-tools">
 <section class="panel"><div class="eyebrow">${icon('cloud')} Google Drive</div><h2>Folder connection</h2>
 <p class="policy-info">Drive sync uses app data and files you authorize. <a href="/privacy.html#drive" target="_blank" rel="noopener noreferrer">Drive permissions and privacy</a></p>
 <p id="folder-status" role="status">Checking folder access…</p>
 <div class="actions"><a class="button primary" id="connect-folders" href="/api/portfolio?action=${personal()?'member-drive':'folders'}">Connect Drive folders</a><a id="open-drive" class="text-link" hidden>Open in Drive ↗</a></div>
 <div class="drive-shortcuts" aria-label="Open folders in Drive"></div><div class="repair" hidden><h3>Finish reconnecting</h3><p>In Vercel → Project settings → Environment variables, add or replace <code>DRIVE_RECONNECT</code> for Production as a sensitive value. Copy it below, paste it into Vercel and redeploy. Keep the original settings and session secret. Keep this value private.</p>${button('Copy protected value','repair-copy')}</div>
 </section>
 <section class="panel"><h2>Device sync</h2><p data-sync-status role="status">${esc(syncStatus()||'Checking Drive…')}</p>
 <div class="actions">${button('Sync now','studio-sync')+button('Load latest','studio-load')+(ownerBrowser?button('Connect Android','studio-pair')+button('Manage phones','phones'):'')+button('Sign out','studio-signout')+viewerToggle()}</div></section>
 <section class="panel"><h2>Workspace backups</h2><div class="actions">${button('Export backup','drive-export')+button('Import backup','drive-import')}</div><p id="drive-status" role="status"></p></section></div>
 <section class="panel filing-preview"><div class="eyebrow">Auto-arrange</div><h2>Personal Workspace</h2>
 <p>After you connect, uploads go into My Drive. Earlier private uploads are copied into these folders. Other Drive files are left alone.</p>
 ${rows.map(([key,title,detail])=>`<a href="#workspace/${key}">${icon(key==='files'?'material':key,20)}<span>${title}<small>${detail}</small></span>${icon('arrow',15)}</a>`).join('')}
 <div class="actions"><button class="button" data-action="organize" disabled>Check & arrange files</button></div></section></div>`;
}
async function checkFolders(target){
 const root=target.closest('.drive-layout');
 const link=root.querySelector('#connect-folders');
 try{
  const result=await call('folders-status');
  if(!target.isConnected)return;
  target.textContent=result.connected?'Connected · Automatic filing is on.':'Connect once to create visible folders. Until then, files use private app storage.';
  root.querySelector('.repair').hidden=!result.repair;
  root.querySelector('[data-action=organize]').disabled=!result.connected;
  if(result.connected)link.textContent='Reconnect Drive';
  if(result.folderId){
   const open=root.querySelector('#open-drive');open.href='https://drive.google.com/drive/folders/'+encodeURIComponent(result.folderId);
   open.target='_blank';open.rel='noopener';open.hidden=false;
  }
  if(result.connected){
   const links=root.querySelector('.drive-shortcuts');
   try{
    const {folders}=await call('drive-links','POST');
    links.innerHTML=folders.map(f=>'<a href="https://drive.google.com/drive/folders/'+encodeURIComponent(f.id)+'" target="_blank" rel="noopener">'+esc(f.name)+' ↗</a>').join('');
   }catch(e){links.textContent=e.message}
  }
 }catch(e){target.textContent=e.message;link.textContent='Reconnect Drive'}
}
function pdfShelf(section){
 const all=user?state.files.filter(f=>f.gallery&&!uploadedNote(f)&&!f._deleted):deployedContent.pdfs||[];
 const detail=!['all','projects','articles'].includes(section);
 const items=all.filter(f=>section==='all'||(section==='projects'?Boolean(f.project):section==='articles'?!f.project:f.project===section));
 if(!user&&detail&&deployedContent.gallery?.some(f=>f.project===section)&&items.every(item=>deployedContent.gallery.some(f=>f.id===item.id)))return '';
 const title=section==='articles'?'Reading shelf':section==='all'?'PDF gallery':'Project documents';
 return '<section class="pdf-shelf panel"><div class="section-head"><div><div class="eyebrow">PDF collection</div><h2>'+title+'</h2></div>'+(user?button('Add PDF','studio-pdf','primary','data-project="'+esc(section)+'"'):'')+'</div>'+
 (items.length?'<p>'+items.length+' documents · '+items.filter(x=>x.progress==='Finished').length+' finished</p><div class="pdf-grid">'+items.map(f=>'<article><div class="panel-label">PDF · '+esc(f.progress||'Saved')+'</div><h3>'+esc(f.name)+'</h3><p>'+esc(f.project?projectName(f.project):'Article')+'</p>'+(user?'<div class="actions">'+button('Open PDF','studio-read','small','data-id="'+esc(f.id)+'"')+button('Update progress','studio-progress','small','data-id="'+esc(f.id)+'"')+button(f.shared?'Make private':'Publish PDF','studio-share','small','data-id="'+esc(f.id)+'"')+'</div>':'<a class="button small" href="'+esc(viewerURL('pdf',f.id))+'" target="_blank" rel="noopener">Read PDF ↗</a>')+'</article>').join('')+'</div>':'<p>'+ (user?'Add a paper or report to start this collection.':'Published PDFs will appear here.')+'</p>')+'</section>'
}
function pdfForm(section){
 modal('Add a PDF','<form id="galleryForm"><label>PDF document<input name="pdf" type="file" accept=".pdf,application/pdf" required></label><label>Display title<input name="title" maxlength="180" placeholder="Use filename"></label><label>Collection<select name="project"><option value="">Articles</option>'+ownerList.map(p=>'<option value="'+p.id+'" '+(section===p.id||section==='projects'&&p===ownerList[0]?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label><button type="submit" class="button primary">Save privately</button><p role="alert"></p></form>')
}
document.addEventListener('submit',async e=>{
 const f=e.target;if(f.id!=='galleryForm')return;e.preventDefault();if(!user)return;const submit=f.querySelector('button');submit.disabled=true;
 try{const values=new FormData(f),file=values.get('pdf');if(file.size>45*1024*1024||!(await file.slice(0,1024).text()).includes('%PDF-'))throw Error('Choose a PDF up to 45 MB.');
 const project=values.get('project'),entry=await saveFile(file.slice(0,file.size,'application/pdf'),values.get('title').trim()||file.name,'References',project);
 await persist('files',{...entry,gallery:true,progress:'Saved',shared:false});closeModal();await render();toast('PDF added to your private collection.');
 }catch(error){f.querySelector('[role=alert]').textContent=error.message;submit.disabled=false}
});

// APP_BOOT
installMotion();
window.addEventListener('studio-resumed',()=>{if(user)syncNow().catch(e=>toast(e.message));else if(!preview&&location.hash.startsWith('#workspace'))location.reload()});
function menu(open){
 const trigger=$('#toggle-nav');
 if(!trigger)return;
 trigger.setAttribute('aria-expanded',String(open));
 trigger.innerHTML=icon(open?'close':'menu',21);
 $('#all-sections').hidden=!open;if(open)$('#all-sections').scrollTop=0;
}
document.addEventListener('click',e=>{
 const pick=e.target.closest('.section-picker');
 if(pick){
  const shown=pick.closest('.side').classList.toggle('is-open');
  pick.setAttribute('aria-expanded',String(shown));
 }else{
  const side=$('.side.is-open');if(side){side.classList.remove('is-open');side.querySelector('.section-picker').setAttribute('aria-expanded','false')}
 }
 const trigger=e.target.closest('#toggle-nav');
 if(trigger)menu(trigger.getAttribute('aria-expanded')!=='true');
 else if($('#all-sections:not([hidden])'))menu(false);
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&$('.side.is-open')){$('.section-picker').click();$('.section-picker').focus()}
 if(e.key==='Escape'&&$('#all-sections:not([hidden])')){menu(false);$('#toggle-nav').focus()}
});
if((navigator.userAgent||'').includes('PortfolioStudioMobile/'))document.documentElement.classList.add('android-shell');
const params=new URLSearchParams(location.search);
viewerToken=params.has('view')?params.get('view'):null;
if(viewerToken===null){
 try{
  sessionInfo=await initialSession();
  selectAccount(sessionInfo.scope);
  ownerBrowser=!!sessionInfo.owner;
  preview=sessionInfo.admin&&(location.hash==='#preview'||params.get('preview')==='1');
  if(location.hash==='#preview')history.replaceState(null,'',preview?'?preview=1#home':'/#home');
  if(sessionInfo.admin&&!preview){
   const back=sessionStorage.getItem('resume-view');
   sessionStorage.removeItem('resume-view');
   if(location.hash==='#tools/today'&&/^#(?:workspace|tools)(?:\/[a-z-]+)?(?:\?group=[\w-]+)?$/.test(back||''))history.replaceState(null,'',back);
   if(!location.hash)history.replaceState(null,'','#tools/today');
   await openPersonal();
   await startSync({snapshot:driveSnapshot,restore:restoreDrive,saved:async()=>{
    // The initial restore also invokes saved(). Boot handles its first refresh.
    if(booting)return;
    await refreshPublic();
    if(!$('#identityForm')&&!$('#modal').open&&!document.activeElement?.matches('input,textarea,[contenteditable]'))await render();
   }});
  }
 }catch(e){
  // An expired Drive grant is cleared by the server on the first state request.
  if(sessionInfo.status==='active'&&e.status===409&&!waiting()){
   const updated=await call('session').catch(()=>null);
   if(updated?.status==='connect'&&updated.scope===sessionInfo.scope&&!waiting())location.reload();
  }
  if(sessionInfo.status==='active'&&!user)viewerError='Could not open your Drive. Sign in again.';
  if(user||location.hash.startsWith('#workspace'))toast(e.message);
 }
}
document.addEventListener('click',async e=>{
 const google=e.target.closest('a[href^="/api/portfolio?action="]');
 if(google){
  const url=new URL(google.href);
  const action=url.searchParams.get('action');
  if(url.origin===location.origin&&['login','recover','folders','member-drive'].includes(action)){
   e.preventDefault();
   if(!await confirmGoogle(action))return;
   if(action==='login')try{sessionStorage.setItem('resume-view',location.hash)}catch{}
   if(user&&waiting()){
    try{await flushWorkspace()}catch(err){toast(err.message);return}
   }
   location.assign(url.href);
   return;
  }
 }
 const link=e.target.closest('[data-preview]');
 if(!link||!user)return;
 e.preventDefault();
 try{await flushWorkspace();location.assign(link.href)}catch(error){toast(error.message)}
});
if(viewerToken===null&&!sessionInfo.status&&!sessionInfo.admin){
 guestFrame=$('#startup');
 showGuestRoute();
}
if(!sessionInfo.status||sessionInfo.admin)await refreshPublic(true);
try{if(viewerToken===null&&!personal()&&!configured&&!deployedContent.unavailable&&!deployedContent.fromDrive){const r=await fetch('./published-content.json',{cache:'no-store'});if(r.ok){const d=await r.json();if(d.format==='yash-public-content-v1'){for(const k of ['logs','notes','announcements'])if(Array.isArray(d[k]))deployedContent[k]=d[k].filter(x=>x&&typeof x.id==='string'&&x.published&&typeof x.published==='object');}}}}catch{}

// Do not replace a login form (or its typed values) when Drive responds.
const keepLogin=guestFrame&&!!$('.sign-in');
guestFrame=null;
booting=false;
if(keepLogin){
 // Update only the public identity, leaving the form, focus and consent alone.
 const person=identity(),brand=$('.topbar .brand');
 if(brand)brand.innerHTML='<img class="workspace-logo" src="./icon-192.png" width="34" height="34" alt=""><b>'+esc(person.name)+'</b>';
 const footer=$('#app .foot');
 if(footer)footer.outerHTML=foot();
 document.title=person.name+' — Personal Workspace';
}else await render();

let lastDate=new Date().toDateString(),lastHour=new Date().getHours();
function refreshDay(){
 if(document.hidden||!user)return;
 const now=new Date(),page=toolPage(route);
 if($('#modal').open||document.activeElement?.matches('input,textarea,select,[contenteditable]'))return;
 if(lastDate!==now.toDateString()||lastHour!==now.getHours()&&page==='today'){
  lastDate=now.toDateString();lastHour=now.getHours();if(page)render();
 }
}
document.addEventListener('visibilitychange',()=>{refreshDay();if(user&&!document.hidden)syncNow().catch(e=>toast(e.message))});
setInterval(refreshDay,60000);
if(user&&personal()){
 if(!preview&&viewerToken===null)observeUsage(sessionInfo);
 let fetchingName=false;
 const refreshName=async()=>{
  if(document.hidden||fetchingName)return;
  fetchingName=true;
  try{
   const {watermark}=await call('watermark');
   sessionInfo.watermark=deployedContent.watermark=watermark;
   const line=$('.brand-watermark');
   if(line)line.textContent=watermark;
  }catch{/* Keep the last confirmed display name while offline. */}
  finally{fetchingName=false}
 };
 setInterval(refreshName,60000);
 window.addEventListener('focus',refreshName);
}
if(!user){
 setInterval(refreshViewer,30000);
 window.addEventListener('focus',refreshViewer);
 window.addEventListener('pageshow',e=>{if(e.persisted)refreshViewer()});
 document.addEventListener('visibilitychange',refreshViewer);
}
window.addEventListener('beforeunload',event=>{if(memberRecords&&waiting()){event.preventDefault();event.returnValue=''}});
if('serviceWorker' in navigator&&!navigator.userAgent.includes('PortfolioStudioMobile'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
