import {animate, createTimeline, createAnimatable, stagger, splitText, eases} from '../../vendor/anime.esm.min.js';
const stage=document.querySelector('#stage'),controls=document.querySelector('#tools');
const entries={
 logo:['3D signal mark','Drag to orbit the voxel mark. Use Replay to rebuild it.'],
 compose:['Tween composition','Send several pulses in succession to add their motion together.'],
 magnet:['Character magnet','Move across the lettering, or focus the panel and use the arrow keys.'],
 ease:['Easing visualizer','Choose a curve to compare time on the horizontal axis with progress on the vertical axis.'],
 starter:['Animation starter','Replay a short sequence of translation, rotation and scaling.']
};
const id=location.hash.slice(1),[label,hint]=entries[id]||entries.starter;
document.querySelector('h1').textContent=label;document.title=label;document.querySelector('#hint').textContent=hint;
function button(label,action){const b=document.createElement('button');b.textContent=label;b.onclick=action;controls.append(b);return b}
if(id==='magnet'){
 stage.innerHTML='<div class="word">SIGNAL QUEST</div>';const split=splitText(stage.querySelector('.word'),{chars:true});const letters=split.chars.map(el=>createAnimatable(el,{x:300,y:300,ease:'out(3)'}));stage.tabIndex=0;stage.setAttribute('aria-label','Character magnet field');
 let x=.5,y=.5;
 const move=()=>{const w=stage.clientWidth,h=stage.clientHeight;letters.forEach((l,i)=>{const cx=w*(.12+.76*i/Math.max(1,letters.length-1)),dx=x*w-cx,dy=(y-.5)*h,dist=Math.hypot(dx,dy),pull=Math.max(0,1-dist/(w*.33));l.x(dx*pull*.64);l.y(dy*pull*.64)})};
 const reset=()=>letters.forEach(l=>{l.x(0);l.y(0)});
 stage.onpointermove=e=>{const r=stage.getBoundingClientRect();x=(e.clientX-r.left)/r.width;y=(e.clientY-r.top)/r.height;move()};stage.onpointerleave=reset;
 stage.onkeydown=e=>{const dx={ArrowLeft:-.08,ArrowRight:.08}[e.key]||0,dy={ArrowUp:-.12,ArrowDown:.12}[e.key]||0;if(dx||dy){e.preventDefault();x=Math.min(1,Math.max(0,x+dx));y=Math.min(1,Math.max(0,y+dy));move()}};
 button('Centre letters',reset);
}else if(id==='ease'){
 const select=document.createElement('select');select.setAttribute('aria-label','Easing curve');for(const k of ['linear','inQuad','outQuad','inOutSine','outBack','outBounce'])select.add(new Option(k,k));controls.append(select);
 stage.innerHTML='<svg class="graph" viewBox="-15 -18 250 178" role="img" aria-label="Easing curve and moving sample"><path d="M10 5v130h210" fill="none" stroke="#68745c"/><path id="curve" fill="none" stroke="#c7aef8" stroke-width="3"/><circle r="6" fill="#c3f778"/></svg>';
 let current;const play=()=>{current?.cancel();const fn=eases[select.value]||((t)=>t),d=Array.from({length:101},(_,i)=>(i?'L':'M')+(10+2.1*i)+' '+(135-120*fn(i/100))).join(' ');stage.querySelector('#curve').setAttribute('d',d);const p={t:0},dot=stage.querySelector('circle');current=animate(p,{t:1,ease:'linear',duration:1600,onUpdate:()=>{dot.setAttribute('cx',10+p.t*210);dot.setAttribute('cy',135-fn(p.t)*120)}})};select.onchange=play;button('Replay',play);play();
}else if(id==='compose'){
 stage.innerHTML='<div class="pulse"></div>';const ball=stage.firstChild;let sign=1;
 const pulse=()=>{sign*=-1;animate(ball,{x:[0,sign*82,0],y:[0,-36,0],scale:[1,1.6,1],composition:'blend',duration:1250,ease:'inOutSine'})};
 button('Add pulse',pulse);pulse();
}else if(id==='logo'){
 const three=await import('../threejs/transforms/three-runtime.min.js');
 const mask=['0011110','0110010','1100100','1001000','1111010','0010110','0011100'];
 let renderer;try{renderer=new three.WebGLRenderer({alpha:true,antialias:true})}catch{}
 if(renderer){
  const scene=new three.Scene(),camera=new three.PerspectiveCamera(38,1,.1,100);camera.position.set(1.5,1,14);
  stage.append(renderer.domElement);renderer.setPixelRatio(Math.min(devicePixelRatio,2));const orbit=new three.OrbitControls(camera,renderer.domElement);orbit.enableZoom=false;
  scene.add(new three.AmbientLight(0xffffff,1.3));const sun=new three.DirectionalLight(0xffffff,2);sun.position.set(3,4,6);scene.add(sun);
  const geo=new three.BoxGeometry(.9,.9,.9),mat=new three.MeshStandardMaterial({color:0xc3f778}), cubes=[];
  mask.forEach((row,y)=>[...row].forEach((on,x)=>{if(on==='1'){const m=new three.Mesh(geo,mat);m.position.set(x-3,3-y,0);scene.add(m);cubes.push(m)}}));
  const size=()=>{camera.aspect=stage.clientWidth/stage.clientHeight;camera.updateProjectionMatrix();renderer.setSize(stage.clientWidth,stage.clientHeight,false)};new ResizeObserver(size).observe(stage);size();
  renderer.setAnimationLoop(()=>renderer.render(scene,camera));let a;const play=()=>{a?.cancel();a=three.animate(cubes,{z:[-4,0],rotateY:[-180,0],scale:[.1,1],delay:stagger(27),duration:950,ease:'out(3)'})};button('Replay',play);play();
 }else{stage.innerHTML='<img class="sig" src="../../quest-assets/mark.svg" alt="Signal Quest mark">';const play=()=>animate(stage.firstChild,{rotateY:[-90,0],scale:[.65,1],duration:900});button('Replay',play);document.querySelector('#hint').textContent='This browser is displaying the 2D version of the signal mark.';play()}
}else{
 stage.innerHTML='<div class="tile"></div>';const tile=stage.firstChild;let line;const play=()=>{line?.revert();line=createTimeline().add(tile,{x:[-75,75],rotate:[0,135],duration:750,ease:'inOutSine'}).add(tile,{scale:[1,1.45,1],borderRadius:['8px','45%','8px'],duration:550}).add(tile,{x:0,rotate:180,duration:550,ease:'out(3)'})};button('Replay',play);play();
}
