import {projectAreas,projectArea,isProjectArea,projectMime,acceptsProjectFile} from './project-sections.js';
import {safeType,uploadedNote} from './presentation.js';
import {key,validDate,fmt} from './quest-model.js';
import {icon} from './design.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=day=>validDate(day)?fmt(day,{day:'numeric',month:'short',year:'numeric'}):'';
const areaKey=()=>{
 const area=new URLSearchParams(location.hash.split('?')[1]).get('area');
 return isProjectArea(area)||area==='journal'?area:'all';
};
function go(ctx,area){
 const [path,query]=location.hash.split('?');
 const params=new URLSearchParams(query);
 params.set('area',area);
 history.replaceState(null,'',path+'?'+params);
 return ctx.render();
}
const fileDay=f=>f.projectDate||String(f.created||'').slice(0,10);
const siteButton=(file,ctx)=>{
 if(uploadedNote(file))return ctx.noteButtons(file);
 if(!safeType(file))return '<small>Private source file</small>';
 return '<button data-action="'+(file.shared?'studio-share':'publish-media')+'" data-id="'+esc(file.id)+'">'+(file.shared?'Make private':'Share with viewers')+'</button>';
};
// Exposed traces and the three layers of a board mark the project collection.
function diagram(){
 const layer='M8 65 104 14 193 57 97 108Z';
 const pads=Array.from({length:6},(_,i)=>`<path d="M${29+i*9} ${65+i*4.4}l12-6M${107+i*9} ${78-i*4.7}l12 6"/>`).join('');
 return `<svg aria-hidden="true" class="board" viewBox="0 0 204 160" fill="none" stroke-linejoin="round" stroke-linecap="round">
 <g stroke="#89c3ba" stroke-width="1.1">${[38,19,0].map((y,i)=>`<g transform="translate(0 ${y})">
 <path d="${layer}" fill="#142f38" transform="translate(0 6)"/>
 <path d="${layer}" fill="${i===2?'#22515a':'#163e47'}"/>
 <path opacity=".75" d="M12 67v6m85 35v6m91-55v6M45 89l13 6m6 3 7 3"/>
 </g>`).join('')}</g>
 <g stroke="#efb879" stroke-width="1.6">${pads}<path d="M68 43l18 9m28-16 19-10m-6 29 12-6 12 6 8-4m-66 18-9 5 13 7-8 4"/></g>
 <path stroke="#bce2d8" d="M58 49 44 56m65-19-5-3-10 5m23 32-19 10m-43-16 8-4 13 6m52-7 11 5 10-5 18 9"/>
 <path fill="#0d242c" stroke="#a1c8c2" d="M68 49l35-19 33 16v11l-35 18-33-16Z"/>
 <path fill="#25404a" stroke="#d7eee2" d="M68 49l35-19 33 16-35 18Z"/>
 <path fill="#a6d9cd" d="M82 49l21-12 19 9-21 12Z"/>
 <g fill="#efb879">${[[23,65],[104,23],[177,57],[97,98],[59,49],[159,51],[89,85]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.2"/>`).join('')}</g>
 <path stroke="#99d4c6" opacity=".42" stroke-dasharray="2 4" d="M8 28v106m89-39v62m96-128v102M104 0v14"/>
 </svg>`;
}
const sectionArt={
 all:'M4 7h23l6 6h27v29H4ZM4 17h56M11 25h22m-22 7h14',
 journal:'M10 6h36v37H10ZM18 6v37M24 16h15m-15 7h10m18-12-14 19-1 6 6-3 14-19Z',
 reports:'M17 4h21l9 10v29H17ZM38 4v10h9M23 35h18m-18-6v-5m6 5V18m6 11v-9m6 9v-4M10 10v29',
 schematics:'M7 8H57V40H7ZM23 16h16v16H23ZM13 14h6v6h4m16 0h6v-6h5M13 33h6v-5h4m16 0h6v6h5M28 16V8m6 8V8m-6 24v8m6-8v8',
 video:'M4 8h56v32H4ZM13 8v32m38-32v32M26 15l14 9-14 9ZM4 16h9m-9 8h9m-9 8h9m38-16h9m-9 8h9m-9 8h9',
 code:'M5 6h54v36H5ZM5 14h54M11 10h1m5 0h1m5 0h1M23 22l-7 6 7 6m18-12 7 6-7 6m-6-13-6 14',
 simulations:'M5 5v36h54M6 24h52M7 24q6-33 13 0t13 0 13 0 13 0M15 38v3m10-3v3m10-3v3m10-3v3',
 other:'M4 14 32 3l28 11-28 11ZM4 22l28 11 28-11M4 30l28 11 28-11'
};
const draw=k=>`<svg aria-hidden="true" viewBox="0 0 64 48" width="57" height="44" class="area-art" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${sectionArt[k]}"/></svg>`;
const isRegister=g=>g.name.trim().toLowerCase()==='personal workspace webapp';
const quantity=(n,unit,plural=unit+'s')=>n+' '+(n===1?unit:plural);
const sizeLabel=n=>!n?'':n<1024?n+' B':n<1048576?Math.ceil(n/1024)+' KB':(n/1048576).toFixed(1)+' MB';
const filesFor=(ctx,id)=>ctx.state.files.filter(f=>f.project===id||f.link===id);
const original=(ctx,g)=>ctx.projects?.find(p=>p.id===g.id);
const visible=(ctx,g)=>g.listed??!!original(ctx,g);
const summary=(ctx,g)=>g.summary??original(ctx,g)?.summary??'';
const buttonRegister='<a class="project-admin" href="#workspace/register">Members &amp; payment emails '+icon('arrow',15)+'</a>';
export function projectCollection(ctx,projects,current,archive,linked){
 const index='#workspace/projects';
 const create='<button class="primary" data-group>'+icon('plus',16)+' New project</button>';
 const head=`<div class="project-actions">${current?`<a href="${index}">← All projects</a>`:'<h1>Projects</h1>'}${create}</div>`;
 if(!current){
  const cards=projects.map((g,i)=>{
   const files=filesFor(ctx,g.id),logs=ctx.state.logs.filter(l=>l.project===g.id);
   const newest=[...logs.map(l=>l.updated),...files.map(f=>f.created)].filter(Boolean).sort().at(-1);
   return `<li class="project-index-card"><a href="${index}?group=${encodeURIComponent(g.id)}">
   <div class="index-cover"><span>${String(i+1).padStart(2,'0')} / ${visible(ctx,g)?'Listed':'Private'}</span>${diagram()}</div>
   <h2>${esc(g.name)} ${icon('arrow',17)}</h2>${summary(ctx,g)?`<p>${esc(summary(ctx,g))}</p>`:''}
   <small>${quantity(files.length,'file')} · ${quantity(logs.length,'journal entry','journal entries')}${newest?' · '+label(newest.slice(0,10)):''}</small></a>
   ${ctx.owner&&isRegister(g)?buttonRegister:''}
   <div class="sort-buttons"><button data-modify="${esc(g.id)}" aria-label="Edit ${esc(g.name)}">Edit project</button>
   ${[-1,1].map(n=>`<button data-sort-id="${esc(g.id)}" data-sort-step="${n}" aria-label="Move ${esc(g.name)} ${n===1?'down':'up'}" ${i+n<0||i+n>=projects.length?'disabled':''}>${n===1?'↓':'↑'}</button>`).join('')}</div></li>`;
  }).join('');
  return head+(ctx.owner&&!projects.some(isRegister)?buttonRegister:'')+
   (cards?`<ol class="project-index">${cards}</ol>`:`<div class="project-cover">${diagram()}<div><h2>Start a project</h2><p>Create a project to collect designs, reports, code and journal entries.</p></div></div>`)+archive;
 }
 const g=current,files=filesFor(ctx,g.id),logs=ctx.state.logs.filter(l=>l.project===g.id);
 return `<div class="project-desk">${head}
 <section class="project-cover">${diagram()}<div>
 <div class="meta-label">Project ${String(projects.indexOf(g)+1).padStart(2,'0')} · ${visible(ctx,g)?'Listed in viewer':'Private'}</div>
 <h1>${esc(g.name)}</h1><p>${esc(summary(ctx,g))}</p>
 <div class="project-metrics"><span>${quantity(files.length,'file')}</span><span>${quantity(logs.length,'journal entry','journal entries')}</span><span>${quantity(files.filter(f=>f.shared).length,'shared file')}</span></div>
 <div class="quick-actions"><button data-modify="${esc(g.id)}">Edit project &amp; sharing</button><a href="#workspace/journal?project=${encodeURIComponent(g.id)}">Project journal ${icon('arrow',15)}</a></div>
 </div></section>
 ${ctx.owner&&isRegister(g)?buttonRegister:''}
 ${linked}
 ${projectPanel(ctx,g.id,files)}
 </div>`;
}
function card(f,ctx){
 const id=esc(f.id),area=projectArea(f),ext=f.name.split('.').pop().toUpperCase().slice(0,9);
 const meta=[label(fileDay(f)),f.revisionLabel,area==='reports'?(f.reportStatus==='submitted'?'Submitted':'Draft'):'',sizeLabel(f.size)].filter(Boolean);
 const text=/^text\/(plain|csv|markdown)$/.test(f.type);
 const preview=text||/^(?:video\/|image\/(?:png|jpeg|gif|webp)$|application\/pdf$)/.test(f.type)||f.url;
 const previewAttrs=preview?`data-open="${id}" aria-label="Preview ${esc(f.name)}"`:`data-action="download-file" data-id="${id}" aria-label="Download ${esc(f.name)}"`;
 const primary=preview?(f.type?.startsWith('video/')?'Play video':'Open'):'Download';
 return `<article class="project-file" data-project-row>
  <button class="file-cover" ${previewAttrs} data-preview-id="${id}">${draw(area)}<span>${esc(ext)} · ${primary} ↗</span></button>
  <div class="file-body"><div class="project-meta">${esc(projectAreas[area].name)} <em>${f.shared?'Shared':'Private'}</em></div>
  <h3>${esc(f.name)}</h3><small>${esc(meta.join(' · '))}</small>
  ${f.projectDetail?`<p>${esc(f.projectDetail)}</p>`:''}
  <div class="quick-actions">
  <button data-project-edit="${id}">Edit details</button>
  ${text&&!f.url?`<button data-edit-source="${id}">Edit text</button>`:''}
  <button data-revision="${id}">New version</button>
  ${preview?`<button data-action="download-file" data-id="${id}">Download</button>`:''}
  ${siteButton(f,ctx)}<button class="danger-link" data-action="delete-file" data-id="${id}">Delete</button>
  </div></div></article>`;
}
export function projectPanel(ctx,id,entries){
 const area=areaKey();
 const logs=ctx.state.logs.filter(l=>l.project===id).sort((a,b)=>String(b.updated).localeCompare(String(a.updated)));
 const rows=entries.filter(f=>area==='all'||projectArea(f)===area).sort((a,b)=>fileDay(b).localeCompare(fileDay(a)));
 const tab=(k,name,n)=>`<button data-area="${k}" aria-pressed="${k===area}">${draw(k)}<span>${esc(name)}</span><b>${n}</b></button>`;
 const controls=tab('all','All files',entries.length)+tab('journal','Written journal',logs.length)+Object.entries(projectAreas).map(([k,v])=>
  tab(k,v.name,entries.filter(f=>projectArea(f)===k).length)).join('');
 const writing=area==='journal';
 const heading=writing?'Written journal':projectAreas[area]?.name||'All files';
 const hint=writing?'Log objectives, results and next steps.':projectAreas[area]?.hint||'Browse every section or add files. New uploads are private.';
 const action=writing?'':`<button class="primary" data-project-upload>${icon('plus',16)}${esc(projectAreas[area]?.action||'Add files')}</button>`;
 const record=area==='video'?`<button data-action="record" data-project="${esc(id)}">${icon('video',16)}Record video</button>`:'';
 const content=writing?logs.map(l=>'<div data-project-row>'+ctx.logCard(l)+'</div>').join(''):rows.map(f=>card(f,ctx)).join('');
 return `<section id="projectPanel"><div class="project-actions"><h2>Sections</h2><button data-action="new-log" data-project="${esc(id)}">${icon('plus',15)} Write entry</button></div>
 <nav class="area-selector" aria-label="Project sections">${controls}</nav>
 <div class="area-toolbar"><div><h2>${esc(heading)}</h2><p>${esc(hint)}</p></div><div class="quick-actions">${action}${record}</div></div>
 ${content?`<input class="project-search" type="search" placeholder="Search ${esc(heading.toLowerCase())}" aria-label="Search this section">
   <div class="area-results ${writing?'written':'files'}">${content}</div><p hidden data-no-match>No matches in this section.</p>`:
   writing?'<p class="area-empty">No journal entries yet. Use Write entry to start.</p>':
   `<button class="area-drop" data-browse>${draw(area)}<span>Choose files or drop them here</span><small>${esc(projectAreas[area]?.accept?.replaceAll(',',', ')||'Documents, media and project source files')}</small></button>`}
 </section>`;
}

function fileForm(ctx,id,showForm,file,prior,dropped){
 const selected=file||prior?projectArea(file||prior):areaKey();
 const choose=Object.entries(projectAreas).map(([k,v])=>'<option value="'+k+'" '+(selected===k?'selected':'')+'>'+esc(v.name)+'</option>').join('');
 const body='<label>Section<select name="area">'+(file?'':'<option value="auto">Choose automatically by file type</option>')+choose+'</select></label>'+
  (file?'<label>Filename<input name="filename" maxlength="255" value="'+esc(file.name)+'" required></label>':(prior?'<p>Adding a private version of '+esc(prior.name)+'. The original stays unchanged.</p>':'')+'<label class="upload-picker">Files<input type="file" name="attachments" multiple></label><div data-picked></div><label>Title for a single upload (optional)<input name="title" maxlength="100"></label><label data-inline-note>Or write a text file<textarea name="plain" maxlength="30000" rows="4"></textarea></label>')+
  '<label>Entry date<input type="date" name="projectDate" value="'+esc(file&&validDate(fileDay(file))?fileDay(file):key())+'" required></label>'+
  '<label>Version or run (optional)<input name="revision" maxlength="40" value="'+esc(file?.revisionLabel)+'" placeholder="Rev B, test 03"></label>'+
  '<label data-report-status>Report status<select name="report"><option value="draft">Draft</option><option value="submitted" '+(file?.reportStatus==='submitted'?'selected':'')+'>Submitted</option></select><small>For your own records. This sends nothing to anyone.</small></label>'+
  '<label>Private entry<textarea rows="4" name="detail" maxlength="3000" placeholder="What changed? What did you observe?">'+esc(file?.projectDetail)+'</textarea></label>'+
  '<p>Dates, versions, status and entry text stay private. Viewer sharing uses the filename and a separate public caption.</p>';
 const form=showForm(ctx,file?'Edit project entry':prior?'New version':projectAreas[selected]?.action||'New project entry',body,file?'Save changes':'Save privately',async(values,form)=>{
  const uploads=file?[file]:[...form.elements.attachments.files];
  if(!file&&['auto','other'].includes(values.area)&&values.plain.trim()){
   uploads.push(new File([values.plain],'Notes.txt',{type:'text/plain'}));
  }
  if(prior&&(!values.revision.trim()||uploads.length!==1))throw Error('Choose one file and enter a version.');
  if(!uploads.length||!validDate(values.projectDate))throw Error('Select a file and entry date.');
  const rows=[];
  for(const item of uploads){
   const area=values.area==='auto'?projectArea(item):values.area;
   if(!acceptsProjectFile(area,item))throw Error('Choose a video for the video journal or a PDF, Word or PowerPoint file for reports.');
   const details={projectArea:area,projectDate:values.projectDate,revisionLabel:values.revision.trim(),projectDetail:values.detail.trim(),
    reportStatus:area==='reports'?values.report:''};
   if(file){
    const name=values.filename.trim();
    const ext=file.name.match(/\.[a-z0-9_]{1,16}$/i)?.[0]||'';
    if(!name||/[\\/\u0000-\u001f]/.test(name)||!name.toLowerCase().endsWith(ext.toLowerCase()))throw Error('Keep the original file extension and omit slashes.');
    await ctx.updateFile({...file,...details,name});
    if(selected!==area)await go(ctx,area);
    return;
   }
   if(!item.size)throw Error('Choose a non-empty file.');
   const type=projectMime(item);
   if(type==='application/pdf'&&!(await item.slice(0,1024).text()).includes('%PDF-'))throw Error('Choose a valid PDF document.');
   const title=uploads.length===1?values.title.trim():'',ext=item.name.match(/\.[a-z0-9_]{1,16}$/i)?.[0]||'';
   const name=title?title+(title.toLowerCase().endsWith(ext.toLowerCase())?'':ext):item.name;
   rows.push({...details,name,blob:item.slice(0,item.size,type),kind:'Projects',link:id,project:id,shared:false,gallery:false});
  }
  await ctx.write(rows);
  if(areaKey()!=='all'&&areaKey()!==rows[0].projectArea)await go(ctx,rows[0].projectArea);
 });
 if(!file){
  const pick=form.elements.attachments;
  if(prior){form.elements.title.value=prior.name.replace(/\.[a-z0-9_]{1,16}$/i,'');form.elements.revision.required=true;form.elements.revision.parentElement.firstChild.textContent='Version or run';}
  const preview=()=>form.querySelector('[data-picked]').innerHTML=Array.from(pick.files,f=>`<small>${esc(f.name)} · ${sizeLabel(f.size)}</small>`).join('');
  pick.onchange=preview;
  if(dropped){pick.files=dropped;preview()}
 }
 const select=form.elements.area;
 const update=()=>{
  const def=projectAreas[select.value];
  if(!file){
   form.elements.attachments.accept=def?.accept||'';
   form.querySelector('[data-inline-note]').hidden=!['auto','other'].includes(select.value);
  }
  form.querySelector('[data-report-status]').hidden=select.value!=='reports'&&select.value!=='auto';
 };
 select.onchange=update;
 update();
}
export function bindProject(root,ctx,id,showForm){
 const host=root.querySelector('#projectPanel');
 if(!host)return;
 if(areaKey()!=='journal'){
  host.ondragover=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();host.classList.add('dragging')}};
  host.ondragleave=e=>{if(!host.contains(e.relatedTarget))host.classList.remove('dragging')};
  host.ondrop=e=>{
   e.preventDefault();host.classList.remove('dragging');
   if(e.dataTransfer.files.length)fileForm(ctx,id,showForm,null,null,e.dataTransfer.files);
  };
 }
 // Preview small images and text only when their cards are on screen.
 if(typeof IntersectionObserver!=='undefined'){
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){
    const node=entry.target;observer.unobserve(node);
    const file=ctx.state.files.find(f=>f.id===node.dataset.previewId);
    if(!file||file.url||!file.size||file.size>4*1024*1024||!/^image\/(png|jpeg|webp|gif)$|^text\/(plain|csv|markdown)$/.test(file.type))continue;
    ctx.read(file).then(async blob=>{
     if(!node.isConnected)return;
     if(file.type.startsWith('image/')){
      const image=new Image();image.alt='';
      const src=URL.createObjectURL(blob);
      image.onload=()=>{URL.revokeObjectURL(src);node.prepend(image)};
      image.onerror=()=>URL.revokeObjectURL(src);
      image.src=src;
     }else{
      const pre=document.createElement('pre');
      pre.textContent=await blob.slice(0,420).text();
      node.prepend(pre);
     }
    }).catch(()=>{});
   }
  });
  for(const item of host.querySelectorAll('[data-preview-id]'))observer.observe(item);
  const release=()=>{if(!host.isConnected){observer.disconnect();document.removeEventListener('studio-render',release)}};
  document.addEventListener('studio-render',release);
 }
 const search=host.querySelector('.project-search');
 if(search)search.oninput=()=>{
  let matches=0;
  for(const row of host.querySelectorAll('[data-project-row]')){
   row.hidden=!row.textContent.toLowerCase().includes(search.value.toLowerCase().trim());
   if(!row.hidden)matches++;
  }
  host.querySelector('[data-no-match]').hidden=matches>0;
 };
 host.onclick=async event=>{
  const b=event.target.closest('button');
  if(!b)return;
  try{
   if(b.dataset.area){
    await go(ctx,b.dataset.area);
    const selected=document.querySelector('#projectPanel [aria-pressed=true]');
    selected?.focus({preventScroll:true});
    if(selected&&selected.getBoundingClientRect().top<70)selected.scrollIntoView({block:'center'});
   }
   if(b.hasAttribute('data-project-upload')||b.hasAttribute('data-browse'))fileForm(ctx,id,showForm);
   if(b.dataset.revision)fileForm(ctx,id,showForm,null,ctx.state.files.find(f=>f.id===b.dataset.revision));
   if(b.dataset.editSource){
    const f=ctx.state.files.find(f=>f.id===b.dataset.editSource);
    const blob=await ctx.read(f);
    if(blob.size>1024*1024)throw Error('Use New version to upload files over 1 MB.');
    const source=await blob.text();
    showForm(ctx,'Edit '+f.name,`<p>Save a private copy in ${esc(projectAreas[projectArea(f)].name)}. Your original stays unchanged.</p>
     <label>Version<input name="version" required maxlength="40" placeholder="Rev B"></label>
     <label>Contents<textarea class="source-text" name="source" rows="14" spellcheck="false" required>${esc(source)}</textarea></label>`,'Save new version',async v=>{
      if(!v.version.trim())throw Error('Enter a version.');
      await ctx.write([{kind:'Projects',link:id,project:id,projectArea:projectArea(f),projectDate:key(),name:f.name,
        revisionLabel:v.version.trim(),shared:false,gallery:false,blob:new Blob([v.source],{type:f.type})}]);
     });
   }
   if(b.dataset.projectEdit)fileForm(ctx,id,showForm,ctx.state.files.find(f=>f.id===b.dataset.projectEdit));
  }catch(error){ctx.toast(error.message)}
 };
}

// The only input for this view is the already filtered gallery response.
export function projectExhibits(id,gallery,url){
 const files=(gallery||[]).filter(f=>f.project===id);
 if(!files.length)return '';
 return '<section class="project-exhibits panel"><div class="eyebrow">Shared project files</div>'+
 Object.entries(projectAreas).map(([area,def])=>{
  const items=files.filter(f=>projectArea(f)===area);
  if(!items.length)return '';
  return '<details><summary>'+icon(def.icon,18)+esc(def.name)+' · '+items.length+'</summary>'+items.map(f=>{
   const src=esc(url('media',f.id));
   const media=f.type.startsWith('video/')?'<video src="'+src+'" preload="none" controls playsinline aria-label="'+esc(f.name)+'"></video>':
    f.type.startsWith('image/')?'<img alt="'+esc(f.name)+'" loading="lazy" src="'+src+'">':'';
   return '<article>'+media+'<h3>'+esc(f.name)+'</h3><p>'+esc(f.caption)+'</p><a class="text-link" href="'+src+'" target="_blank" rel="noopener noreferrer">Open file ↗</a></article>';
  }).join('')+'</details>';
 }).join('')+'</section>';
}
