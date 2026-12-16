// Only the reviewed text goes through the normal notes save flow.
export function attachScanner(form){
 const body=form.elements.body;
 body.closest('label').insertAdjacentHTML('beforebegin',`<details class="scan-options">
  <summary>Extract text from a photo</summary>
  <label>Printed page<input type="file" accept="image/jpeg,image/png" data-photo></label>
  <div><select aria-label="Printed language"><option value="eng">English</option><option value="hin">Hindi</option><option value="eng+hin">English + Hindi</option></select>
  <button type="button" data-scan disabled>Extract text</button></div>
  <output aria-live="polite">The photo stays on this device. Review the text below before saving.</output></details>`);
 const area=form.querySelector('.scan-options'),pick=area.querySelector('input'),run=area.querySelector('button'),language=area.querySelector('select'),status=area.querySelector('output'),save=form.querySelector('[type=submit]');
 pick.onchange=()=>{run.disabled=!pick.files.length};
 run.onclick=async()=>{
  const photo=pick.files[0];
  if(!photo||save.disabled)return;
  let worker,bitmap,closed=false;
  const dialog=form.closest('dialog');
  function stop(){closed=true;worker?.terminate();worker=null}
  dialog?.addEventListener('close',stop,{once:true});
  run.disabled=pick.disabled=language.disabled=save.disabled=true;
  status.textContent='Preparing text recognition…';
  try{
   const {default:Tesseract}=await import('./vendor/scan/tesseract.esm.min.js');
   const base=new URL('./vendor/scan/',import.meta.url).href;
   bitmap=await createImageBitmap(photo);
   const canvas=document.createElement('canvas'),scale=Math.min(1,2450/Math.max(bitmap.width,bitmap.height));
   canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
   const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   bitmap.close();bitmap=null;
   if(closed)return;
   worker=await Tesseract.createWorker(language.value.split('+'),1,{
    workerPath:base+'worker.min.js',workerBlobURL:false,langPath:base,corePath:base+'tesseract-core-lstm.js',cacheMethod:'none',
    logger:m=>{if(m.status==='recognizing text')status.textContent='Reading page · '+Math.round(m.progress*100)+'%'}
   });
   if(closed)return;
   const {data:{text}}=await worker.recognize(canvas);
   if(closed||!form.isConnected)return;
   if(text.trim()){
    body.value=[body.value,text.trim()].filter(Boolean).join('\n\n');
    body.dispatchEvent(new Event('input',{bubbles:true}));
    status.textContent='Text added below. Check symbols, equations and spelling before saving.';
    pick.value='';
   }else status.textContent='No text found. Try a brighter, clearer photo.';
  }catch{status.textContent='Could not read this page. Check the photo and try again.'}
  finally{
   dialog?.removeEventListener('close',stop);bitmap?.close();worker?.terminate();
   pick.disabled=language.disabled=save.disabled=false;run.disabled=!pick.files.length;
  }
 };
}
