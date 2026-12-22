import {projectArea} from './project-sections.js';
import {publicProjects} from './filing.js';
export const profileFields={name:65,headline:100,summary:650,location:90,degree:100,college:150,cgpa:16,asOf:40,interests:320,githubUser:39,skillsText:1200,goals:500};
export function cleanProfile(input){
 const result={};
 for(const [key,size] of Object.entries(profileFields)){
  if(typeof input?.[key]==='string')result[key]=input[key].trim().slice(0,size);
 }
 for(const key of ['order','hidden'])if(Array.isArray(input?.[key]))result[key]=[...new Set(input[key].filter(k=>['links','skills','featured','education','resume','community','github'].includes(k)))];
 if(!result.name)delete result.name;
 if(!/^[a-z\d][-a-z\d]{0,38}$/i.test(result.githubUser||''))delete result.githubUser;
 if(typeof input?.photo==='string'&&input.photo.length<110000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(input.photo))result.photo=input.photo;
 return result;
}
export function safeType(file){
 const mime=String(file.type||'').toLowerCase().split(';')[0].trim();
 return /^(?:image\/(?:jpeg|png|webp|gif)|video\/(?:mp4|webm|quicktime|ogg)|application\/(?:pdf|msword|vnd\.ms-(?:excel|powerpoint)|vnd\.openxmlformats-officedocument\.(?:wordprocessingml\.document|presentationml\.presentation|spreadsheetml\.sheet))|text\/(?:plain|csv|markdown))$/.test(mime)?mime:'';
}
export function removedProjects(state){
 return new Set((state.tracker?.groups||[]).filter(g=>g.kind==='Projects'&&g.removed).map(g=>g.id));
}
export function uploadedNote(f){
 return f.kind==='Notes'||f.category==='Notes'||f.category==='Engineering notes';
}
export function publicGallery(state){
 const hidden=removedProjects(state);
 const listed=new Set(publicProjects(state.tracker).map(project=>project.id));
 const ids=new Set((state.index||[]).map(x=>x.id));
 const text=(s,n)=>typeof s==='string'?s.slice(0,n):'';
 return (state.records?.files||[]).filter(f=>!f._deleted&&!uploadedNote(f)&&!hidden.has(f.project||f.link)&&f.shared===true&&ids.has(f.id)&&safeType(f)).map(f=>({
  ...(listed.has(f.project||f.link)?{project:f.project||f.link,projectArea:projectArea(f)}:{}),
  id:f.id,name:text(f.name,180),type:safeType(f),created:text(f.created,35),collection:text(f.collection,80)||'General',caption:text(f.caption,350)
 })).sort((a,b)=>b.created.localeCompare(a.created));
}
