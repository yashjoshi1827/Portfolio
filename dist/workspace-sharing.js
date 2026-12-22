import {call,flushWorkspace} from './studio-sync.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=value=>new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});

export function requestPage(session){
 const heading={pending:'Awaiting approval',declined:'Request declined',register:'Request access',connect:'Connect your Drive'};
 const descriptions={
  pending:'The site owner received your request. Check back here after approval.',
  declined:'You can correct your details and submit another request.',
  register:'The site owner reviews your registered email, real name and display name. Only your display name appears on your viewer page.',
  connect:'Your account is approved. Connect the same Google account to save your projects, notes and files in your Drive.'
 };
 const action=session.status==='pending'?'<a class="button" href="/">Check status</a>':
  session.status==='connect'?'<a class="button primary" href="/api/portfolio?action=member-drive">Connect Google Drive</a>':
  '<form class="identity access-form" id="requestForm"><label>Real name<input name="realName" autocomplete="name" maxlength="100" required></label><label>Display name<input name="name" maxlength="65" required></label><button class="button primary">Send request</button><p role="alert"></p></form>';
 return '<main id="main" class="container section sign-in"><section class="panel"><div class="eyebrow">Personal Workspace</div><h1>'+heading[session.status]+'</h1><strong>'+esc(session.email)+'</strong><p>'+descriptions[session.status]+'</p>'+action+' <button class="button quiet" data-action="studio-signout">Sign out</button></section></main>';
}
export function bindRequest(){
 const form=document.querySelector('#requestForm');
 if(!form)return;
 form.onsubmit=async event=>{
  event.preventDefault();
  form.querySelector('button').disabled=true;
  try{
   await call('request-access','POST',Object.fromEntries(new FormData(form)));
   location.replace('/');
  }catch(error){
   form.querySelector('[role=alert]').textContent=error.message;
   form.querySelector('button').disabled=false;
  }
 };
}
export function sharePanel(){
 return '<section class="panel share-panel"><div><div class="eyebrow">Viewer mode</div><h2>Share your work</h2><p>Anyone with the link can view your selected projects, approved notes and shared files for 12 hours. Edits appear after Drive sync.</p></div><button class="button primary" id="generateViewer">Generate 12-hour link</button><div hidden id="viewerResult"><label>Viewer URL<input readonly type="url"></label><button class="button" type="button">Copy link</button></div><div role="status"></div></section>';
}
export function bindShare(){
 const trigger=document.querySelector('#generateViewer');
 if(!trigger)return;
 const host=trigger.closest('section'),result=host.querySelector('#viewerResult'),status=host.querySelector('[role=status]');
 const input=result.querySelector('input'),copy=result.querySelector('button');
 trigger.onclick=async()=>{
  trigger.disabled=true;
  status.textContent='Checking Drive…';
  try{
   await flushWorkspace();
   const data=await call('viewer-link','POST');
   result.hidden=false;
   input.value=data.url;
   copy.textContent='Copy link';
   status.textContent='Expires '+time(data.expires);
  }catch(error){status.textContent=error.message}
  finally{trigger.disabled=false}
 };
 copy.onclick=async()=>{
  try{await navigator.clipboard.writeText(input.value);copy.textContent='Copied'}
  catch{input.select();status.textContent='Copy the selected link.'}
 };
}
export function registerPanel(){
 return '<section class="register panel"><div class="eyebrow">Personal Workspace WEBAPP · Owner only</div><h2>Access & note requests</h2><div id="ownerRegister" aria-live="polite">Loading the register…</div></section>';
}
export async function bindRegister(modal){
 const host=document.querySelector('#ownerRegister');
 if(!host)return;
 try{
  const {users,reviews}=await call('register');
  const controls=(kind,i)=>['approved','declined'].map(d=>'<button class="button small '+(d==='approved'?'primary':'quiet')+'" data-review="'+kind+'" data-index="'+i+'" data-choice="'+d+'">'+(d==='approved'?'Approve':'Decline')+'</button>').join('');
  const rows=users.map((u,i)=>'<tr><td>'+esc(u.realName)+'</td><td>'+esc(u.email)+'</td><td>'+esc(u.name)+'</td><td>'+esc(u.status)+'</td><td>'+(u.status==='pending'?controls('account',i):'')+'</td></tr>');
  const notes=reviews.map((r,i)=>{
   const applicant=users.find(u=>u.id===r.account);
   const params=new URLSearchParams({action:'review-open',account:r.account,kind:r.kind,id:r.id,fingerprint:r.fingerprint});
   const open=r.kind==='writing'?'<button class="button small" data-read="'+i+'">Read</button>':'<a class="button small" target="_blank" rel="noopener noreferrer" href="/api/portfolio?'+esc(params)+'">Review file ↗</a>';
   return '<div class="review-row"><div><strong>'+esc(r.title)+'</strong><p>'+esc(applicant?.name)+' · '+esc(applicant?.email)+'</p></div><div class="actions">'+open+controls('note',i)+'</div></div>';
  });
  host.innerHTML='<h3>Notes awaiting review ('+notes.length+')</h3>'+notes.join('')+'<h3>Registered users ('+rows.length+')</h3>'+
   (rows.length?'<div class="table-scroll"><table><thead><tr><th>Real name</th><th>Registered email</th><th>Display name</th><th>Status</th><th>Review</th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div>':'<p>New account requests will appear here.</p>')+'<p role="alert"></p>';
  host.onclick=async e=>{
   const button=e.target.closest('button');
   if(!button)return;
   button.disabled=true;
   try{
    const d=button.dataset;
    if(d.read!==undefined){
     const {account,id,kind,fingerprint}=reviews[Number(d.read)];
     const data=await call('review-open&'+new URLSearchParams({account,id,kind,fingerprint}));
     modal('Review note','<h3>'+esc(data.title)+'</h3><pre class="review-text">'+esc(data.markdown)+'</pre>');
     return;
    }
    const i=Number(d.index);
    const entry=d.review==='account'?{id:users[i].id}:reviews[i];
    await call('review-'+d.review,'POST',{...entry,decision:d.choice});
    await bindRegister(modal);
   }catch(error){host.querySelector('[role=alert]').textContent=error.message}
   finally{button.disabled=false}
  };
 }catch(error){host.textContent=error.message}
}

export function noteLibrary(items,url){
 const folders=new Map();
 for(const item of items){
  const subject=item.subject||'General';
  if(!folders.has(subject))folders.set(subject,[]);
  folders.get(subject).push(item);
 }
 return '<div class="container note-library"><div class="page-heading"><div class="eyebrow">Verified by the site owner</div><h1>Notes</h1></div>'+
  ([...folders].map(([subject,rows])=>'<section class="panel"><h2>'+esc(subject)+'</h2>'+rows.map(n=>
   '<div class="review-row"><div><strong>'+esc(n.title)+'</strong><p>'+esc([n.compiled?'Compiled unit':n.date,n.type.split('/').pop().toUpperCase()].filter(Boolean).join(' · '))+'</p></div><a class="button small" href="'+esc(url('note-file',n.id))+'" target="_blank" rel="noopener noreferrer">Open note ↗</a></div>'
  ).join('')+'</section>').join('')||'<p>There are no verified notes to share yet.</p>')+'</div>';
}
export function personalHome(p,projects,cards,shortcuts){
 const section=(title,body)=>body?'<section class="section"><h2>'+title+'</h2>'+body+'</section>':'<section hidden></section>';
 const text=values=>values.filter(Boolean).map(v=>'<p>'+esc(v)+'</p>').join('');
 const links=shortcuts||'<div class="quick public-links"><a href="#projects">Projects ↗</a><a href="#notes">Notes ↗</a><a href="#articles">Articles ↗</a><a href="#gallery">Gallery ↗</a></div>';
 return '<div class="container"><section class="intro"><div class="intro-text"><div class="eyebrow">'+esc(p.headline||'Personal Workspace')+'</div><h1>'+esc(p.name)+'</h1>'+text([p.summary,p.location])+'</div>'+
  (p.photo?'<div class="hero-photo"><img src="'+esc(p.photo)+'" alt=""></div>':'')+'</section>'+links+
  section('Skills',text(p.skillsText.split('\n')))+section('Featured projects',cards?'<div class="grid3">'+cards+'</div><a class="text-link" href="#projects">View all projects ↗</a>':'')+
  section('Education',text([p.degree,p.college,[p.cgpa,p.asOf].filter(Boolean).join(' · ')]))+
  section('Project résumé',projects.map(row=>'<article class="resume-entry"><h3><a href="#project/'+row.id+'">'+esc(row.name)+'</a></h3><p>'+esc(row.summary)+'</p></article>').join(''))+
  section('Interests & goals',text([p.interests,p.goals]))+
  section('GitHub',p.githubUser?'<a class="button" href="https://github.com/'+esc(p.githubUser)+'" rel="noopener noreferrer" target="_blank">@'+esc(p.githubUser)+' ↗</a>':'')+'</div>';
}
