import fs from 'node:fs';
const target=new URL('../dist/vendor/scan/',import.meta.url);
fs.mkdirSync(target,{recursive:true});
function copy(from,name=from.split('/').at(-1)){
 fs.copyFileSync(new URL('../node_modules/'+from,import.meta.url),new URL(name,target));
}
for(const name of ['tesseract.esm.min.js','worker.min.js','worker.min.js.LICENSE.txt','tesseract.min.js.LICENSE.txt'])copy('tesseract.js/dist/'+name);
for(const ext of ['js','wasm'])copy('tesseract.js-core/tesseract-core-lstm.'+ext);
for(const lang of ['eng','hin'])copy('@tesseract.js-data/'+lang+'/4.0.0/'+lang+'.traineddata.gz');
copy('tesseract.js/LICENSE.md');
copy('tesseract.js-core/LICENSE','core-license.txt');
fs.writeFileSync(new URL('NOTICE.txt',target),'English and Hindi traineddata from the Tesseract OCR project, Apache 2.0. https://github.com/tesseract-ocr/tessdata\nSee core-license.txt and LICENSE.md.');
