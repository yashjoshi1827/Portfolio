import {animate, stagger} from './vendor/anime.esm.min.js';

export function installMotion(){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const deviceReduced=navigator.userAgent.includes('StudioReducedMotion');
 if(deviceReduced)document.documentElement.classList.add('reduce-motion');
 const active=new Set();
 let observer,pressed,frame=0,previousTab,chipView;
 const allowed=()=>!deviceReduced&&!reduced.matches;
 const trackTab=(element)=>{
   const bounds=element?.getBoundingClientRect();
   return bounds?.width?{x:bounds.left,y:bounds.bottom-3,width:bounds.width}:null;
 };
 // Use a temporary underline so the active tab can cross a re-render without shifting layout.
 function switchTab(main,same){
   const before=previousTab;previousTab=null;
   if(!before||same)return;
   const end=trackTab(document.querySelector(before.selector));
   if(!end)return;
   const direction=Math.sign(end.x-before.x);
   if(Math.abs(end.y-before.y)<54){
    const line=document.createElement('span');line.className='tab-flight';line.setAttribute('aria-hidden','true');
    Object.assign(line.style,{top:end.y+'px',left:end.x+'px',width:end.width+'px'});
    document.body.append(line);
    run(line,{x:[before.x-end.x,0],scaleX:[before.width/end.width,1],opacity:[1,0],duration:430,onComplete:()=>line.remove()});
   }
   const panel=main.querySelector('.schedule,.folders,.table-scroll,.weekbars.large,.article-window,.record-list,.drive-layout');
   if(panel)run(panel,{x:[10*direction,0],duration:330});
 }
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
   document.querySelectorAll('.touch-halo,.tab-flight').forEach(el=>el.remove());
 };
 const updateScroll=()=>{
   frame=0;
   const progress=document.querySelector('.reading-progress');
   if(!progress)return;
   document.documentElement.classList.toggle('has-scroll',scrollY>6);
   if(chipView&&allowed()&&scrollY<innerHeight*1.5){
    chipView.style.translate='0 '+Math.min(scrollY*.075,28)+'px';
   }
   const range=document.documentElement.scrollHeight-innerHeight;
   progress.style.transform='scaleX('+(range>0?Math.min(1,Math.max(0,scrollY/range)):0)+')';
 };
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(updateScroll)};
 window.addEventListener('scroll',schedule,{passive:true});
 window.addEventListener('resize',schedule);
 if(window.ResizeObserver)new ResizeObserver(schedule).observe(document.getElementById('app'));
 function reveal(node,delay=0){
   const card=node.matches('.skill-grid article,.project-card,.record,.file-card');
   run(node,{opacity:[.32,1],y:[card?23:14,0],...(card?{scale:[.978,1]}:{}),delay,duration:card?520:385});
   const links=node.querySelectorAll(':scope > a,.filing-preview > a,.habit,.entry,.signal-path li,.actions .button');
   if(links.length)run([...links].slice(0,10),{opacity:[.36,1],y:[8,0],delay:stagger(34,{start:delay}),duration:330});
   const label=node.querySelector('.eyebrow');
   if(label)run(label,{x:[-9,0],duration:420,delay});
   run(node.querySelectorAll('.weekbars i'),{scaleY:[0,1],duration:530,delay:stagger(32,{start:delay})});
   run(node.querySelectorAll('.track i'),{scaleX:[0,1],duration:500,delay:stagger(15,{start:delay})});
   const arc=node.querySelector('.arc');
   if(arc)run(arc,{strokeDashoffset:[Number.parseFloat(arc.getAttribute('stroke-dasharray')),0],duration:650,delay});
 }
 function mount(same=false){
   cancel();schedule();
   if(chipView){chipView.style.translate='';chipView.style.removeProperty('--rx');chipView.style.removeProperty('--ry')}
   chipView=document.querySelector('.silicon');
   const main=document.querySelector('#main');
   if(!main||(deviceReduced||reduced.matches)){pressed=null;return}
   switchTab(main,same);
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
   const sections=main.querySelectorAll('.intro-text,.page-heading,.section-head,.skill-grid article,.project-card,.resume-entry,.panel,.record,.project-detail-header,.signal-path,.pdf-shelf,.d-block,.d-overview,.quick,.folders aside,.file-card,.section.two-col,.stat,.history,.subgroups');
   let index=0;
   for(const node of sections){
     const rect=node.getBoundingClientRect();
     if(rect.top>=innerHeight)observer?.observe(node);
     else if(!same&&rect.bottom>0)reveal(node,Math.min(index++,4)*42);
   }
   const chip=main.querySelector('.silicon');
   if(chip&&!same){
     run(chip.querySelectorAll('.chip-orbit'),{strokeDashoffset:[130,0],duration:2600,delay:stagger(95),ease:'out(3)'});
     run(chip,{opacity:[0,1],duration:650});
     run(chip.querySelector('.die-cap'),{y:[-22,0],duration:790,ease:'out(4)'});
     run(chip.querySelectorAll('.trace'),{strokeDashoffset:[304,0],duration:1750,delay:stagger(47),loop:2,ease:'linear'});
   }
 }
 document.addEventListener('pointermove',event=>{
   if(!chipView||event.pointerType!=='mouse'||!allowed()||!event.target.closest('.intro'))return;
   const box=chipView.getBoundingClientRect();
   if(!box.width)return;
   const tilt=(distance)=>Math.min(5,Math.max(-5,distance*8))+'deg';
   chipView.style.setProperty('--rx',tilt(.5-(event.clientY-box.top)/box.height));
   chipView.style.setProperty('--ry',tilt((event.clientX-box.left)/box.width-.5));
 },{passive:true});
 document.addEventListener('pointerout',e=>{
  if(chipView&&e.target.closest('.intro')&&!e.relatedTarget?.closest?.('.intro')){
   chipView.style.removeProperty('--rx');chipView.style.removeProperty('--ry');
  }
 });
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
   previousTab=null;
   for(const group of ['.daily-nav','#primary','.side','.subgroups','.folders aside']){
    if(!el.matches(group+' a'))continue;
    const selector=group+' a:is(.active,.selected)';
    const pos=trackTab(document.querySelector(selector));
    if(pos)previousTab={selector,...pos};
    break;
   }
   if(el.matches('.section-picker'))requestAnimationFrame(()=>{
    const items=document.querySelectorAll('.side.is-open a');
    if(items.length)run(items,{y:[-6,0],opacity:[.42,1],delay:stagger(16),duration:210});
   });
   if(el.matches('[data-theme-switch]'))requestAnimationFrame(()=>run(el,{rotate:[-52,0],duration:420}));
   if(el.matches('summary'))requestAnimationFrame(()=>{
    if(el.parentElement.open)run([...el.parentElement.children].slice(1),{opacity:[.25,1],y:[-7,0],duration:270});
   });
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
