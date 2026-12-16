import {projects} from './data.js';
const builtins=projects.map(p=>({id:p.id,name:p.name,kind:'Projects',parent:'',domain:''}));
export function groups(tracker){return [...builtins,...tracker.groups]}
export function locationFor(tracker,id){
 const list=groups(tracker);
 const item=list.find(g=>g.id===id);
 if(!item)return [];
 const parent=list.find(g=>g.id===item.parent);
 return [item.kind,parent?.domain,parent?.name,item.name].filter(Boolean);
}
export function folderPath(file,tracker){
 const path=locationFor(tracker,file.link||file.project);
 if(path.length){
  if(file.final)return [...path,'Compiled'];
  if(file.kind==='Notes')return [...path,file.noteDate?'Daily notes':'Reference notes'];
  if(file.project||file.kind==='Projects')return [...path,file.type.startsWith('video/')?'Videos':file.type==='application/pdf'?'Reports':'Notes and files'];
  return path;
 }
 return file.gallery?['Articles']:['Files',file.category||'General'];
}
