// Receive a port only from the native host. The host delivers it to this top-level origin.
(() => {
 if (window.__studioFilesReady) return;
 window.addEventListener('message', event => {
  if (event.data !== 'portfolio-native-files' || !event.ports.length || window !== top) return;
  const port = event.ports[0];
  let complete;
  port.onmessage = e => { if (complete) { const next=complete;complete=null;next(e.data); } };
  const send = payload => new Promise(resolve => { complete=resolve;port.postMessage(JSON.stringify(payload)); });
  let busy=false;
  async function save(a) {
   if(busy)return;
   busy=true;
   try {
    const blob=await (await fetch(a.href)).blob();
    if(await send({op:'start',name:a.download||'document.pdf',mime:blob.type||'application/octet-stream'})!=='ok')return;
    for(let offset=0;offset<blob.size;offset+=32768){
     const chunk=new Uint8Array(await blob.slice(offset,offset+32768).arrayBuffer());
     if(await send({op:'chunk',data:btoa(String.fromCharCode(...chunk))})!=='ok')return;
    }
    await send({op:'finish'});
   }catch{port.postMessage(JSON.stringify({op:'cancel'}));}finally{busy=false;}
  }
  const matches=a=>a?.tagName==='A'&&a.href?.startsWith('blob:'+location.origin+'/');
  const click=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){if(matches(this)){save(this);return;}return click.call(this);};
  document.addEventListener('click',e=>{const a=e.composedPath().find(matches);if(a){e.preventDefault();save(a)}},true);
  window.print=()=>port.postMessage(JSON.stringify({op:'print'}));
 },false);
 window.__studioFilesReady=true;
})();
