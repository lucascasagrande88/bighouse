'use strict';
(()=>{
 const localEditor=typeof uploadImage==='function'&&typeof swap==='function';
 const max=32*1024*1024;
 const base='http://127.0.0.1:8795/frames/';
 const bar=document.createElement('div');
 bar.id='frameActions';bar.className='tray';
 const glyph=path=>'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
 const control=(name,label,title,path)=>'<button type="button" id="'+name+'" aria-label="'+label+'" title="'+title+'">'+glyph(path)+'<span>'+label+'</span></button>';
 bar.innerHTML=control('frameDownload','Descargar','Descargar el cuadro sin marcas · Mayús + D','M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4')+
 '<i></i>'+control('frameReplace','Reemplazar','Cambiar la imagen · R · También podés arrastrar o pegar','M3 7h17m-4-4 4 4-4 4M21 17H4m4 4-4-4 4-4')+
 '<input type="file" hidden id="frameFile" accept="image/png,image/jpeg,image/webp,.jpg,.jpeg,.png,.webp">';
 stage.append(bar);
 const box=document.createElement('div');box.id='frameNotice';box.hidden=true;
 box.innerHTML='<span class="frameSpinner" hidden></span><span id="frameMsg" role="status" aria-live="polite"></span><button id="frameUndo" hidden>Deshacer</button><button id="frameClose" aria-label="Cerrar aviso">'+glyph('M6 6l12 12M18 6 6 18')+'</button>';
 stage.append(box);
 const undo=$('#frameUndo'),pick=$('#frameFile'),get=$('#frameDownload'),replace=$('#frameReplace'),msg=$('#frameMsg');
 const overlay=document.createElement('div');overlay.id='dropPoster';overlay.hidden=true;
 stage.append(overlay);
 let replacing=false,downloading=false,chosen=null,activeDrop=null,hideTimer,dragTimer,pending=null;
 const shotAt=(i=idx)=>{const s=b.shots[i];return s?{id:s.id,version:localEditor?s.versions.indexOf(ver(s))+1:s.version,rev:b.revision,media:ver(s).file,project:b.id||'camino'}:null};
 const stillCurrent=t=>{const now=shotAt(b.shots.findIndex(s=>s.id===t.id));return now&&now.rev===t.rev&&now.version===t.version&&now.media===t.media&&now.project===t.project};
 const key=t=>'plano:deshacer:'+t.project+':'+t.id;
 function remember(t){try{localStorage.setItem(key(t),JSON.stringify([t.media,t.version]))}catch{}}
 function canUndo(t){try{return localStorage.getItem(key(t))===JSON.stringify([t.media,t.version])}catch{return false}}
 function fitActions(){
  const spare=(stage.clientWidth-board.offsetWidth)/2;
  bar.classList.toggle('stacked',spare<297);
  bar.classList.toggle('compact',spare<178);
  bar.classList.toggle('flat',stage.clientHeight<242);
 }
 new ResizeObserver(fitActions).observe(board);
 new ResizeObserver(fitActions).observe(stage);
 function controls(){
   if(!b)return;
   const t=shotAt();if(!t)return;
   get.disabled=downloading||!t.media||replacing;replace.disabled=replacing;
   replace.title='Reemplazar '+t.id+' · R · O arrastrá una imagen sobre el cuadro';
   get.title='Descargar '+t.id+' sin marcas · Mayús + D';
   bar.classList.toggle('hasUndo',!localEditor&&!replacing&&canUndo(t));
   fitActions();
 }
 const revert=document.createElement('button');revert.id='frameRestore';revert.title='Deshacer el último reemplazo de este cuadro';revert.setAttribute('aria-label',revert.title);
 revert.innerHTML=glyph('M4 11h10a6 6 0 0 1 0 12h-2M9 6l-5 5 5 5');revert.onclick=()=>doUndo(shotAt());bar.append(revert);
 new MutationObserver(controls).observe($('#shot'),{childList:true});
 controls();
 function info(message,mode='normal',t){
   clearTimeout(hideTimer);box.hidden=false;box.dataset.state=mode;msg.textContent=message;
   box.querySelector('.frameSpinner').hidden=mode!=='busy';
   undo.hidden=!t;undo.onclick=t?()=>doUndo(t):null;
   if(mode!=='busy')hideTimer=setTimeout(()=>box.hidden=true,t?18000:mode==='error'?12000:5000);
 }
 $('#frameClose').onclick=()=>box.hidden=true;
 function save(blob,name){
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 }
 const route=(op,t)=>base+op+'/'+encodeURIComponent(t.id)+'/'+t.rev+'/'+t.version;
 const settings=ms=>({cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(ms)});
 async function webCopy(t){
   const res=await fetch(src(t.media),{signal:AbortSignal.timeout(18000)});
   if(!res.ok)throw Error('La imagen todavía no está disponible. Volvé a probar.');
   const raw=await res.blob();
   try{
    const img=await createImageBitmap(raw),canvas=document.createElement('canvas');
    canvas.width=img.width;canvas.height=img.height;
    canvas.getContext('2d').drawImage(img,0,0);img.close();
    return await new Promise(resolve=>canvas.toBlob(png=>resolve(png||raw),'image/png'));
   }catch{return raw}
 }
 async function take(){
  if(!b||replacing||downloading||!ver().file)return;
  stop();const t=shotAt();downloading=true;controls();
  const waiting=setTimeout(()=>info('Preparando '+t.id+'…','busy'),400);
  try{
   let blob,full=false;
   if(localEditor){
    const res=await fetch(src(t.media));if(!res.ok)throw Error('No pudimos abrir el original.');
    blob=await res.blob();full=true;
   }else{
    try{
      const res=await fetch(route('original',t),settings(5500));
      if(res.ok&&/^image\/(png|jpe?g|webp)/.test(res.headers.get('content-type')||'')){blob=await res.blob();full=true}
    }catch{}
    if(!blob)blob=await webCopy(t);
   }
   const ext=({'image/png':'png','image/webp':'webp','image/jpeg':'jpg'})[blob.type]||t.media.split('.').pop();
   if(!blob.size)throw Error('La imagen está vacía.');
   save(blob,t.id+'_V'+t.version+'.'+ext);
   info(t.id+' · '+(full?'Original descargado':'Descarga de la copia publicada')+' · '+ext.toUpperCase());
  }catch(e){info('No se pudo descargar '+t.id+'. Revisá la conexión.','error')}
  finally{clearTimeout(waiting);downloading=false;controls()}
 }
 async function write(op,t,file){
  if(window.PlanoPost?.pending)throw Error('Guardá los ajustes del montaje antes de reemplazar el cuadro.');
  if(!stillCurrent(t))throw Error('La versión cambió. Revisá el cuadro antes de reemplazarlo.');
  let access;
  try{const r=await fetch(base+'session',settings(18000));if(!r.ok)throw Error();access=await r.json()}
  catch{throw Error('Para reemplazar, abrí Plano Sunburst en la PC del estudio y permití el acceso a la red local.')}
  if(!access.session||access.revision!==t.rev)throw Error('El editor y la web tienen versiones distintas. Recargá en unos segundos.');
  const answer=await fetch(route(op,t),{...settings(60000),method:'POST',headers:{'Content-Type':'application/octet-stream','X-Plano-Session':access.session},body:file||new Uint8Array([0])});
  const reply=await answer.json();
  if(!answer.ok)throw Error(reply.error||'No se pudo guardar la imagen.');
  return reply;
 }
 async function waitForCut(t,result){
  info(t.id+' guardado en la PC. Actualizando el enlace…','busy');
  for(let n=0;n<42;n++){
    if(b.revision<result.revision)await load();
    if(b.revision>=result.revision){
      const i=b.shots.findIndex(s=>s.id===t.id),latest=shotAt(i);
      if(!latest||latest.version!==result.version)throw Error('La versión de '+t.id+' volvió a cambiar. Revisá el montaje.');
      if(result.canUndo)remember(latest);
      if(idx===i)paint();
      info(t.id+' · '+(result.undo?'Versión anterior restaurada':'Imagen reemplazada'), 'ok',result.canUndo?latest:null);
      return;
    }
    await new Promise(r=>setTimeout(r,n<8?1100:2000));
  }
  info(t.id+' se guardó en la PC. El enlace todavía no se actualizó. Recargá antes de reintentar.','error')
 }
 function preview(t,file){
   const reader=new FileReader();
   reader.onload=()=>{
    if(!replacing||pending!==t||shot()?.id!==t.id||b.revision!==t.rev)return;
    const im=new Image();im.id='newShotPreview';im.alt='Vista previa de '+t.id;im.src=reader.result;board.append(im);
   };reader.readAsDataURL(file);
 }
 async function exchange(t,file){
   if(!t||!file||replacing||!b)return;
   if(file.size>32*1024*1024||!file.size||!(/^(image\/(png|jpeg|webp))$/i.test(file.type)||(!file.type&&/\.(png|jpg|jpeg|webp)$/i.test(file.name)))){
    info('Elegí un PNG, JPG o WebP de hasta 32 MB.','error');return
   }
   if(!stillCurrent(t)){info('El montaje cambió. Volvé a elegir el cuadro.','error');return}
   const i=b.shots.findIndex(s=>s.id===t.id);stop();if(i!==idx||grid)choose(i);
   replacing=true;pending=t;controls();info('Reemplazando '+t.id+'…','busy');
   try{
    if(localEditor){
      const before=ver().id;
      await uploadImage(file);await flush();
      if(ver().id!==before)info(t.id+' · Nueva versión guardada. Ctrl + Z para deshacer.');
      else info('Es la misma imagen. No se creó otra versión.');
      return;
    }
    preview(t,file);
    let result=await write('replace',t,file);
    if(result.same){info('Es la misma imagen de '+t.id+'. No se creó otra versión.');return}
    await waitForCut(t,result);
   }catch(e){info(e.name==='TypeError'||e.name==='TimeoutError'?'No se pudo confirmar el cambio. Revisá la conexión antes de reintentar.':e.message,'error')}
   finally{pending=null;$('#newShotPreview')?.remove();replacing=false;controls()}
 }
 async function doUndo(t){
   if(replacing||!t)return;
   stop();replacing=true;controls();info('Restaurando '+t.id+'…','busy');
   try{
    const now=shotAt(b.shots.findIndex(s=>s.id===t.id));
    if(!now||now.media!==t.media||now.version!==t.version)throw Error('La imagen volvió a cambiar. Revisá el historial.');
    await waitForCut(now,await write('undo',now));
   }catch(e){info(e.message,'error')}
   finally{replacing=false;controls()}
 }
 new MutationObserver(()=>{
   if(pending&&b&&(shot().id!==pending.id||b.revision!==pending.rev))$('#newShotPreview')?.remove();
 }).observe($('#shot'),{childList:true});
 get.onclick=take;
 replace.onclick=()=>{if(!b||replacing)return;stop();chosen=shotAt();pick.value='';pick.click()};
 pick.onchange=()=>{const f=pick.files[0];if(f)exchange(chosen,f);chosen=null;pick.value=''};
 function ignore(e){return !b||modal.open||e.target.closest?.('input:not([type=range]),textarea,select,[contenteditable]')}
 document.addEventListener('keydown',e=>{
   if(ignore(e)||e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
   const k=e.key.toLowerCase();
   if(k==='r'||(k==='d'&&e.shiftKey)){
    e.preventDefault();e.stopImmediatePropagation();if(k==='r')replace.click();else get.click();
   }
 },true);
 document.addEventListener('paste',e=>{
   if(ignore(e))return;
   const pics=Array.from(e.clipboardData?.files||[]).filter(f=>f.type.startsWith('image/'));
   if(!pics.length)return;
   e.preventDefault();e.stopImmediatePropagation();
   if(pics.length!==1||grid){info('Abrí un cuadro y pegá una sola imagen.','error');return}
   exchange(shotAt(),pics[0]);
 },true);
 const files=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');
 function target(el){
   if(!b||modal.open)return;
   const tile=el.closest('.tile[data-v],.clip[data-clip]');
   if(tile){const t=shotAt(Number(tile.dataset.clip??tile.dataset.v));if(t)return {t,el:tile}}
   if(!grid&&el.closest('#stage')&&!el.closest('button,[role="button"],.tray'))return {t:shotAt(),el:board};
 }
 function clear(){
  clearTimeout(dragTimer);overlay.hidden=true;activeDrop?.el?.classList.remove('frameDrop');activeDrop=null;
 }
 function drag(e){
   if(!files(e)||modal.open)return;
   e.stopImmediatePropagation();e.preventDefault();
   const hit=target(e.target);e.dataTransfer.dropEffect=hit&&!replacing?'copy':'none';
   if(!hit||replacing){clear();return}
   if(playing)stop();
   if(hit.el!==activeDrop?.el){
    clear();activeDrop=hit;hit.el.classList.add('frameDrop');overlay.hidden=false;
    overlay.textContent='Soltá la imagen para reemplazar '+hit.t.id;
   }
   clearTimeout(dragTimer);dragTimer=setTimeout(clear,2200);
 }
 document.addEventListener('dragenter',drag,true);
 document.addEventListener('dragover',drag,true);
 document.addEventListener('dragleave',e=>{if(!e.relatedTarget&&!e.clientX&&!e.clientY)clear()},true);
 document.addEventListener('dragend',clear,true);
 document.addEventListener('drop',e=>{
   if(!files(e)||modal.open)return;
   e.preventDefault();e.stopImmediatePropagation();
   const hit=target(e.target);const chosen=activeDrop;clear();
   if(!hit||replacing)return;
   if(chosen&&(hit.t.id!==chosen.t.id||hit.t.rev!==chosen.t.rev)){info('El destino cambió. Soltá de nuevo sobre el cuadro que querés reemplazar.','error');return}
   if(e.dataTransfer.files.length!==1){info('Soltá una sola imagen por cuadro.','error');return}
   exchange(hit.t,e.dataTransfer.files[0]);
 },true);
})();

