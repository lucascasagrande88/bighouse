'use strict';
// Keep guest notes separate from the mounted cut and pinned to their own asset.
const NOTES='/storyboards/notas', localKey='plano-camino:';
const memory=new Map();
function recall(k){try{return localStorage.getItem(localKey+k)||memory.get(k)||''}catch{return memory.get(k)||''}}
function saveLocal(k,v){memory.set(k,v);try{if(v)localStorage.setItem(localKey+k,v);else localStorage.removeItem(localKey+k)}catch{}}
function ownerToken(){
 if(!recall('author'))saveLocal('author',Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join(''));
 return recall('author')
}
let community=[], pollId=0, noteVersion='', offline=false;
function belongs(n,s){return n.shot===s.id && n.file===s.file && n.version===s.version}
function myNote(n){return !!n.shared && !!recall('mine:'+n.id)}
function noteActions(n){
 if(!myNote(n))return '';
 return '<div class="noteButtons">'+btn('comment-solve','',n.done?'Reabrir':'Resolver','tinyBtn','',n.id)+btn('comment-edit','','Editar','tinyBtn','',n.id)+btn('comment-delete','','Borrar','tinyBtn warning','',n.id)+'</div>';
}
function mergeNotes(rows){
 if(!b)return;
 const tag=b.revision+'|'+JSON.stringify(rows);
 if(tag===noteVersion)return;
 noteVersion=tag;community=rows;
 for(const s of b.shots){
   const base=s.directorNotes;
   const first=Math.max(0,...base.map(n=>n.number||0))+1;
   const shared=rows.filter(n=>belongs(n,s)).map((n,i)=>({...n,number:first+i,points:[],shared:true}));
   s.notes=base.concat(shared);
 }
 let top=side.scrollTop;
 sidebar();showTools();renderNotes();clips();highlight();
 side.scrollTop=top;
}
async function refreshComments(){
 if(!b||document.hidden||playing||modal.open)return;
 const seq=++pollId;
 try{
   const res=await fetch(NOTES,{cache:'no-store',signal:AbortSignal.timeout(11000)});
   if(!res.ok)throw Error();
   const {notes}=await res.json();
   if(seq!==pollId||playing||modal.open)return;
   if(offline){offline=false;$('#saved').innerHTML=ic('MessageCircle')+'Revisión'}
   mergeNotes(notes);
 }catch{
   if(seq===pollId){offline=true;$('#saved').textContent='Notas sin conexión'}
 }
}
function newNote(position=null,existing=null){
 if(!b)return;
 stop();
 if(grid){grid=false;paint()}
 const s=shot(),isPin=position!==null;
 const uuid=existing?.id||crypto.randomUUID();
 const n=existing?.number||Math.max(0,...s.notes.map(m=>m.number))+1;
 const key='draft:'+s.id+':'+s.file+':'+(existing?.id||'');
 hidden=false;showTools();
 if(isPin&&!existing){draft={kind:'pin',x:position.x,y:position.y,number:n,points:[],text:'',id:'pending'};renderNotes()}
 const x=isPin?position.x*100:0,y=isPin?position.y*100:0;
 const cover='<div class="notePicture"><img alt="" src="'+src(s.file,true)+'">'+(isPin?'<b style="left:'+x+'%;top:'+y+'%">'+n+'</b>':'')+'</div>';
 dialog((existing?'Editar nota':'Comentar')+' · '+s.id,
 '<form id="newComment"><div class="noteTop">'+cover+'<div><b>'+esc(s.title)+'</b><p>'+esc(isPin?'Punto '+n+' sobre la imagen':'Nota general del cuadro')+' · V'+s.version+'</p><small>La nota será visible para quienes tengan el enlace.</small></div></div>'+
 (!existing?'<label class="field">Nombre opcional<input id="noteName" maxlength="38" autocomplete="given-name" placeholder="Invitado" value="'+esc(recall('name'))+'"></label>':'')+
 '<label class="field">Comentario<textarea required id="comment" maxlength="1200" rows="4" placeholder="Qué cambiarías en este cuadro…"></textarea></label>'+
 '<div id="noteError" role="alert"></div><div class="modalfoot"><span class="noteHelp">Enter guarda · Mayús + Enter agrega una línea</span><span class="grow"></span><button type="button" class="clean" data-a="close">Cancelar</button><button type="submit" class="btn black" id="sendNote">Guardar nota</button></div></form>','commentModal');
 const form=$('#newComment'), input=$('#comment');
 input.value=recall(key)||existing?.text||'';
 input.focus();
 input.oninput=()=>saveLocal(key,input.value);
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit()}};
 form.onsubmit=async e=>{
  e.preventDefault();if(!input.value.trim()||$('#sendNote').disabled)return;
  const by=$('#noteName')?.value.trim()||existing?.by||'';
  const data={id:uuid,op:existing?'edit':'add',text:input.value.trim(),by,shot:s.id,file:s.file,version:s.version,kind:isPin?'pin':'general',x:position?.x,y:position?.y};
  if(!existing)saveLocal('name',by);
  await saveComment(data,()=>saveLocal(key,''));
 };
}
let savingNote=false;
modal.addEventListener('cancel',e=>{if(savingNote)e.preventDefault()});
modal.addEventListener('close',()=>{if(draft){draft=null;renderNotes()}});
async function saveComment(payload,commit){
 if(savingNote)return;
 savingNote=true;++pollId;
 const inputs=Array.from(modal.querySelectorAll('button,textarea,input'));
 for(const el of inputs)el.disabled=true;
 if($('#noteError'))$('#noteError').textContent='Guardando…';
 try{
  const resp=await fetch(NOTES,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,secret:ownerToken()}),signal:AbortSignal.timeout(20000)});
  const data=await resp.json().catch(()=>({}));
  if(!resp.ok||!Array.isArray(data.notes))throw new Error(data.error||'No se guardó. Reintentá en unos segundos.');
  if(payload.op==='add')saveLocal('mine:'+payload.id,'1');
  if(payload.op==='delete')saveLocal('mine:'+payload.id,'');
  commit?.();modal.close();draft=null;tab='notes';marked=payload.op==='delete'?null:payload.id;
  document.body.classList.remove('focus');mergeNotes(data.notes);
  side.querySelector('.selected')?.scrollIntoView({block:'nearest'});
  toast(payload.op==='delete'?'Nota borrada':'Nota guardada');
 }catch(err){
  const msg=err.name==='TimeoutError'||err.name==='TypeError'?'No se pudo confirmar el guardado. Revisá la conexión y reintentá.':err.message;
  if($('#noteError'))$('#noteError').textContent=msg;else toast(msg,true);
 }finally{savingNote=false;for(const el of inputs)el.disabled=false}
}
function mine(id){return shot().notes.find(n=>n.id===id&&myNote(n))}
function editComment(id){const n=mine(id);if(n)newNote(n.kind==='pin'?n:null,n)}
function solveComment(id){const n=mine(id);if(n)saveComment({op:'resolve',id,done:!n.done})}
function deleteComment(id){
 const n=mine(id);if(!n)return;
 dialog('Borrar nota · '+shot().id,'<p class="plainText">'+esc(n.text)+'</p><div id="noteError" role="alert"></div><div class="modalfoot"><button class="clean" data-a="close">Cancelar</button><button class="btn black" id="removeNote">Borrar nota</button></div>');
 $('#removeNote').onclick=()=>saveComment({op:'delete',id});
}
document.addEventListener('visibilitychange',refreshComments);
window.addEventListener('focus',refreshComments);
setInterval(refreshComments,18000);
load();


const studioAddress='http://127.0.0.1:8795';
async function noteLayer(s,notes){
 if(!notes.some(n=>n.kind==='pin'))return '';
 const photo=new Image();photo.src=src(s.file);await photo.decode();
 const canvas=document.createElement('canvas');
 const W=canvas.width=photo.naturalWidth,H=canvas.height=photo.naturalHeight;
 const ctx=canvas.getContext('2d'),r=Math.max(12,Math.round(Math.min(W,H)*.026));
 ctx.font='bold '+r+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 notes.forEach((n,i)=>{
   if(n.kind!=='pin')return;
   const x=cl(n.x*W,r,W-r),y=cl(n.y*H,r,H-r);
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle='#ef4b14';ctx.fill();
   ctx.fillStyle='#fff';ctx.fillText(String(i+1),x,y);
 });
 return canvas.toDataURL('image/png');
}
async function studioReq(path,post=null,token=null){
 let res;
 try{
   const params={cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(17000),referrerPolicy:'no-referrer'};
   if(post)Object.assign(params,{method:'POST',headers:{'Content-Type':'application/json','X-Plano-Session':token},body:JSON.stringify(post)});
   res=await fetch(studioAddress+path,params);
 }catch{throw new Error('No se pudo conectar con Storyboards en esta PC. Abrí Storyboards y permití el acceso a la red local en tu navegador.')}
 const result=await res.json();
 if(!res.ok)throw new Error(result.error||'No se pudo iniciar la generación.');
 return result;
}
async function studioDialog(){
 const s=shot(),notes=corrections(s).filter(n=>n.by!=='Guion'||n.shared);
 const url='http://127.0.0.1:8794/#camino/'+encodeURIComponent(s.id);
 const key='regen:'+s.id+':'+s.file;
 const noteHTML=notes.map((n,i)=>'<label><input type="checkbox" data-check="'+i+'" '+((!n.shared||myNote(n))?'checked':'')+'><span><b>'+esc(n.number)+' · '+esc(n.by)+'</b> '+esc(n.text)+'</span></label>').join('');
 const refs=b.shots.filter(a=>a!==s&&a.file).map(a=>'<option value="'+esc(a.id)+'">'+esc(a.id+' · '+a.title)+'</option>').join('');
 dialog('Regenerar · '+s.id,'<form id="studioForm">'+
 '<div class="noteTop"><div class="notePicture"><img src="'+src(s.file,true)+'" alt=""></div><div><b>GPT Image 2.6 · Sunburst</b><p>'+esc(s.title)+' · V'+s.version+'</p><small>Solo la PC del estudio puede generar. La versión anterior se conserva.</small></div></div>'+
 (notes.length?'<label class="field">Notas que se usarán</label><div class="studioChecks">'+noteHTML+'</div>':'')+
 '<label class="field">Indicación para este cuadro<textarea maxlength="4500" class="studioText" id="studioPrompt" rows="3" placeholder="Describí qué querés cambiar"></textarea></label>'+
 '<div class="studioRow"><label class="field">Calidad<select id="studioQuality"><option value="low">Borrador</option><option value="medium">Media</option><option value="high" selected>Alta</option><option value="xhigh">Extra alta</option><option value="max">Máxima</option></select></label>'+
 '<label class="field">Referencia adicional<select id="studioRef"><option value="">Solo el cuadro actual</option>'+refs+'</select></label></div>'+
 '<div id="generationStatus" role="status">Conectando con la PC del estudio…</div><div id="studioError" role="alert"></div>'+
 '<p class="studioHint">Al confirmar se envían a OpenAI la imagen, las marcas seleccionadas y tus indicaciones. La nueva versión aparecerá en este enlace.</p>'+
 '<div class="modalfoot"><a class="studioLink btn" href="'+url+'" target="_blank" rel="noopener noreferrer">Editor local '+ic('ArrowUpRight',14)+'</a><span class="grow"></span><button type="submit" class="btn black" id="sendStudio" disabled>Confirmar y generar</button></div></form>','studioModal');
 const form=$('#studioForm'),send=$('#sendStudio'),input=$('#studioPrompt'),error=$('#studioError'),progress=$('#generationStatus'),quality=$('#studioQuality'),ref=$('#studioRef');
 input.value=recall(key);
 input.oninput=()=>saveLocal(key,input.value);
 const getNotes=()=>Array.from(form.querySelectorAll('input:checked')).map(el=>{const n=notes[+el.dataset.check];return {kind:n.kind==='general'?'general':'pin',x:n.x,y:n.y,text:n.text}});
 let policy=null;
 const quote=()=>{
   if(!policy||!policy.ready)return;
   const rate=policy.costs[quality.value],reserve=rate+0.06+(ref.value?0.04:0);
   send.disabled=policy.spent+reserve>policy.limit;
   progress.textContent=send.disabled?'El límite de gasto de esta PC no alcanza para esta generación.':'Salida estimada USD '+rate.toFixed(5)+' más entradas. Uso acumulado en esta PC USD '+policy.spent.toFixed(3)+' de '+policy.limit.toFixed(2)+'.';
 };
 form.onsubmit=async e=>{
  e.preventDefault();if(send.disabled||!policy?.ready)return;
  const selection=getNotes();
  if(!selection.length&&!input.value.trim()){error.textContent='Escribí un cambio o elegí una de las notas.';input.focus();return}
  send.disabled=true;error.textContent='';progress.textContent='Preparando el cuadro…';
  for(const el of form.querySelectorAll('input,textarea,select'))el.disabled=true;
  try{
    const markup=await noteLayer(s,selection);
    const result=await studioReq('/generate',{shot:s.id,version:s.version,revision:b.revision,requestId:crypto.randomUUID(),notes:selection,markup,prompt:input.value.trim(),quality:quality.value,reference:ref.value,confirmed:true},policy.session);
    const job={id:result.job,shot:s.id,key,started:Date.now()};saveLocal('job',JSON.stringify(job));watchGeneration(job);
  }catch(err){error.textContent=err.message;progress.textContent='Revisá el estado antes de reintentar.'}
 };
 try{
   policy=await studioReq('/status');
   if(!form.isConnected)return;
   if(policy.job){watchGeneration({id:policy.job,shot:policy.shot});progress.textContent='Ya hay un cuadro en proceso. Esperá a que termine.';return}
   if(!policy.ready){progress.textContent=policy.message||'La conexión con OpenAI está pendiente.';return}
   quality.onchange=ref.onchange=quote;quote();
 }catch(e){progress.textContent=e.message}
}
let currentWatch=null;
async function watchGeneration(job){
 if(currentWatch===job.id)return;
 currentWatch=job.id;
 try{
  for(let i=0;i<270;i++){
   const state=await studioReq('/jobs/'+encodeURIComponent(job.id));
   const activeDialog=$('#generationStatus');
   if(state.phase==='error')throw Error(state.error);
   if(state.phase==='done'){
     if(job.key)saveLocal(job.key,'');
     if(activeDialog)modal.close();
     toast(state.selected===false?'El corte cambió. La nueva imagen quedó en Versiones del editor local.':job.shot+' · Nueva versión guardada. Actualizando el montaje…',true);
     for(let n=0;n<30&&b.revision<state.revision;n++){await new Promise(r=>setTimeout(r,1800));await load()}
     return;
   }
   if(activeDialog)activeDialog.textContent=state.label+' · '+job.shot+'. Podés cerrar este panel.';
   await new Promise(r=>setTimeout(r,2100));
  }
  throw Error('El cuadro sigue en proceso. Revisá el editor antes de volver a generar.');
 }catch(e){
   if($('#generationStatus'))$('#generationStatus').textContent=e.message;else toast(e.message,true)
 }finally{currentWatch=null;saveLocal('job','')}
}
try{const current=JSON.parse(recall('job')||'null');if(current&&Date.now()-current.started<650000)watchGeneration(current)}catch{}

