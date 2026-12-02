import {
  animate, createAnimatable, createDraggable, createDrawable, createLayout,
  createMotionPath, createScope, createTimeline, createTimer, engine, onScroll,
  scrambleText, splitText, spring, stagger, waapi,
} from './vendor/anime.esm.min.js';

export const studies = [
  ['array', 'Phased array', 'Stagger · timeline', 'A timing offset sends a wave across the array. Replay to see the phase shift travel.'],
  ['trace', 'Trace a circuit', 'SVG · motion path', 'Two copper traces connect the pads. Watch a pulse follow the upper trace from input to output.'],
  ['tuner', 'Spring tuner', 'Draggable · spring', 'Drag the pickup across the rail, or focus it and use the arrow keys. Home and End jump to either end.'],
  ['type', 'Packet decoder', 'Text · timeline', 'A binary payload resolves into a message. Each character settles on its own clock.'],
  ['layout', 'Patch matrix', 'Auto layout · easing', 'Repatch the four channels to move between series and parallel arrangements.'],
  ['carrier', 'Carrier sweep', 'WAAPI · transforms', 'Three carriers sweep across the same interval with linear, accelerating and decelerating timing.'],
  ['probe', 'Vector probe', 'Animatable · scope', 'Move across the panel to steer the probe. You can also focus the panel and use the arrow keys.'],
  ['scroll', 'Scroll sampler', 'Scroll observer · events', 'Scroll inside the instrument to scan its frequency bands. Focus the scale to use Page Down or the arrow keys.'],
  ['clock', 'Sampling clock', 'Timer · engine', 'The timer steps through 16 samples. The readout follows the same clock as the highlighted sample.'],
];

const markup = (count, draw) => Array.from({length: count}, (_, i) => draw(i)).join('');
const bound = (value, min, max) => Math.min(max, Math.max(min, value));
const pathA = 'M32 82 H95 L127 50 H198 L224 76 H299 L324 51 H420 L443 74 H524';
const pathB = 'M32 109 H108 L136 137 H181 L212 106 H294 L328 140 H403 L437 106 H524';
const svg = (children, name) => `<svg viewBox="0 0 560 192" role="img" aria-label="${name}">${children}</svg>`;

function scene(id) {
  switch (id) {
    case 'array': {
      const pins = markup(45, i => {
        const x = 14 + i * 12;
        const h = 9 + 63 * (.5 + .5 * Math.sin(i * .4 - 1.2)) * (.64 + .36 * Math.sin(i * .16));
        return `<g class="mb-pin" style="transform-origin:${x}px 98px"><line x1="${x}" x2="${x}" y1="${98-h}" y2="${98+h}" stroke-width="3" stroke-linecap="round"/><circle cx="${x}" cy="${98-h}" r="2.8"/></g>`;
      });
      return svg(pins, 'An array of vertical elements with a sinusoidal envelope');
    }
    case 'trace': {
      const pads = [[32,82],[524,74],[32,109],[524,106]].map(([x,y])=>`<circle class="mb-pad" cx="${x}" cy="${y}" r="6"/>`).join('');
      return svg(`<g fill="none" stroke-width="2.5" stroke-linejoin="round"><path data-line="a" class="mb-ink" d="${pathA}"/><path data-line="b" class="mb-lime" d="${pathB}"/></g>${pads}<circle class="mb-packet" fill="currentColor" r="4" cx="0" cy="0" transform="translate(32 82)"/>`, 'Two routed PCB traces and four contact pads');
    }
    case 'tuner':
      return '<div class="mb-tuner"><div class="mb-ticks"></div><div class="mb-track"><button class="mb-handle" type="button" role="slider" aria-label="Pickup position" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></button></div><div class="mb-scale"><span>0%</span><output>0%</output><span>100%</span></div></div>';
    case 'type':
      return '<div class="mb-decoder" aria-label="Signal locked. Packet accepted."><span aria-hidden="true" class="mb-word">SIGNAL LOCKED</span><span aria-hidden="true" class="mb-code">PACKET ACCEPTED</span></div>';
    case 'layout':
      return '<div class="mb-matrix">' + ['A','B','C','D'].map(x=>`<div>${x}</div>`).join('')+'</div>';
    case 'carrier':
      return '<div class="mb-carriers" aria-label="Comparison of three carrier speeds">' + ['Linear','Ease in','Ease out'].map(label=>`<div class="mb-carrier"><span>${label}</span><i><b></b></i></div>`).join('')+'</div>';
    case 'probe':
      return '<div class="mb-field" tabindex="0" role="group" aria-label="Probe field. Arrow keys move the probe."><div aria-hidden="true" class="mb-cross"></div><output>0, 0</output></div>';
    case 'scroll':
      return '<div class="mb-scroller" tabindex="0" role="region" aria-label="Scrollable frequency scan"><div class="mb-bandlist">'+markup(8,i=>`<div class="mb-band"><span>${[64,128,256,512,1024,2048,4096,8192][i]} Hz</span><i style="--amp:${[22,47,70,85,61,40,27,13][i]}%"></i></div>`)+'</div></div><div class="mb-scan-progress" aria-hidden="true"><i></i></div>';
    case 'clock':
      return '<div class="mb-clock"><div class="mb-clock-label"><output>00 / 16</output><span>SAMPLES</span></div><div class="mb-samples">'+markup(16,()=>'<i></i>')+'</div></div>';
  }
}

function play(id, panel, run, scope, signal, finish) {
  const one = selector => panel.querySelector(selector);
  const many = selector => [...panel.querySelectorAll(selector)];
  const listen = (target, type, cb) => target.addEventListener(type, cb, {signal});
  if (id === 'array' && run) {
    const pins = many('.mb-pin');
    createTimeline({onComplete: finish}).add(pins, {
      scaleY: [{to: .16, duration: 280}, {to: 1.35, duration: 380}, {to: 1, duration: 360}],
      ease: 'inOutSine',
    }, stagger(23, {from: scope.matches.narrow ? 'center' : 'first'}));
  }
  if (id === 'trace' && run) {
    const trace = one('[data-line="a"]');
    const packet = one('.mb-packet');
    packet.removeAttribute('transform');
    createTimeline({onComplete: finish}).add(createDrawable(many('[data-line]')), {
      draw: ['0 0','0 1'], ease: 'inOutSine', duration: 1120, delay: stagger(120),
    }, 0).add(packet, {...createMotionPath(trace), duration: 1820, ease:'inOutSine'}, 200);
  }
  if (id === 'tuner') {
    const handle = one('.mb-handle');
    const track = one('.mb-track');
    const width = () => Math.max(track.clientWidth - handle.offsetWidth, 1);
    let position = 0;
    function show(value) {
      position = Math.round(bound(value, 0, 100));
      handle.setAttribute('aria-valuenow', String(position));
      one('output').textContent = position + '%';
    }
    const drag = run ? createDraggable(handle, {
      container: track, y: false, releaseEase: spring({duration: 460, bounce: .35}),
      onUpdate: self => show(self.x / width() * 100),
    }) : null;
    function place(value) {
      const x = width() * value / 100;
      if (drag) { drag.stop(); drag.x = x; }
      else handle.style.transform = `translateX(${x}px)`;
      show(value);
    }
    listen(handle, 'keydown', event => {
      const values = {ArrowLeft: position - 5, ArrowRight: position + 5, ArrowDown: position - 5, ArrowUp: position + 5, Home: 0, End: 100};
      if (!(event.key in values)) return;
      event.preventDefault();
      place(bound(values[event.key], 0, 100));
    });
    if (!run) {
      const direct = event => {
        const rect = track.getBoundingClientRect();
        place(bound(100 * (event.clientX-rect.left-handle.offsetWidth/2) / width(),0,100));
      };
      listen(track, 'pointerdown', event => { track.setPointerCapture(event.pointerId); direct(event); });
      listen(track, 'pointermove', event => { if(track.hasPointerCapture(event.pointerId)) direct(event); });
    }
  }
  if (id === 'type' && run) {
    const message = splitText(one('.mb-word'), {chars:true, accessible:false});
    createTimeline({onComplete: finish})
      .add(message.chars, {opacity:[.15,1], y:['.25em','0em'], duration:410, ease:'outQuad'}, stagger(42))
      .add(one('.mb-code'), {textContent:scrambleText({chars:'01',override:true, duration:1000})}, 430);
  }
  if (id === 'layout') {
    const matrix = one('.mb-matrix');
    const layout = run ? createLayout(matrix, {duration:500, ease:spring({duration:500, bounce:.13})}):null;
    function patch() {
      const toggle = () => matrix.classList.toggle('mb-parallel');
      if (layout) { layout.update(toggle); } else { toggle(); }
    }
    listen(one('.mb-interact'), 'click', () => scope.execute(patch));
    if (run) patch();
  }
  if (id === 'carrier' && run) {
    const dots = many('.mb-carrier b');
    dots.forEach((dot,i)=>{
      const delta = Math.max(0, dot.parentElement.clientWidth - dot.offsetWidth);
      const options = {duration:1600,ease:['linear','inQuad','outQuad'][i], onComplete: i===2 ? finish : undefined};
      if (typeof Element.prototype.animate === 'function') {
        waapi.animate(dot, {translateX:[0,delta], ...options});
      } else {
        animate(dot, {x:[0,delta], ...options});
      }
    });
  }
  if (id === 'probe') {
    const field = one('.mb-field');
    const cross = one('.mb-cross');
    const follow = run ? createAnimatable(cross,{x:170, y:170, ease:'outCubic'}) : null;
    let x=0,y=0;
    function move(nextX, nextY) {
      const extentX = Math.max(0,field.clientWidth/2-18);
      const extentY = Math.max(0,field.clientHeight/2-18);
      x = Math.round(bound(nextX,-extentX,extentX)); y = Math.round(bound(nextY,-extentY,extentY));
      if (follow) {follow.x(x);follow.y(y);} else {cross.style.transform = `translate(${x}px,${y}px)`;}
      one('output').textContent = x + ', ' + (-y);
    }
    const steer = event => {
      const box = field.getBoundingClientRect();
      move(event.clientX-box.left-box.width/2,event.clientY-box.top-box.height/2);
    };
    listen(field,'pointermove',steer);
    listen(field,'pointerdown',steer);
    listen(field,'keydown',event=>{
      const keys={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12],Home:[-x,-y]};
      if (!(event.key in keys)) return;
      event.preventDefault(); const [dx,dy]=keys[event.key]; move(x+dx,y+dy);
    });
  }
  if (id === 'scroll') {
    const scroller = one('.mb-scroller');
    const bar = one('.mb-scan-progress i');
    if (run) {
      const observer = onScroll({container:scroller, target:one('.mb-bandlist'), enter:'start start', leave:'end end', sync:true});
      observer.link(animate(bar, {scaleX:[.02,1], autoplay:false, ease:'linear'}));
    } else {
      listen(scroller,'scroll',()=> { bar.style.transform = `scaleX(${Math.max(.02, scroller.scrollTop/(scroller.scrollHeight-scroller.clientHeight||1))})`; });
    }
  }
  if (id === 'clock' && run) {
    const samples = many('.mb-samples i');
    const counter = one('.mb-clock-label output');
    let last = -1;
    createTimer({
      duration:2400, frameRate:Math.min(engine.fps,30),
      onUpdate: timer => {
        const tick=Math.min(16, Math.floor(timer.progress*16));
        if (last===tick) return;
        last=tick; counter.textContent=String(tick).padStart(2,'0')+' / 16';
        samples.forEach((sample,i)=>sample.classList.toggle('mb-lit',i<tick));
      }, onComplete:finish,
    });
  }
}

/** Owns only the supplied node. Call the returned function before removing or reusing it. */
export function mountBoard(root, motionAllowed = () => true, selected) {
  const lifetime = new AbortController();
  let scope, interaction, token = 0;
  root.innerHTML = `<section class="mb-board" aria-label="Interactive motion studies">
    <div class="mb-head"><label>Signal bench<select aria-label="Choose a motion study">${studies.map(([id,title])=>`<option value="${id}">${title}</option>`).join('')}</select></label><span class="mb-family"></span></div>
    <div class="mb-panel"></div><div class="mb-foot"><p></p><div class="mb-transport"><button type="button" class="mb-run">Replay</button><button type="button" class="mb-stop">Stop</button></div></div>
    <span class="mb-sr" role="status" aria-live="polite"></span>
  </section>`;
  const panel = root.querySelector('.mb-panel'), chooser = root.querySelector('select');
  const replay = root.querySelector('.mb-run'), stop = root.querySelector('.mb-stop'), live = root.querySelector('[role="status"]');
  function clear() {
    ++token;
    interaction?.abort();
    scope?.revert();
    scope = null;
  }
  function show(shouldPlay) {
    clear();
    interaction = new AbortController();
    const current = token;
    const [id,title,family,description] = studies.find(s=>s[0]===chooser.value);
    const allowed = motionAllowed();
    const active = shouldPlay && allowed;
    panel.innerHTML = `<div class="mb-stage" data-study="${id}">${scene(id)}</div>` + (id==='layout' ? '<button type="button" class="mb-interact">Repatch channels</button>' : '');
    root.querySelector('.mb-family').textContent = family;
    root.querySelector('.mb-foot p').textContent = description;
    replay.disabled = !allowed;
    stop.disabled = !active;
    live.textContent = !allowed ? title + '. Reduced motion.' : active ? title + '. Playing.' : title + '. Stopped.';
    scope = createScope({root:panel,mediaQueries:{narrow:'(max-width: 600px)'}});
    // Route changes unmount the scope. Retain the same handlers on viewport resize.
    scope.addOnce(()=>play(id,panel,active,scope,interaction.signal,()=>{
      if (current!==token) return;
      stop.disabled=true;
      live.textContent = title + '. Complete.';
    }));
  }
  chooser.addEventListener('change',()=>show(true),{signal:lifetime.signal});
  replay.addEventListener('click',()=>show(true),{signal:lifetime.signal});
  stop.addEventListener('click',()=>show(false),{signal:lifetime.signal});
  if(selected){chooser.value=selected;chooser.closest("label").hidden=true}
  show(true);
  return () => { clear(); lifetime.abort(); root.replaceChildren(); };
}
