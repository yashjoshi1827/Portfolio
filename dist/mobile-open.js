const view = new URLSearchParams(location.search).get('view') || 'home';
const button=document.querySelector('#continue');
const fragment=new URLSearchParams(location.hash.slice(1));
const proof=fragment.get('return'),state=fragment.get('state');
if(proof){
 history.replaceState(null,'',location.pathname);
 const message=document.querySelector('main p');
 if(/^[\w-]{40,5000}$/.test(proof)&&/^pw41\.[\w-]{43}$/.test(state)){
  message.textContent='Continue in the app to finish signing in. If it hasn’t opened, tap below.';
  button.textContent='Return to Personal Workspace';
  const target='auth/return?state='+state+'&return='+proof;
  button.href='personalworkspace://'+target;
  // Chrome can require a user gesture. Keep a visible fallback in all browsers.
  if(/Android/i.test(navigator.userAgent))location.replace('intent://'+target+'#Intent;scheme=personalworkspace;package=dev.yash.personalworkspace;end');
 }else{
  message.textContent='This sign-in link is invalid. Start again from the app.';
  button.hidden=true;
 }
}else if (/^[a-z0-9/-]+$/.test(view))button.href='/#'+view;
