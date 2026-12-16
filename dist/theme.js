(()=>{
 const key='portfolio-appearance',root=document.documentElement;
 const system=matchMedia('(prefers-color-scheme: light)');
 const native=navigator.userAgent.match(/StudioTheme\/(light|dark)/);
 const read=()=>{try{return localStorage.getItem(key)}catch{return null}};
 function apply(mode){
  const light=mode==='light';
  root.dataset.theme=light?'light':'dark';
  document.querySelector('meta[name="theme-color"]').content=light?'#f4f8fe':'#070e1c';
  const button=document.querySelector('[data-theme-switch]');
  if(button){
   button.title=light?'Switch to dark mode':'Switch to light mode';
   button.setAttribute('aria-label',button.title);
  }
 }
 const preferred=()=>native?.[1]||read()||(system.matches?'light':'dark');
 apply(preferred());
 addEventListener('storage',e=>{if(e.key===key&&!native)apply(preferred())});
 system.addEventListener('change',()=>{if(!native&&!read())apply(preferred())});
 document.addEventListener('studio-render',()=>apply(root.dataset.theme));
 document.addEventListener('click',e=>{
  if(!e.target.closest('[data-theme-switch]'))return;
  const value=root.dataset.theme==='light'?'dark':'light';
  apply(value);try{localStorage.setItem(key,value)}catch{}
 });
 if(native)window.studioTheme=apply;
})();
