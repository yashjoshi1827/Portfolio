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
function card(f,ctx){
 const id=esc(f.id),area=projectArea(f);
 const meta=[projectAreas[area].name,label(fileDay(f)),f.revisionLabel,area==='reports'?(f.reportStatus==='submitted'?'Submitted':'Draft'):''].filter(Boolean);
 const preview=/^(?:video\/|image\/(?:png|jpeg|gif|webp)$|application\/pdf$|text\/(?:plain|csv|markdown)$)/.test(f.type)||f.url;
 return '<article class="project-file" data-project-row><div class="project-meta">'+esc(meta.join(' · '))+'</div>'+
  '<h3>'+esc(f.name)+'</h3>'+(f.projectDetail?'<p>'+esc(f.projectDetail)+'</p>':'')+
  '<div class="quick-actions">'+(preview?'<button data-open="'+id+'">'+(f.type.startsWith('video/')?'Play':'Open')+'</button>':'')+
  '<button data-action="download-file" data-id="'+id+'">Download</button>'+
  '<button data-project-edit="'+id+'">Edit details</button>'+siteButton(f,ctx)+
  '<button data-action="delete-file" data-id="'+id+'">Delete</button></div></article>';
}
export function projectPanel(ctx,id,entries){
 const area=areaKey();
 const logs=ctx.state.logs.filter(l=>l.project===id).sort((a,b)=>String(b.updated).localeCompare(String(a.updated)));
 const rows=entries.filter(f=>area==='all'||projectArea(f)===area).sort((a,b)=>fileDay(b).localeCompare(fileDay(a)));
 const tab=(k,name,glyph,n)=>'<button data-area="'+k+'" aria-pressed="'+(k===area)+'">'+icon(glyph,17)+'<span>'+esc(name)+'</span><b>'+n+'</b></button>';
 const controls=tab('all','All files','grid',entries.length)+Object.entries(projectAreas).map(([k,v])=>
  tab(k,v.name,v.icon,entries.filter(f=>projectArea(f)===k).length)).join('')+tab('journal','Written journal','notes',logs.length);
 const writing=area==='journal';
 const heading=writing?'Written journal':projectAreas[area]?.name||'Project files';
 const hint=writing?'Log objectives, results and next steps for this project.':projectAreas[area]?.hint||'Select a section or search across your files. New uploads stay private until you share them.';
 const action=writing?'<button class="primary" data-action="new-log" data-project="'+esc(id)+'">Write entry</button>':
  '<button class="primary" data-project-upload>'+icon('plus',16)+esc(projectAreas[area]?.action||'Add files')+'</button>';
 const record=area==='video'?'<button data-action="record" data-project="'+esc(id)+'">'+icon('video',16)+'Record video</button>':'';
 const content=writing?logs.map(l=>'<div data-project-row>'+ctx.logCard(l)+'</div>').join(''):rows.map(f=>card(f,ctx)).join('');
 return '<section id="projectPanel"><nav class="area-selector" aria-label="Project sections">'+controls+'</nav>'+
  '<div class="area-toolbar"><div><h2>'+heading+'</h2><p>'+hint+'</p></div><div class="quick-actions">'+action+record+'</div></div>'+
  (content?'<input class="project-search" type="search" placeholder="Search '+esc(heading.toLowerCase())+'" aria-label="Search this section">'+
   '<div class="area-results">'+content+'</div><p hidden data-no-match>No matches in this section.</p>':
   '<p class="area-empty">No '+(writing?'entries':'uploads')+' yet.</p>')+'</section>';
}

function fileForm(ctx,id,showForm,file){
 const selected=file?projectArea(file):areaKey();
 const choose=Object.entries(projectAreas).map(([k,v])=>'<option value="'+k+'" '+(selected===k?'selected':'')+'>'+esc(v.name)+'</option>').join('');
 const body='<label>Section<select name="area">'+(file?'':'<option value="auto">Choose automatically by file type</option>')+choose+'</select></label>'+
  (file?'<p>'+esc(file.name)+'</p>':'<label>Files<input type="file" name="attachments" multiple></label><label>Title for a single upload (optional)<input name="title" maxlength="100"></label><label data-inline-note>Or write a text file<textarea name="plain" maxlength="30000" rows="4"></textarea></label>')+
  '<label>Entry date<input type="date" name="projectDate" value="'+esc(file&&validDate(fileDay(file))?fileDay(file):key())+'" required></label>'+
  '<label>Version or run (optional)<input name="revision" maxlength="40" value="'+esc(file?.revisionLabel)+'" placeholder="Rev B, test 03"></label>'+
  '<label data-report-status>Report status<select name="report"><option value="draft">Draft</option><option value="submitted" '+(file?.reportStatus==='submitted'?'selected':'')+'>Submitted</option></select><small>For your own records. This sends nothing to anyone.</small></label>'+
  '<label>Private entry<textarea rows="4" name="detail" maxlength="3000" placeholder="What changed? What did you observe?">'+esc(file?.projectDetail)+'</textarea></label>'+
  '<p>Dates, versions, status and entry text stay private. Viewer sharing uses the filename and a separate public caption.</p>';
 const form=showForm(ctx,file?'Edit project entry':'New project entry',body,file?'Save changes':'Save privately',async(values,form)=>{
  const uploads=file?[file]:[...form.elements.attachments.files];
  if(!file&&['auto','other'].includes(values.area)&&values.plain.trim()){
   uploads.push(new File([values.plain],'Notes.txt',{type:'text/plain'}));
  }
  if(!uploads.length||!validDate(values.projectDate))throw Error('Select a file and entry date.');
  const rows=[];
  for(const item of uploads){
   const area=values.area==='auto'?projectArea(item):values.area;
   if(!acceptsProjectFile(area,item))throw Error('Choose a video for the video journal or a PDF, Word or PowerPoint file for reports.');
   const details={projectArea:area,projectDate:values.projectDate,revisionLabel:values.revision.trim(),projectDetail:values.detail.trim(),
    reportStatus:area==='reports'?values.report:''};
   if(file){
    await ctx.updateFile({...file,...details});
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
   if(b.hasAttribute('data-project-upload'))fileForm(ctx,id,showForm);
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
