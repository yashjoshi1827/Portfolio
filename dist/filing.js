import {projects} from './data.js';
const builtins=projects.map(p=>({id:p.id,name:p.name,kind:'Projects',parent:'',domain:''}));
export function groups(tracker){return [...builtins,...(tracker?.groups||[])]}
export function locationFor(tracker,id){
 const list=groups(tracker);
 const item=list.find(g=>g.id===id);
 if(!item)return [];
 const parent=list.find(g=>g.id===item.parent);
 return [item.kind,parent?.domain,parent?.name,item.name].filter(Boolean);
}
function media(file){
 if(file.url||/\.url$/i.test(file.name))return 'Links';
 if(file.type?.startsWith('video/'))return 'Videos';
 if(file.type?.startsWith('image/'))return 'Images';
 if(file.type?.startsWith('audio/'))return 'Audio';
 if(file.type==='application/pdf')return 'PDFs';
 if(/\.zip$/i.test(file.name))return 'Archives';
 return 'Documents';
}
export function folderPath(file,tracker){
 const path=locationFor(tracker,file.link||file.project);
 const kind=path[0]||file.kind;
 const base=path.length?path:[kind||'Files'];
 const type=media(file);
 if(file.final)return [...base,'Compiled'];
 if(kind==='Notes'){
  const month=/^\d{4}-\d\d-\d\d$/.test(file.noteDate)?file.noteDate.slice(0,7):null;
  return month?[...base,'Daily notes',month]:[...base,'Reference notes'];
 }
 if(kind==='Projects'||file.project)return [...base,type==='PDFs'?'Reports':type==='Documents'?'Notes and files':type];
 if(kind==='Study Material')return [...base,type==='PDFs'?'Papers':type];
 if(kind==='Software')return [...base,type];
 if(file.gallery||kind==='Articles')return ['Articles',type];
 return ['Files',file.category||'General',type];
}
export const filingKey=(file,tracker)=>JSON.stringify(folderPath(file,tracker));
