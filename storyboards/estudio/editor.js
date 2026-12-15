'use strict';
const imageTypes='image/png,image/jpeg,image/webp,image/avif,image/gif';
const musicTypes='audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac';
const label=(title,html)=>'<label class="field">'+title+html+'</label>';
const input=(name,value='',hint='')=>'<input id="'+name+'" value="'+esc(value)+'" maxlength="180" placeholder="'+esc(hint)+'">';
const area=(name,value='',hint='')=>'<textarea rows="2" id="'+name+'" placeholder="'+esc(hint)+'" maxlength="12000">'+esc(value)+'</textarea>';
const select=(name,list,val)=>'<select id="'+name+'">'+list.map(v=>'<option '+(v===val?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select>';
const actionBtn=(action,title,icon='',primary=false,v='')=>btn(action,icon,title,primary?'btn black':'btn',title,v);
const checkBox=(name,text,checked=true)=>'<label class="option"><input type="checkbox" id="'+name+'" '+(checked?'checked':'')+'>'+text+'</label>';
const musicInput='<input id="newMusic" type="file" accept="'+musicTypes+'">';
const imagesInput='<input id="batch" type="file" multiple accept="'+imageTypes+'">';
const ownTitle=()=>$('#newtitle').value.trim()||'Proyecto sin título';
function projectDialog(){
 dialog('Nuevo proyecto',label('Nombre del proyecto',input('newtitle','','Mi próximo corto'))+
 '<div class="row">'+label('Formato',select('fmt',formats,'9:16'))+label('Fotogramas por segundo',select('fps',fpsChoices,24))+'</div>'+
 label('Música · opcional',musicInput)+label('Imágenes en orden · opcional',imagesInput)+
 label('Guion · una línea por plano',area('newscript','','Dejá todo en blanco para empezar con un plano vacío.'))+
 checkBox('distribute','Repartir los planos a lo largo de la música')+
 '<div class="row end">'+actionBtn('close','Cancelar')+actionBtn('create','Crear proyecto','Plus',true)+'</div>','wide');
 $('#newtitle').focus()
}
async function picture(file){
 if(!imageTypes.split(',').includes(file.type))throw Error('Usá una imagen JPG, PNG, WebP, AVIF o GIF.');
 const img=new Image(),url=URL.createObjectURL(file);
 try{
 img.src=url;await img.decode();const c=document.createElement('canvas'),k=Math.min(1,280/Math.max(img.naturalWidth,img.naturalHeight));
 c.width=Math.max(1,Math.round(k*img.naturalWidth));c.height=Math.max(1,Math.round(k*img.naturalHeight));
 c.getContext('2d').drawImage(img,0,0,c.width,c.height);
 const thumb=await new Promise(ok=>c.toBlob(ok,'image/webp',.82));
 return {data:file,thumb}
 }catch{throw Error('No se pudo abrir '+file.name+'. Probá con otro archivo.')}
 finally{URL.revokeObjectURL(url)}
}
async function soundtrack(file){
 if(!file)return {audio:null,audioName:'',audioDuration:0,peaks:[]};
 if(!file.size||file.size>200*1024*1024)throw Error('Elegí un audio de hasta 200 MB.');
 const context=new (window.AudioContext||window.webkitAudioContext)();
 try{
 const buf=await context.decodeAudioData(await file.arrayBuffer()),channel=buf.getChannelData(0),peaks=[];
 if(!buf.duration||buf.duration>3600)throw Error('long');
 const size=Math.max(1,Math.ceil(channel.length/15000));
 let top=.001;
 for(let i=0;i<channel.length;i+=size){
 let high=0;
 for(let j=i;j<Math.min(i+size,channel.length);j+=5)high=Math.max(high,Math.abs(channel[j]));
 peaks.push(high);top=Math.max(top,high)
 }
 const type=file.type.startsWith('audio/')?file.type:({wav:'audio/wav',ogg:'audio/ogg',flac:'audio/flac',m4a:'audio/mp4',aac:'audio/aac'}[file.name.split('.').pop().toLowerCase()]||'audio/mpeg');
 return {audio:uid(),audioName:file.name,audioDuration:buf.duration,peaks:peaks.map(v=>Math.round(v/top*255)/255),asset:{data:file.slice(0,file.size,type)}}
 }catch(e){throw Error(e.message==='long'?'La pista admite hasta una hora.':'No se pudo leer la música. Probá con MP3 o WAV.')}
 finally{context.close().catch(()=>{})}
}
function setMusic(p,track){
 const {asset,...fields}=track;
 if(asset)p.media.set(track.audio,asset);
 Object.assign(p,fields)
}
function spread(p){
 if(!p.audio)return;
 const count=p.shots.length,frames=Math.max(count,Math.round(p.audioDuration*p.fps));
 p.shots.forEach((s,i)=>s.frames=Math.round((i+1)*frames/count)-Math.round(i*frames/count))
}
function blankShot(p,title='',action=''){
 return {id:'P'+String(++p.serial).padStart(2,'0'),title:title||'Sin título',action,file:null,notes:[],post:{},frames:3*p.fps,status:'review',version:1}
}
async function buildShots(p,files,lines,seconds=3){
 const count=Math.max(1,files.length,lines.length),shots=[];
 if(count+p.shots.length>2000)throw Error('Este proyecto admite hasta 2000 planos.');
 const media=new Map(),temp={serial:p.serial,fps:p.fps};
 for(let i=0;i<count;i++){
 const file=files[i],line=lines[i]||'';
 const s=blankShot(temp,line.slice(0,68)||file?.name.replace(/\.[^.]+$/,'')||'',line);
 s.frames=Math.max(1,Math.round(seconds*p.fps));
 if(file){showProgress('Preparando imagen '+(i+1)+' de '+files.length+'…');s.file=uid();media.set(s.file,await picture(file))}
 shots.push(s)
 }
 return {shots,media,serial:temp.serial}
}
function scriptLines(){return $('#newscript').value.split(/\r?\n/).map(l=>l.trim()).filter(Boolean)}
function moveMedia(p,added){p.serial=added.serial;added.media.forEach((m,k)=>p.media.set(k,m))}
async function createBoard(){
 const p={local:true,id:uid(),updated:Date.now(),title:ownTitle(),format:$('#fmt').value,fps:Number($('#fps').value),serial:0,grade:{},shots:[],media:new Map()};
 const files=[...$('#batch').files],lines=scriptLines();
 setMusic(p,await soundtrack($('#newMusic').files[0]));
 const added=await buildShots(p,files,lines);moveMedia(p,added);p.shots=added.shots;
 if($('#distribute').checked)spread(p);
 await startProject(p)
}
function commitEdit(index=idx){
 idx=index;modal.close();refreshBoard();persist()
}
async function addShots(files,lines,seconds,fitMusic,split){
 const only=b.shots.length===1&&!shot().file&&!shot().action&&!shot().notes.length&&shot().title==='Sin título';
 const added=await buildShots(only?{...b,serial:0}:b,files,lines,seconds);
 const at=only?0:idx+1;
 const previous=shot();
 remember();moveMedia(b,added);
 b.shots.splice(at,only?1:0,...added.shots);
 if(fitMusic)spread(b);
 else if(only&&b.audio&&added.shots.length===1)shot().frames=previous.frames;
 else if(split&&!only&&previous.frames>=added.shots.length+1){
  const parts=[previous,...added.shots],duration=previous.frames;
  parts.forEach((s,i)=>s.frames=Math.round(duration*(i+1)/parts.length)-Math.round(duration*i/parts.length))
 }
 commitEdit(at)
}
function addDialog(){
 dialog('Agregar planos',label('Imágenes · una por plano',imagesInput)+label('Guion · una línea por plano',area('newscript','','Dejá los dos campos vacíos para sumar un plano en blanco.'))+
 label('Duración inicial en segundos','<input type="number" id="seconds" min="0.02" max="3600" step="any" value="3">')+
 (b.audio?checkBox('distribute','Repartir todo el storyboard sobre la música',b.shots.length===1)+checkBox('split','Dividir solo el tiempo del plano actual',false):'')+
 '<div class="row end">'+actionBtn('close','Cancelar')+actionBtn('insert','Agregar','Plus',true)+'</div>');
 if(b.audio)for(const key of ['distribute','split'])$('#'+key).onchange=e=>{if(e.target.checked)$(key==='split'?'#distribute':'#split').checked=false}
}
function musicDialog(){
 dialog('Música',b.audio?'<p><b>'+esc(b.audioName)+'</b> · '+formatTime(b.audioDuration)+'</p><p>Montaje actual · '+tc(total)+'</p>'+label('Reemplazar pista',musicInput)+checkBox('distribute','Repartir los planos de forma pareja en toda la pista',false)+'<div class="row wrap end">'+actionBtn('removeMusic','Quitar música')+actionBtn('applyMusic','Aplicar','Check',true)+'</div>':label('Elegí una pista',musicInput)+checkBox('distribute','Repartir los planos a lo largo de la pista')+'<div class="row end">'+actionBtn('applyMusic','Agregar música','Music2',true)+'</div>')
}
async function applyMusic(remove){
 const file=$('#newMusic').files[0],fitMusic=$('#distribute').checked;
 if(!remove&&!file&&!b.audio)throw Error('Elegí una pista de audio.');
 const track=remove||file?await soundtrack(remove?null:file):null;
 remember();if(track)setMusic(b,track);if(fitMusic&&!remove)spread(b);muted=false;commitEdit(0)
}
async function replaceImage(file){
 const m=await picture(file),key=uid();
 remember();b.media.set(key,m);const s=shot();
 if(s.file)s.version++;
 s.file=key;if(s.title==='Sin título')s.title=file.name.replace(/\.[^.]+$/,'');
 commitEdit()
}
const directions={action:'Acción',cue:'Señal musical',camera:'Cámara',lens:'Encuadre y lente',light:'Luz',lock:'Continuidad',exit:'Empalme'};
function editDialog(){
 const s=shot();
 dialog('Editar plano · '+s.id,label('Título',input('shotTitle',s.title))+
 '<div class="row">'+label('Duración en segundos','<input type="number" id="duration" min="0.01" max="3600" step="any" value="'+Number((s.frames/b.fps).toFixed(4))+'">')+
 label('Posición','<input type="number" id="position" step="1" min="1" max="'+b.shots.length+'" value="'+(idx+1)+'">')+'</div>'+
 label('Estado',select('status',Object.values(statusNames),statusNames[s.status]))+
 Object.entries(directions).map(([k,l])=>label(l,k==='action'?area('edit-'+k,s[k]):input('edit-'+k,s[k]))).join('')+
 '<div class="row end sticky">'+actionBtn('deleteShot','Eliminar')+actionBtn('close','Cancelar')+actionBtn('applyShot','Guardar','Check',true)+'</div>','wide')
}
function editShot(){
 const duration=Number($('#duration').value),position=Number($('#position').value)-1;
 if(!Number.isInteger(position)||position<0||position>=b.shots.length||duration<=0||duration>3600)throw Error('Revisá la duración y la posición.');
 remember();const s=shot();s.title=$('#shotTitle').value.trim()||'Sin título';s.frames=Math.max(1,Math.round(duration*b.fps));
 s.status=Object.keys(statusNames)[$('#status').selectedIndex];
 for(const key of Object.keys(directions))s[key]=$('#edit-'+key).value.trim();
 b.shots.splice(idx,1);b.shots.splice(position,0,s);commitEdit(position)
}
function editorSide(){
 const s=shot();
 $('#shot').innerHTML='<div class="row"><div class="shotno"><b>'+esc(s.id)+'</b><em> PLANO '+pad(idx+1)+' / '+b.shots.length+'</em></div><div class="grow"></div><span class="status '+s.status+'">'+esc(statusNames[s.status])+'</span></div><button class="shot-title" data-a="edit">'+esc(s.title)+'</button><div class="time"><span class="mono">'+tc(offsets[idx])+' – '+tc(offsets[idx]+s.frames)+'</span><button class="chip" data-a="length">'+sec(s.frames)+'</button></div>';
 $('#tabs').innerHTML=btn('tab','','Dirección',tab==='directions'?'on':'','Dirección','directions')+btn('tab','','Notas · '+s.notes.length,tab==='notes'?'on':'','Notas','notes')+'<span class="grow"></span>'+btn('image','Image','','','Cargar imagen')+btn('edit','List','','','Editar plano')+btn('comment','MessageCircle','','','Comentar');
 const controls='<div class="row wrap mini">'+btn('left','ChevronLeft','','ico','Mover antes')+btn('right','ChevronRight','','ico','Mover después')+btn('duplicate','Copy','Duplicar','clean')+btn('splitShot','Plus','Dividir','clean')+'</div>';
 if(tab==='notes')side.innerHTML=s.notes.map(n=>'<article class="note '+(n.id===marked?'selected':'')+'"><div class="row"><span class="num">'+n.number+'</span><button data-a="editNote" data-v="'+n.id+'">Editar</button><span class="grow"></span>'+btn('deleteNote','X','','ico','Borrar nota',n.id)+'</div><div class="body">'+esc(n.text)+'</div></article>').join('')||'<p class="emptytext">Tocá una parte del cuadro o el botón de comentario para dejar una nota.</p>';
 else side.innerHTML=controls+(!s.file?'<button class="addImage" data-a="image">'+ic('Image')+'Cargar imagen</button>':'')+
 Object.entries(directions).map(([key,title])=>s[key]?'<div class="direction"><h3>'+title+'</h3><p>'+esc(s[key])+'</p></div>':'').join('')+'<button class="clean" data-a="edit">'+ic('List')+'Editar acción y cámara</button>';
 side.scrollTop=0;
 $('#empty').innerHTML=s.file?'':'<button data-a="image" class="uploadHere">'+ic('Image',26)+'Cargar imagen</button>'
}
let notePoint=null;
function newNote(point=null,existing=null){
 if(!b)return;
 notePoint=point;
 dialog(existing?'Editar nota':'Nueva nota · '+shot().id,label('Comentario',area('noteBody',existing?.text||'','Escribí tu indicación'))+'<div class="row end">'+actionBtn('saveNote','Guardar nota','Check',true,existing?.id||'')+'</div>');$('#noteBody').focus()
}
function saveNote(key){
 const text=$('#noteBody').value.trim();if(!text)throw Error('Escribí una nota.');
 remember();const notes=shot().notes;
 if(key)notes.find(n=>n.id===key).text=text;
 else notes.push({id:uid(),text,number:1+Math.max(0,...notes.map(n=>n.number)),x:notePoint?.x??.5,y:notePoint?.y??.5,kind:notePoint?'point':'general',points:[],done:false});
 tab='notes';commitEdit()
}

const viewAct=act;
act=function(a,v=''){
 if(working)return;
 try{
 if(playing&&!['mute','play','focus','plus','minus','fit','tlminus','tlplus'].includes(a))stop();
 switch(a){
 case 'new':return projectDialog();
 case 'create':return runBusy('Creando proyecto…',createBoard);
 case 'open':return runBusy('Abriendo…',()=>openProject(v));
 case 'projects':return runBusy('Guardando…',projects);
 case 'restore':return $('#restoreFile').click();
 case 'close':return modal.close();
 }
 if(!b)return;
 switch(a){
 case 'add':return addDialog();
 case 'insert':{
 const seconds=Number($('#seconds').value);
 if(!seconds||seconds<0||seconds>3600)throw Error('Ingresá una duración de hasta una hora.');
 return runBusy('Agregando planos…',()=>addShots([...$('#batch').files],scriptLines(),seconds,$('#distribute')?.checked,$('#split')?.checked))
 }
 case 'music':return musicDialog();
 case 'applyMusic':case 'removeMusic':return runBusy('Preparando pista…',()=>applyMusic(a==='removeMusic'));
 case 'backup':return backup();
 case 'image':return $('#replaceFile').click();
 case 'edit':return editDialog();
 case 'applyShot':return editShot();
 case 'settings':return dialog('Proyecto',label('Nombre',input('newtitle',b.title))+label('Formato',select('fmt',formats,b.format))+'<div class="row end">'+btn('deleteProject','','Eliminar proyecto','clean danger')+actionBtn('cancelSettings','Cancelar')+actionBtn('applyProject','Guardar','Check',true)+'</div>');
 case 'cancelSettings':return modal.close();
 case 'deleteProject':return dialog('Eliminar proyecto','<p>Vas a borrar <b>'+esc(b.title)+'</b> y sus archivos de este navegador. Esta acción es definitiva.</p><div class="row wrap end">'+actionBtn('close','Cancelar')+actionBtn('confirmDeleteProject','Eliminar proyecto','X',true)+'</div>');
 case 'confirmDeleteProject':return runBusy('Eliminando…',async()=>{
 await flush();const db=await projectDB;
 await new Promise((yes,no)=>{
  const tx=db.transaction(['cards','boards'],'readwrite'),request=tx.objectStore('cards').get(b.id);
  request.onsuccess=()=>{
   if(request.result?.updated!==b.updated){tx.abort();return}
   tx.objectStore('cards').delete(b.id);tx.objectStore('boards').delete(b.id)
  };
  tx.oncomplete=yes;tx.onabort=()=>no(Error('No se pudo eliminar. Comprobá que el proyecto no haya cambiado en otra pestaña.'))
 });
 await projects()
 });
 case 'applyProject':remember();b.title=ownTitle();b.format=$('#fmt').value;return commitEdit();
 case 'undo':return undoBoard();
 case 'left':case 'right':{
 const next=idx+(a==='left'?-1:1);if(next<0||next>=b.shots.length)return;
 remember();const current=b.shots.splice(idx,1)[0];b.shots.splice(next,0,current);return commitEdit(next)
 }
 case 'duplicate':case 'splitShot':{
 if(b.shots.length>=2000)return toast('Límite de 2000 planos.');
 if(a==='splitShot'&&shot().frames<2)return toast('Este plano tiene un solo fotograma.');
 remember();const s=copy(shot());s.id=blankShot(b).id;
 if(a==='splitShot'){const n=frame-offsets[idx]||Math.floor(s.frames/2);shot().frames=n;s.frames-=n}
 b.shots.splice(idx+1,0,s);return commitEdit(idx+1)
 }
 case 'deleteShot':return dialog('Eliminar plano','<p>Se va a quitar '+esc(shot().id)+' del montaje.</p><div class="row end">'+actionBtn('edit','Volver')+actionBtn('confirmDelete','Eliminar','X',true)+'</div>');
 case 'confirmDelete':remember();b.shots.splice(idx,1);if(!b.shots.length)b.shots.push(blankShot(b));return commitEdit(Math.min(idx,b.shots.length-1));
 case 'saveNote':return saveNote(v);
 case 'editNote':return newNote(null,shot().notes.find(n=>n.id===v));
 case 'deleteNote':remember();shot().notes=shot().notes.filter(n=>n.id!==v);return commitEdit();
 default:return viewAct(a,v)
 }
 }catch(e){warn(e)}
};
function pickFile(el,fn){
 el.onchange=()=>{const f=el.files[0];el.value='';if(f)runBusy('Abriendo archivo…',()=>fn(f))}
}
pickFile($('#restoreFile'),restore);pickFile($('#replaceFile'),replaceImage);
function importDrop(inputFiles){
 const files=[...inputFiles],images=files.filter(f=>f.type.startsWith('image/')),song=files.find(f=>f.type.startsWith('audio/'));
 if(song&&!images.length){musicDialog();const transfer=new DataTransfer();transfer.items.add(song);$('#newMusic').files=transfer.files;return}
 if(!images.length)return toast('Arrastrá una imagen o una pista de audio.');
 stop();runBusy('Cargando imágenes…',()=>images.length===1?replaceImage(images[0]):addShots(images,[],3,b.audio&&b.shots.length===1,false))
}
stage.ondragover=e=>{if(b){e.preventDefault();board.classList.add('dropping')}};
stage.ondragleave=e=>{if(!stage.contains(e.relatedTarget))board.classList.remove('dropping')};
stage.ondrop=e=>{e.preventDefault();board.classList.remove('dropping');if(b&&!working&&!modal.open)importDrop(e.dataTransfer.files)};
document.addEventListener('paste',e=>{if(b&&!modal.open&&!working&&e.clipboardData.files.length){e.preventDefault();importDrop(e.clipboardData.files)}});
document.addEventListener('keydown',e=>{
 if(!b||working||modal.open||e.target.matches('input,textarea,select'))return;
 const k=e.key.toLowerCase();
 if((e.ctrlKey||e.metaKey)&&['z','y','s'].includes(k)){e.preventDefault();if(k==='s')backup();else undoBoard(e.shiftKey||k==='y');return}
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(k==='r')act('image');
 if(k==='d'&&e.shiftKey&&shot().file){const f=b.media.get(shot().file).data;downloadFile(f,shot().id+'.'+f.type.split('/')[1])}
});
window.addEventListener('DOMContentLoaded',async()=>{
 const key=location.hash.slice(1);
 try{
 if(key&&key!=='nuevo'){try{await openProject(key);return}catch(err){warn(err)}}
 await projects();if(key==='nuevo')projectDialog()
 }catch(err){document.body.classList.remove('loading');warn(err)}
});
