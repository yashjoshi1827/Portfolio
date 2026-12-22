import {projectAreas,isProjectArea} from './project-sections.js';
import {projects} from './data.js';
const builtins=projects.map(p=>({id:p.id,name:p.name,kind:'Projects',parent:'',domain:''}));
export function groups(tracker,includeRemoved=false){
 const entries=new Map(tracker?.personal?[]:builtins.map(p=>[p.id,p]));
 for(const group of tracker?.groups||[])entries.set(group.id,group);
 return [...entries.values()].filter(x=>includeRemoved||!x.removed).sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity));
}
export function publicProjects(tracker){
 return groups(tracker).filter(g=>g.kind==='Projects'&&!g.parent&&(g.listed===true||!tracker?.personal&&g.listed!==false&&isBuiltIn(g.id)))
  .map(g=>({id:g.id,name:g.name,summary:g.summary??(tracker?.personal?'':projects.find(p=>p.id===g.id)?.summary??'')}));
}
export const isBuiltIn=id=>builtins.some(p=>p.id===id);
export function setGroup(s,group){
 const index=s.groups.findIndex(g=>g.id===group.id);
 if(index<0)s.groups.push(group);
 else s.groups[index]=group;
}
export function changeGroup(s,id,changes){
 const all=groups(s,true),current=all.find(g=>g.id===id);
 if(!current)throw Error('This section has changed. Refresh the page.');
 const g={...current,...changes,id,kind:current.kind};
 g.name=g.name.trim();g.domain=g.domain.trim();
 if(!g.name||g.name.length>100||g.kind==='Notes'&&!g.parent&&!g.domain)throw Error('Enter a name and all required fields.');
 if(g.parent&&!all.some(p=>p.kind===g.kind&&!p.parent&&!p.removed&&p.id===g.parent))throw Error('Choose a valid parent.');
 if(!g.removed&&all.some(p=>p.id!==id&&!p.removed&&p.kind===g.kind&&p.parent===g.parent&&p.domain.toLowerCase()===g.domain.toLowerCase()&&p.name.toLowerCase()===g.name.toLowerCase()))throw Error('That name is already in use here.');
 if(current.parent!==g.parent||current.removed&&!g.removed)delete g.rank;
 setGroup(s,g);
}
export function reorderGroup(s,id,step){
 const all=groups(s),current=all.find(g=>g.id===id);
 if(!current)throw Error('This section has changed. Refresh the page.');
 const rows=all.filter(g=>g.kind===current.kind&&g.parent===current.parent);
 const i=rows.indexOf(current),j=i+step;
 if(j<0||j>=rows.length)return;
 rows.splice(j,0,rows.splice(i,1)[0]);
 rows.forEach((row,rank)=>setGroup(s,{...row,rank}));
}

export function locationFor(tracker,id){
 const list=groups(tracker,true);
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
 if((kind==='Projects'||file.project)&&isProjectArea(file.projectArea))return [...base,projectAreas[file.projectArea].folder];
 if(kind==='Projects'||file.project)return [...base,type==='PDFs'?'Reports':type==='Documents'?'Notes and files':type];
 if(kind==='Study Material')return [...base,type==='PDFs'?'Papers':type];
 if(kind==='Software')return [...base,type];
 if(file.gallery||kind==='Articles')return ['Articles',type];
 return ['Files',file.category||'General',type];
}
export const filingKey=(file,tracker)=>JSON.stringify(folderPath(file,tracker));
