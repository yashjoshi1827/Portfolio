import {animate, stagger} from './vendor/anime.esm.min.js';

export function installMotion(){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const deviceReduced=navigator.userAgent.includes('StudioReducedMotion');
 if(deviceReduced)document.documentElement.classList.add('reduce-motion');
 const active=new Set();
 let observer,pressed,frame=0;
 const run=(targets,settings)=>{
   if(!targets||(!targets.nodeType&&!targets.length)||(deviceReduced||reduced.matches))return;
   const effect=animate(targets,{duration:350,ease:'out(3)',...settings,
    onComplete:effect=>{active.delete(effect);settings.onComplete?.(effect)}});
   active.add(effect);
 };
 const cancel=()=>{
   observer?.disconnect();
   for(const effect of active)effect.revert();
   active.clear();
   document.querySelectorAll('.touch-halo').forEach(el=>el.remove());
 };
 const updateScroll=()=>{
   frame=0;
   const progress=document.querySelector('.reading-progress');
   if(!progress)return;
   const range=document.documentElement.scrollHeight-innerHeight;
   progress.style.transform='scaleX('+(range>0?Math.min(1,Math.max(0,scrollY/range)):0)+')';
 };
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(updateScroll)};
 window.addEventListener('scroll',schedule,{passive:true});
 window.addEventListener('resize',schedule);
 if(window.ResizeObserver)new ResizeObserver(schedule).observe(document.getElementById('app'));
 function reveal(node,delay=0){
   run(node,{opacity:[.32,1],y:[16,0],delay,duration:410});
   run(node.querySelectorAll('.weekbars i'),{scaleY:[0,1],duration:530,delay:stagger(32,{start:delay})});
   run(node.querySelectorAll('.track i'),{scaleX:[0,1],duration:500,delay:stagger(15,{start:delay})});
   const arc=node.querySelector('.arc');
   if(arc)run(arc,{strokeDashoffset:[Number.parseFloat(arc.getAttribute('stroke-dasharray')),0],duration:650,delay});
 }
 function mount(same=false){
   cancel();schedule();
   const main=document.querySelector('#main');
   if(!main||(deviceReduced||reduced.matches)){pressed=null;return}
   if(same&&pressed){
     const cell=Array.from(main.querySelectorAll('[data-check]')).find(el=>el.dataset.check===pressed.check&&el.dataset.day===pressed.day);
     if(cell)run(cell,{scale:[.78,1],duration:320,ease:'outBack'});
     run(main.querySelector('.meter strong'),{scale:[.9,1],duration:260});
   }
   pressed=null;
   if(window.IntersectionObserver)observer=new IntersectionObserver((entries,source)=>{
     if(source!==observer||(deviceReduced||reduced.matches))return;
     let order=0;
     for(const {isIntersecting,target} of entries)if(isIntersecting){
       source.unobserve(target);
       reveal(target,Math.min(4,order++)*44);
     }
   },{rootMargin:'0px 0px -2% 0px'});
   // No hidden content if JavaScript pauses, printing begins or motion is disabled.
   const sections=main.querySelectorAll('.intro-text,.page-heading,.section-head,.skill-grid article,.project-card,.resume-entry,.panel,.record,.project-detail-header,.signal-path,.pdf-shelf,.d-block,.d-overview,.quick,.folders aside,.file-card,.section.two-col');
   let index=0;
   for(const node of sections){
     const rect=node.getBoundingClientRect();
     if(rect.top>=innerHeight)observer?.observe(node);
     else if(!same&&rect.bottom>0)reveal(node,Math.min(index++,4)*42);
   }
   const chip=main.querySelector('.silicon');
   if(chip&&!same){
     run(chip,{opacity:[0,1],duration:650});
     run(chip.querySelector('.die-cap'),{y:[-22,0],duration:790,ease:'out(4)'});
     run(chip.querySelectorAll('.trace'),{strokeDashoffset:[304,0],duration:1750,delay:stagger(47),loop:2,ease:'linear'});
   }
 }
 document.addEventListener('studio-render',event=>mount(event.detail.same));
 window.addEventListener('beforeprint',cancel);
 window.addEventListener('afterprint',()=>mount(true));
 reduced.addEventListener('change',()=>mount(true));
 const modal=document.querySelector('#modal');
 new MutationObserver(()=>{
   if(modal.open)run(modal.querySelectorAll('.modal-top,#modalBody'),{opacity:[.2,1],y:[10,0],duration:250,delay:stagger(30)});
 }).observe(modal,{attributes:true,attributeFilter:['open']});
 document.addEventListener('click',event=>{
   if((deviceReduced||reduced.matches))return;
   const el=event.target.closest('button,a,summary,[role="button"]');
   if(!el||el.disabled)return;
   pressed=el.dataset.check?{check:el.dataset.check,day:el.dataset.day}:null;
   if(event.detail&& !modal.open){
     const halo=document.createElement('span');
     halo.className='touch-halo';halo.setAttribute('aria-hidden','true');
     halo.style.left=event.clientX+'px';halo.style.top=event.clientY+'px';
     document.body.append(halo);
     run(halo,{scale:[.25,1.55],opacity:[.9,0],duration:355,onComplete:()=>halo.remove()});
   }
   if(!el.matches('.cell'))run(el,{scale:[.968,1],duration:210,ease:'out(3)'});
   if(el.id==="toggle-nav")requestAnimationFrame(()=>{
     const links=document.querySelectorAll('#all-sections:not([hidden]) a');
     if(links.length)run(links,{opacity:[.3,1],x:[-7,0],delay:stagger(25),duration:210});
   });
 },true);
}
