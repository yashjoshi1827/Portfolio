import {activityOverview,bindActivityFilter} from './member-usage.js';
import {call,flushWorkspace} from './studio-sync.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=value=>new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});

// Explain the selected permission before directing the visitor to Google.
const explanations={
 login:['Verify your Google account','Google shares your verified email address and an account identifier. We store a sign-in record even if you leave before requesting access. The owner reviews registration requests separately.'],
 recover:['Verify your account for recovery','Google shares your verified email address and account identifier so we can match your sign-in record and let you reset your password.'],
 'member-drive':['Connect your Google Drive','Personal Workspace reads and updates private app data and files it creates or you authorize. An encrypted connection lets the server sync your work and serve items you share, even when you are signed out. The owner can read notes you submit for review.'],
 folders:['Connect Drive folders','Personal Workspace uses private app data and authorized Drive files to sync the workspace and provide the content you choose to share. Your encrypted connection allows continued access after you sign out.'],
 gmail:['Send payment emails','Only the owner can connect Gmail. We verify the sender address and store an encrypted connection. Each confirmed request sends the registered email address, amount, due date and the payment instructions you enter to Gmail for delivery. This permission cannot read your inbox.']
};
export function confirmGoogle(action){
 if(!Object.hasOwn(explanations,action)||document.getElementById('googleConsent'))return Promise.resolve(false);
 const [title,notice]=explanations[action];
 const dialog=document.createElement('dialog');
 dialog.id='googleConsent';
 dialog.setAttribute('aria-labelledby','consentTitle');
 dialog.setAttribute('aria-describedby','consentText');
 dialog.innerHTML='<div class="eyebrow">Personal Workspace</div><h2 id="consentTitle">'+esc(title)+'</h2>'+
  '<p id="consentText">'+esc(notice)+'</p><p class="policy-info"><a href="/privacy.html" target="_blank" rel="noopener noreferrer">Privacy Policy</a> · <a href="/terms.html" target="_blank" rel="noopener noreferrer">Terms of Service</a></p>'+
  '<form method="dialog" class="actions"><button class="button quiet" value="cancel" autofocus>Cancel</button>'+
  '<button class="button primary" value="continue">Continue to Google</button></form>';
 document.body.append(dialog);
 return new Promise(resolve=>{
  dialog.addEventListener('close',()=>{dialog.remove();resolve(dialog.returnValue==='continue')},{once:true});
  dialog.showModal();
 });
}

export function credentials(session={}){
 const reset=session.status==='reset',setup=reset||session.status==='setup';
 const action=setup?'set-password':'password-login';
 const login=esc(session.loginId);
 return '<form id="credentials" method="post" action="/api/portfolio?action='+action+'" class="access-form" data-method="'+action+'">'+
  '<label>Login ID<input name="loginId" value="'+login+'" autocomplete="username" autocapitalize="none" spellcheck="false" minlength="4" maxlength="32" required '+(login?'readonly':'')+'></label>'+
  (setup&&!reset?'<small>4–32 letters, digits, dots, dashes or underscores. Your ID stays the same after setup.</small>':'')+
  '<label>'+(setup?'New password':'Password')+'<input name="password" type="password" autocomplete="'+(setup?'new-password':'current-password')+'" required maxlength="256" '+(setup?'minlength="15"':'')+'></label>'+
  (setup?'<small>Use at least 15 characters. Leave your login ID out of the password.</small><label>Confirm password<input name="confirm" type="password" autocomplete="new-password" required maxlength="256"></label>':'')+
  '<p role="alert"></p><button class="button primary" type="submit">'+(setup?(reset?'Save new password':'Create login'):'Sign in')+'</button>'+
  (setup?'':'<a class="text-link" href="/api/portfolio?action=recover">Forgot your ID or password? Verify with Google</a>')+'</form>';
}
function reload(path){
 history.replaceState(null,'',path);
 location.reload();
}
export function bindCredentials(){
 const form=document.querySelector('#credentials');
 if(!form)return;
 form.onsubmit=async event=>{
  event.preventDefault();
  const {loginId,password,confirm}=Object.fromEntries(new FormData(form));
  const button=form.querySelector('button'),status=form.querySelector('[role=alert]');
  button.disabled=true;
  status.textContent='';
  try{
   if(confirm!==undefined&&password!==confirm)throw Error('The passwords do not match.');
   const data=await call(form.dataset.method,'POST',{loginId,password});
   if(data.loginId){
    form.reset();
    reload('/#workspace?login=created');
   }else{
    const target=location.hash.split('?')[0];
    reload(/^#(?:tools\/(?:calendar|grid|insights|today)|workspace\/[a-z-]+)$/.test(target)?'/'+target:'/#tools/today');
   }
  }catch(error){status.textContent=error.message;button.disabled=false}
 };
}
export function requestPage(session){
 const extra={
  setup:['Create your login','Your request is approved. Choose your login ID and password, then sign in to connect Drive.'],
  reset:['Reset your password','Google verified your account. Resetting ends earlier sessions and viewer links. Sign in again with the new password.'],
  password:['Member sign-in','Use your login ID and password to open your workspace.'],
  paused:['Access paused','Contact the site owner to resume your access. Your Drive files are unchanged.'],
  discontinued:['Access discontinued','Contact the site owner about reactivation. Your Drive files are unchanged.'],
  deleting:['Removing access','Please sign out. Your Drive files will stay in your account.']
 };
 if(Object.hasOwn(extra,session.status)){
  const [title,description]=extra[session.status];
  return '<main id="main" class="container section sign-in"><section class="panel"><div class="eyebrow">Personal Workspace</div><h1>'+title+'</h1><strong>'+esc(session.email)+'</strong><p>'+description+'</p>'+
   (['password','setup','reset'].includes(session.status)?credentials(session):'')+
   '<button class="button quiet" data-action="studio-signout">Sign out</button></section></main>';
 }
 const heading={pending:'Awaiting approval',declined:'Request declined',register:'Request access',connect:'Connect your Drive'};
 const descriptions={
  pending:'The site owner received your request. Check back here after approval.',
  declined:'You can correct your details and submit another request.',
  register:'The site owner reviews your registered email, real name and display name. Only your display name appears on your viewer page.',
  connect:'Your account is approved. Connect the same Google account to save your projects, notes and files in your Drive.'
 };
 const action=session.status==='pending'?'<a class="button" href="/api/portfolio?action=login">Verify again</a>':
  session.status==='connect'?'<a class="button primary" href="/api/portfolio?action=member-drive">Connect Google Drive</a>'+
   '<details class="consent-help"><summary>Google shows “Access blocked”?</summary><p>If Google says the app is being tested, ask the owner to add '+esc(session.email)+' to Google’s test users. Then retry here with that account. Your workspace approval stays in place.</p></details>':
  '<form class="identity access-form" id="requestForm"><p class="policy-info">The owner receives your verified email and both names to review this request.</p><label>Real name<input name="realName" autocomplete="name" maxlength="100" required></label><label>Display name<input name="name" maxlength="65" required></label><button class="button primary">Send request</button><p role="alert"></p></form>';
 return '<main id="main" class="container section sign-in"><section class="panel"><div class="eyebrow">Personal Workspace</div><h1>'+heading[session.status]+'</h1><strong>'+esc(session.email)+'</strong><p>'+descriptions[session.status]+'</p>'+action+' <button class="button quiet" data-action="studio-signout">Sign out</button><p class="policy-info"><a href="/privacy.html">Privacy Policy</a> · <a href="/terms.html" target="_blank" rel="noopener noreferrer">Terms of Service</a></p></section></main>';
}
export function bindRequest(){
 bindCredentials();
 const form=document.querySelector('#requestForm');
 if(!form)return;
 form.onsubmit=async event=>{
  event.preventDefault();
  form.querySelector('button').disabled=true;
  try{
   await call('request-access','POST',Object.fromEntries(new FormData(form)));
   reload('/#workspace');
  }catch(error){
   form.querySelector('[role=alert]').textContent=error.message;
   form.querySelector('button').disabled=false;
  }
 };
}
export function sharePanel(){
 return '<section class="panel share-panel"><div><div class="eyebrow">Viewer mode</div><h2>Share your work</h2><p>Anyone with the link can view your selected projects, approved notes and shared files for 12 hours. Edits appear after Drive sync.</p></div><div class="actions"><button class="button primary" id="generateViewer">Generate 12-hour link</button><button class="button" type="button" id="revokeViewers">Revoke all viewer links</button></div><div hidden id="viewerResult"><label>Viewer URL<input readonly type="url"></label><button class="button" type="button">Copy link</button></div><div role="status"></div></section>';
}
export function bindShare(){
 const trigger=document.querySelector('#generateViewer');
 if(!trigger)return;
 const host=trigger.closest('section'),result=host.querySelector('#viewerResult'),status=host.querySelector('[role=status]');
 const input=result.querySelector('input'),copy=result.querySelector('button');
 const revoke=host.querySelector('#revokeViewers');
 const busy=value=>{trigger.disabled=value;revoke.disabled=value;copy.disabled=value};
 revoke.onclick=async()=>{
  if(!confirm('Revoke all viewer links for your workspace? This stops new requests through old links. Public pages, direct Drive shares and saved copies are unaffected.'))return;
  busy(true);
  status.textContent='Revoking viewer links…';
  try{
   await call('revoke-viewers','POST');
   result.hidden=true;
   input.value='';
   status.textContent='All previous viewer links are revoked. You can generate a new link at any time.';
  }catch(error){status.textContent=error.message}
  finally{busy(false)}
 };
 trigger.onclick=async()=>{
  busy(true);
  status.textContent='Checking Drive…';
  try{
   await flushWorkspace();
   const data=await call('viewer-link','POST');
   result.hidden=false;
   input.value=data.url;
   copy.textContent='Copy link';
   status.textContent='Expires '+time(data.expires);
  }catch(error){status.textContent=error.message}
  finally{busy(false)}
 };
 copy.onclick=async()=>{
  try{await navigator.clipboard.writeText(input.value);copy.textContent='Copied'}
  catch{input.select();status.textContent='Copy the selected link.'}
 };
}
function gmailSetup(modal,gmail){
 const missing=gmail.missing?.length?gmail.missing:['GMAIL_CLIENT_ID','GMAIL_CLIENT_SECRET'];
 modal('Connect Gmail','<p>Your sender needs a one-time setup. Your regular Google sign-in stays separate.</p>'+
  '<ol class="sender-guide"><li>In a separate Google Cloud project, <a class="text-link" href="https://console.cloud.google.com/apis/library/gmail.googleapis.com" target="_blank" rel="noopener noreferrer">enable Gmail API</a>. Configure the audience and add '+esc(gmail.sender)+' as a test user if testing.</li>'+
  '<li>Create a <a class="text-link" href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noopener noreferrer">Web application client</a> and add this exact redirect URI.<code>'+esc(location.origin)+'/api/portfolio?action=gmail-callback</code></li>'+
  '<li>In Vercel → Project → Settings → Environment Variables, set the matching sender credentials for Production. Missing here <strong>'+esc(missing.join(', '))+'</strong>. Keep the secret in Vercel only.</li>'+
  '<li>Redeploy, reload the register and select Connect Gmail again to authorize sending.</li></ol>');
}
function senderPanel(gmail){
 const notices={
  timeout:'The connection expired or the owner session changed. Start again here.',
  cancelled:'Google did not grant access. If the Gmail project is in Testing, add the owner as a test user.',
  client:'Check the Gmail client ID and secret in Vercel.',
  identity:'Google could not verify the sender. Try connecting again.',
  permission:'Grant permission to send email and try again.',
  owner:'Use the same Google account as the site owner.',
  reconnect:'Reconnect Gmail and confirm the callback address in Google Cloud.',
  unavailable:'Gmail could not be connected. Check the owner Drive connection and try again.'
 };
 const code=new URLSearchParams(location.hash.split('?')[1]).get('gmail');
 const error=Object.hasOwn(notices,code)?notices[code]:'';
 const setup=!gmail.configured?'<p class="warning">Sender setup required. Select Connect Gmail for the missing settings.</p>':'';
 const connect='<button class="button small primary" data-gmail="connect">'+(gmail.connected?'Reconnect Gmail':'Connect Gmail')+'</button>';
 const remove=gmail.stored?'<button class="button small" data-gmail="disconnect">Disconnect</button>':'';
 return '<section class="gmail-box"><div class="eyebrow">Payment emails</div><h3>'+esc(gmail.sender)+'</h3>'+
  '<p>'+(gmail.connected?'Gmail connected. Confirm each request before sending.':'Connect your Gmail account to send payment requests. Only the owner can do this.')+'</p>'+
  setup+(error?'<p role="status" class="warning">'+esc(error)+'</p>':'')+'<div class="actions">'+connect+remove+'</div>'+
  '<p class="policy-info">Disconnect removes the saved sender credential. To revoke Google access, open <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">Google Account connections</a>.</p>'+
  '<details class="consent-help"><summary>Google setup and blocked sign-ins</summary>'+
  '<p>For payment emails, enable the Gmail API in the sender project. Set this web client redirect address exactly.</p><code>'+esc(location.origin)+'/api/portfolio?action=gmail-callback</code>'+
  '<p>For a member blocked by Google’s testing screen, choose the original sign-in and Drive project under <a class="text-link" href="https://console.cloud.google.com/auth/audience" target="_blank" rel="noopener noreferrer">Google Auth Platform → Audience</a>. Add their Google email under Test users or publish the app when ready. This is separate from approving them here.</p></details></section>';
}
export function registerPanel(){
 return '<section class="register panel"><div class="eyebrow">Personal Workspace WEBAPP · Owner only</div><h2>Members &amp; note requests</h2><div id="ownerRegister" aria-live="polite">Loading the register…</div></section>';
}
export async function bindRegister(modal){
 const host=document.querySelector('#ownerRegister');
 if(!host)return;
 try{
  const {users,reviews,gmail}=await call('register');
  const controls=(kind,i)=>['approved','declined'].map(d=>'<button class="button small '+(d==='approved'?'primary':'quiet')+'" data-review="'+kind+'" data-index="'+i+'" data-choice="'+d+'">'+(d==='approved'?'Approve':'Decline')+'</button>').join('');
  const rows=users.map((u,i)=>{
   const button=(op,label)=>'<button class="button small" data-manage="'+op+'" data-index="'+i+'">'+label+'</button>';
   const active=['approved','paused','discontinued'].includes(u.status);
   const actions=(u.status==='pending'?controls('account',i):'')+(active?
    (u.status==='approved'?button('pause','Pause'):button('resume','Reactivate'))+
    (u.status!=='discontinued'?button('discontinue','Discontinue'):'')+
    button('reset','Require password reset')+button('payment','Email payment request'):'')+
    button('delete',u.status==='deleting'?'Retry deletion':'Delete');
   return '<article class="member-line"><div><strong>'+esc(u.realName)+'</strong> <span class="note-status">'+esc(u.status)+'</span>'+
    '<p>'+esc(u.email)+' · Display name '+esc(u.name)+'</p>'+
    (u.payment?'<small>Last payment email accepted · ₹'+esc(u.payment.amount)+' · Due '+esc(u.payment.due)+' · '+esc(time(u.payment.at))+'</small>':'')+
    '</div><div class="actions">'+actions+'</div></article>';
  });
  const notes=reviews.map((r,i)=>{
   const applicant=users.find(u=>u.id===r.account);
   const params=new URLSearchParams({action:'review-open',account:r.account,kind:r.kind,id:r.id,fingerprint:r.fingerprint});
   const open=r.kind==='writing'?'<button class="button small" data-read="'+i+'">Read</button>':'<a class="button small" target="_blank" rel="noopener noreferrer" href="/api/portfolio?'+esc(params)+'">Review file ↗</a>';
   return '<div class="review-row"><div><strong>'+esc(r.title)+'</strong><p>'+esc(applicant?.name)+' · '+esc(applicant?.email)+'</p></div><div class="actions">'+open+controls('note',i)+'</div></div>';
  });
  host.innerHTML=activityOverview(users)+senderPanel(gmail)+'<h3>Notes awaiting review ('+notes.length+')</h3>'+notes.join('')+'<h3>Registered users ('+rows.length+')</h3>'+
   (rows.length?rows.join(''):'<p>New account requests will appear here.</p>')+'<p role="alert"></p>';
  bindActivityFilter(host);
  host.onclick=async e=>{
   const button=e.target.closest('button');
   if(!button)return;
   button.disabled=true;
   try{
    const d=button.dataset;
    if(d.gmail==='connect'){
     if(!gmail.configured)return gmailSetup(modal,gmail);
     if(!await confirmGoogle('gmail'))return;
     await flushWorkspace();
     if(/PortfolioStudioMobile\/4\.[123]\b/.test(navigator.userAgent)){
      location.assign('/api/portfolio?action=gmail-connect');
      return;
     }
     const {url}=await call('gmail-connect','POST');
     location.assign(url);
     return;
    }
    if(d.gmail==='disconnect'){
     if(!confirm('Remove the saved Gmail connection from this workspace? You can also revoke permission in your Google account.'))return;
     await call('gmail-disconnect','POST');
     return await bindRegister(modal);
    }
    if(d.manage){
     const u=users[Number(d.index)],op=d.manage;
     if(op==='payment')return paymentForm(modal,u,gmail);
     const explain={
      delete:'Delete the login, Drive connection, register entry and note approvals? The member keeps their own Drive files. A new request will require approval.',
      pause:'Pause access until you reactivate this member? Existing sessions and viewer links will stop working.',
      discontinue:'Discontinue access and keep this entry for future reactivation? Existing sessions and viewer links will stop working.',
      resume:'Reactivate access? The member will need to sign in again.',
      reset:'Invalidate the password, existing sign-ins and viewer links? The member will need to verify with Google and set a new password.'
     };
     if(!confirm(u.email+'\\n\\n'+explain[op]))return;
     await call('manage-account','POST',{id:u.id,operation:op});
     return await bindRegister(modal);
    }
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

function paymentForm(modal,user,gmail){
 if(!gmail.configured)return gmailSetup(modal,gmail);
 if(!gmail.connected)return modal('Connect Gmail first','<p>Use the Payment emails panel above the member list to connect your sender account.</p>');
 modal('Email payment request','<form class="access-form" id="paymentRequest" method="post" autocomplete="off"><p>From '+esc(gmail.sender)+'<br>To <b>'+esc(user.email)+'</b></p>'+
  '<label>Amount (₹)<input type="number" name="amount" min="0.01" max="9999999.99" step="0.01" required></label>'+
  '<label>Due date<input name="due" type="date" required></label>'+
  '<fieldset class="pay-destinations"><legend>How they can pay</legend><p>Enter one or more options. The recipient chooses how to pay.</p>'+
  '<label>UPI ID<input name="upi" placeholder="name@bank" maxlength="100" autocapitalize="none" spellcheck="false"></label>'+
  '<details><summary>Bank transfer</summary><label>Account holder<input name="holder" maxlength="100"></label><label>Bank name<input name="bank" maxlength="100"></label>'+
  '<label>Account number<input name="account" inputmode="numeric" pattern="[0-9]{6,20}" maxlength="20"></label>'+
  '<label>IFSC<input name="ifsc" placeholder="ABCD0123456" maxlength="11" autocapitalize="characters"></label></details>'+
  '<details><summary>Payment link (optional)</summary><label>HTTPS link<input name="url" type="url" placeholder="https://" maxlength="1500"></label></details></fieldset>'+
  '<small>Only include receiving details. Never enter a PIN, password or OTP. Confirm payment separately.</small>'+
  '<p role="status"></p><button type="submit" class="button primary">Send payment email</button></form>');
 const form=document.querySelector('#paymentRequest'),button=form.querySelector('button'),status=form.querySelector('[role=status]');
 form.onsubmit=async e=>{
  e.preventDefault();
  const data=Object.fromEntries(new FormData(form));
  if(!data.upi?.trim()&&!data.account?.trim()&&!data.url?.trim()){status.textContent='Enter a UPI ID, bank transfer details or payment link.';return}
  const summary=[data.upi,data.holder,data.bank,data.account,data.ifsc,data.url].filter(Boolean).join('\n');
  if(!confirm('Email ₹'+data.amount+' due '+data.due+' to '+user.email+'?\n\n'+summary+'\n\nConfirm the payee details before sending.'))return;
  button.disabled=true;
  status.textContent='Sending…';
  try{
   const result=await call('payment-request','POST',{id:user.id,...data});
   status.textContent=result.unrecorded?'Gmail accepted the email. The register could not be updated. Check Sent before retrying.':
    result.duplicate?'Already requested in the last 24 hours. No second email was sent.':'Gmail accepted the request. Check your Sent folder.';
   button.hidden=true;
   await bindRegister(modal);
  }catch(error){button.disabled=false;status.textContent=error.message}
 };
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
