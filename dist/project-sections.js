// Keep Drive storage labels stable even if the interface labels change.
export const projectAreas={
 reports:{name:'Reports',folder:'Reports',icon:'articles',action:'Add report',accept:'.pdf,.doc,.docx,.ppt,.pptx',hint:'Keep each submission as a separate file. Add a version to distinguish drafts from final reports.'},
 video:{name:'Video journal',folder:'Video journal',icon:'video',action:'Upload video',accept:'video/*',hint:'Record a demonstration or upload a clip. Include the test conditions and what changed.'},
 schematics:{name:'Schematics & PCB',folder:'Schematics and PCB',icon:'projects',action:'Add design',accept:'.kicad_sch,.kicad_pcb,.kicad_pro,.sch,.brd,.asc,.dsn,.gbr,.drl,.zip,.pdf,.svg,.dxf,.step,.stp,.fcstd,image/*',hint:'Keep source files, Gerbers and board revisions together. Add a PDF or image for an in-browser preview.'},
 code:{name:'Code',folder:'Code',icon:'software',action:'Add code',accept:'.zip,.ino,.c,.cpp,.h,.hpp,.py,.m,.js,.ts,.java,.v,.sv,.vhd,.vhdl,.rs,.json,.txt,.md,.ipynb',hint:'Upload individual source files or a ZIP archive. Text previews never execute code.'},
 simulations:{name:'Simulation results',folder:'Simulation results',icon:'insights',action:'Add results',accept:'.mat,.slx,.mdl,.csv,.xlsx,.pdf,.log,.txt,.raw,.cir,.net,.zip,image/*,video/*',hint:'Collect plots, models and measurements. Note the parameters used for each run.'},
 other:{name:'Other files',folder:'Other files',icon:'material',action:'Add files',accept:'',hint:'Keep supporting documents, reference material and other files here.'}
};
export const isProjectArea=value=>typeof value==='string'&&Object.hasOwn(projectAreas,value);
export function projectArea(file){
 if(isProjectArea(file.projectArea))return file.projectArea;
 const name=file.name||'';
 if(/\.(ino|c|cpp|h|hpp|py|m|js|ts|java|v|sv|vhd|vhdl|rs|ipynb)$/i.test(name))return 'code';
 if(/\.(mat|slx|mdl|csv|raw|cir|net)$/i.test(name))return 'simulations';
 if(file.type?.startsWith('video/')||/\.(webm|mov|mp4|m4v|avi|mkv)$/i.test(name))return 'video';
 if(/\.(kicad_sch|kicad_pcb|kicad_pro|sch|brd|asc|dsn|gbr|drl|dxf|step|stp|fcstd)$/i.test(name)||/\b(schematic|gerber|pcb)\b/i.test(name))return 'schematics';
 if(file.type==='application/pdf'||/\.(pdf|docx?|pptx?)$/i.test(name))return 'reports';
 return 'other';
}
export function projectMime(file){
 const ext=file.name.split('.').pop().toLowerCase();
 if(/^(ino|c|cpp|h|hpp|py|m|js|ts|java|v|sv|vhd|vhdl|rs|json|log|net|cir|md)$/.test(ext))return 'text/plain';
 return ({pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime',
  csv:'text/csv',txt:'text/plain',zip:'application/zip',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'})[ext]||file.type?.split(';')[0]||'application/octet-stream';
}
export function acceptsProjectFile(area,file){
 if(!isProjectArea(area))return false;
 if(area==='video')return projectMime(file).startsWith('video/');
 if(area==='reports')return /\.(pdf|docx?|pptx?)$/i.test(file.name);
 return true;
}
