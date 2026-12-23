export const toolsMenu=[['today','Habits'],['calendar','Calendar'],['grid','Habit grid'],['insights','Weekly review']];
export const collections=[['projects','Projects'],['notes','Notes'],['material','Study Material'],['software','Software'],['articles','Articles']];
export const workspaceMenu=[['','Dashboard'],...collections,['journal','Project journal'],['writing','Writing notebook'],['files','Files & gallery'],['goals','Goals & reminders'],['announcements','Announcements'],['settings','Setup & export']];
const aliases={'habit-grid':'grid',tools:'today'};
export function toolPage(path){
 if(Object.hasOwn(aliases,path))return aliases[path];
 return toolsMenu.find(([key])=>path==='tools/'+key||path===key)?.[0]||null;
}
export function canonical(path){
 if(['tools/settings','quest-settings'].includes(path))return 'workspace/settings';
 if(['tools/notebook','notebook'].includes(path))return 'workspace/notes';
 const old=collections.find(([key])=>path==='tools/'+key);
 if(old)return 'workspace/'+old[0];
 const section=toolPage(path);
 return section?'tools/'+section:path;
}
export const sectionPath=key=>collections.some(([k])=>k===key)?'workspace/'+key:'tools/'+key;
