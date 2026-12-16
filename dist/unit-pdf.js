import {PDFDocument,rgb} from './vendor/pdf-lib.js';

// Use the device's fonts for multilingual handwriting transcriptions and titles.
async function textPages(doc,body){
 const canvas=document.createElement('canvas');
 canvas.width=1190;canvas.height=1684;
 const ctx=canvas.getContext('2d');
 async function flush(){
  const png=await doc.embedPng(canvas.toDataURL());
  doc.addPage([595,842]).drawImage(png,{x:0,y:0,width:595,height:842});
 }
 function clear(){
  ctx.fillStyle='white';ctx.fillRect(0,0,1190,1684);
  ctx.fillStyle='#142038';ctx.font='30px sans-serif';
 }
 clear();let y=105;
 for(const line of body.split('\n')){
  let row='';
  for(const ch of line){
   if(ctx.measureText(row+ch).width>1020){
    ctx.fillText(row,80,y);row='';y+=48;
    if(y>1590){await flush();clear();y=105}
   }
   row+=ch;
  }
  ctx.fillText(row,80,y);y+=48;
  if(y>1590){await flush();clear();y=105}
 }
 if(y>105)await flush();
}
export async function compile(items,read){
 const doc=await PDFDocument.create();
 for(const item of items){
  const file=await read(item);
  const index=doc.getPageCount();
  if(item.type==='application/pdf'){
   const source=await PDFDocument.load(await file.arrayBuffer());
   for(const page of await doc.copyPages(source,source.getPageIndices()))doc.addPage(page);
  }else if(item.type.startsWith('image/')){
   const image=item.type==='image/png'?await doc.embedPng(await file.arrayBuffer()):await doc.embedJpg(await file.arrayBuffer());
   const size=image.scaleToFit(555,795);
   doc.addPage([595,842]).drawImage(image,{x:(595-size.width)/2,y:20,...size});
  }else await textPages(doc,await file.text());
  if(item.noteDate&&index<doc.getPageCount()){
   const page=doc.getPage(index),{width,height}=page.getSize();
   page.setHeight(height+26);
   page.drawText(item.noteDate,{x:10,y:height+8,size:11,color:rgb(.16,.32,.46)});
  }
 }
 if(!doc.getPageCount())throw Error('Add a non-empty note or PDF before completing this unit.');
 return new Blob([await doc.save()],{type:'application/pdf'});
}
export async function readPdf(blob,host){
 const pdfjs=await import('./vendor/reader/pdf.min.mjs');
 const base=new URL('./vendor/reader/',location.href).href;
 pdfjs.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
 const doc=await pdfjs.getDocument({data:await blob.arrayBuffer(),cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/',isEvalSupported:false}).promise;
 let page=1;
 const canvas=host.querySelector('canvas');
 async function paint(){
  const prev=host.querySelector('[data-prev]'),next=host.querySelector('[data-next]');
  prev.disabled=next.disabled=true;
  const p=await doc.getPage(page);
  const viewport=p.getViewport({scale:Math.min(3,1450/p.getViewport({scale:1}).width)});
  canvas.width=viewport.width;canvas.height=viewport.height;
  await p.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
  host.querySelector('output').textContent=page+' / '+doc.numPages;
  prev.disabled=page===1;next.disabled=page===doc.numPages;
 }
 host.querySelector('[data-prev]').onclick=()=>{page--;paint()};
 host.querySelector('[data-next]').onclick=()=>{page++;paint()};
 host.closest('dialog').addEventListener('close',()=>doc.destroy(),{once:true});
 await paint();
}
