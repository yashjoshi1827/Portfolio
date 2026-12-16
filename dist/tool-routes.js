export const toolsMenu=[
 ['today','Habits'],['grid','Habit grid'],['insights','Progress'],['projects','Projects'],
 ['notes','Notes'],['material','Study Material'],['software','Software'],['articles','Articles']
];
const old={'habit-grid':'grid','quest-settings':'settings',notebook:'notes','tools/notebook':'notes','tools/settings':'settings',tools:'today'};
export function toolPage(path){
 if(Object.hasOwn(old,path))return old[path];
 return toolsMenu.find(([name])=>'tools/'+name===path||(['today','grid','insights'].includes(name)&&path===name))?.[0]||null;
}
