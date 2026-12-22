import {createHash} from 'node:crypto';
import {safeType,removedProjects,uploadedNote} from '../dist/presentation.js';
import {locationFor} from '../dist/filing.js';
import {fail} from './workspace-access.js';

const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fileURL=id=>'https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(id);
export {uploadedNote};
function descriptor(state,id,kind){
 if(kind==='writing'){
  const record=state.records.notes.find(n=>n.id===id&&!n._deleted);
  const p=record?.published;
  if(!p||typeof p.title!=='string'||typeof p.markdown!=='string'||removedProjects(state).has(p.project))return;
  const {title,markdown,category,project,at}=p;
  return {kind,id,title,markdown,category,project,at};
 }
 if(kind!=='file')return;
 const file=state.records.files.find(f=>f.id===id&&!f._deleted);
 const item=state.index.find(i=>i.id===id);
 if(!file||!uploadedNote(file)||!item||!safeType(file)||removedProjects(state).has(file.project||file.link))return;
 const subject=locationFor(state.tracker,file.link).slice(1).join(' / ');
 return {kind,id,title:String(file.name||'Note').slice(0,180),type:safeType(file),subject,
  date:file.noteDate||'',compiled:!!file.final,fileId:item.fileId};
}
export function reviewFor(state,account,id,kind,access){
 const note=descriptor(state,id,kind);
 if(!note)throw fail(404,'Sync this note to Drive before submitting it.');
 const entry={account,id,kind,title:note.title,fingerprint:digest(note)};
 if(kind==='writing')return Promise.resolve(entry);
 return fetch(fileURL(note.fileId)+'?fields=headRevisionId,trashed,mimeType',{headers:{Authorization:'Bearer '+access}}).then(async r=>{
  if(!r.ok)throw fail(409,'Check the uploaded file and retry.');
  const meta=await r.json();
  if(!meta.headRevisionId||meta.trashed||meta.mimeType!==note.type)throw fail(409,'Upload a PDF, image or supported document and sync first.');
  return {...entry,revision:meta.headRevisionId,fingerprint:digest([note,meta.headRevisionId])};
 });
}
export function updateReview(registry,entry,decision){
 const idx=registry.reviews.findIndex(r=>r.account===entry.account&&r.kind===entry.kind&&r.id===entry.id);
 if(decision==='withdraw'){
  if(idx<0)return false;
  registry.reviews.splice(idx,1);return;
 }
 if(decision==='submit'){
  const status=entry.account==='owner'?'approved':'pending';
  const row={...entry,status};
  if(idx<0)registry.reviews.push(row);
  else registry.reviews[idx]=row;
  return;
 }
 const current=registry.reviews[idx];
 if(!['approved','declined'].includes(decision)||current?.status!=='pending'||current.fingerprint!==entry.fingerprint||current.revision!==entry.revision)
  throw fail(409,'The submitted note has changed. Reload the review list.');
 current.status=decision;
}
export function checkedNote(state,review){
 const data=descriptor(state,review.id,review.kind);
 if(!data||(review.revision?digest([data,review.revision]):digest(data))!==review.fingerprint)throw fail(409,'The note changed. A new review is required.');
 return data;
}
export function approvedContent(state,payload,account,reviews){
 const files=[],written=new Set();
 for(const review of reviews){
  if(review.account!==account||review.status!=='approved')continue;
  let data;
  try{data=checkedNote(state,review)}catch{continue}
  if(data.kind==='writing')written.add(data.id);
  else{
   const {id,title,subject,date,compiled,type}=data;
   files.push({id,title,subject,date,compiled,type});
  }
 }
 payload.studyNotes=files;
 if(account!=='owner')payload.notes=payload.notes.filter(n=>written.has(n.id));
 return payload;
}
export async function noteBytes(state,review,access){
 const note=checkedNote(state,review);
 if(note.kind==='writing')return Response.json({title:note.title,markdown:note.markdown});
 // Drive restricts older revision downloads. Serve the current file only if its
 // revision still matches both before and after opening the media stream.
 const url=fileURL(note.fileId),headers={Authorization:'Bearer '+access};
 async function unchanged(){
  const r=await fetch(url+'?fields=headRevisionId,trashed,mimeType',{headers});
  if(!r.ok)return false;
  const meta=await r.json();
  return !meta.trashed&&meta.mimeType===note.type&&meta.headRevisionId===review.revision;
 }
 const changed=()=>fail(409,'This file has changed. Its new version needs review.');
 if(!await unchanged())throw changed();
 const r=await fetch(url+'?alt=media',{headers});
 if(!r.ok)throw fail(404,'The approved file is unavailable.');
 try{if(!await unchanged())throw changed()}
 catch(error){await r.body?.cancel();throw error}
 return new Response(r.body,{headers:{'Content-Type':note.type}});
}
