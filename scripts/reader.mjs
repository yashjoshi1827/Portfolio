import fs from 'node:fs';
import {build} from 'esbuild';
const base='dist/vendor/reader/';
fs.mkdirSync(base,{recursive:true});
for(const name of ['cmaps','standard_fonts','wasm','LICENSE','build/pdf.min.mjs','build/pdf.worker.min.mjs']){
 fs.cpSync('node_modules/pdfjs-dist/'+(name.startsWith('build/')?'legacy/':'')+name,base+name.replace('build/',''),{recursive:true});
}
fs.copyFileSync('node_modules/pdf-lib/LICENSE.md','dist/vendor/pdf-lib-LICENSE.md');
await build({stdin:{contents:"export {PDFDocument,rgb} from 'pdf-lib'",resolveDir:process.cwd()},outfile:'dist/vendor/pdf-lib.js',format:'esm',bundle:true,minify:true});
