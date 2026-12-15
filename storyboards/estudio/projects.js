'use strict';
// Each edit commits the board, its media references and its shelf entry together.
const projectDB = new Promise((resolve,reject)=>{
 const db=indexedDB.open('storyboards-projects',1);
 db.onupgradeneeded=()=>{for(const store of ['boards','cards'])db.result.createObjectStore(store,{keyPath:'id'})};
 db.onsuccess=()=>resolve(db.result);
 db.onerror=()=>reject(db.error);
});
const shelf=$('#shelf'),progressBox=$('#progress'),urls=new Map();
let saveQueue=Promise.resolve(),saveCount=0,saveError=false,historyBack=[],historyNext=[],drag=null,working=false;
const uid=()=>crypto.randomUUID();
const formats=['9:16','16:9','1:1','4:5','21:9','4:3'];
const fpsChoices=[24,25,30,50,60];
const formatTime=s=>pad(Math.floor(s/60))+':'+pad(Math.floor(s%60));
const fileTitle=()=>b.title.replace(/[^\p{L}\p{N}._ -]/gu,'').trim()||'Storyboards';
function assetURL(key,blob){
 if(!blob)return '';
 if(!urls.has(key))urls.set(key,URL.createObjectURL(blob));
 return urls.get(key)
}
function mediaURL(key,small=false){
 const m=b.media.get(key);
 return m?assetURL(key+(small?'_s':''),small&&m.thumb||m.data):''
}
function releaseURLs(){urls.forEach(u=>URL.revokeObjectURL(u));urls.clear()}
function referenced(p){
 const keys=new Set([p.audio,...p.shots.map(s=>s.file)].filter(Boolean));
 return new Map([...p.media].filter(([k])=>keys.has(k)))
}
function readStore(name,key){
 return projectDB.then(db=>new Promise((ok,fail)=>{
 const store=db.transaction(name).objectStore(name);
 const req=key?store.get(key):store.getAll();
 req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)
 }))
}
async function writeBoard(p,prior){
 const db=await projectDB;
 const cover=p.shots.find(s=>s.file);
 const card={id:p.id,title:p.title,format:p.format,updated:p.updated,count:p.shots.length,duration:p.shots.reduce((a,s)=>a+s.frames,0)/p.fps,cover:p.media.get(cover?.file)?.thumb};
 await new Promise((ok,fail)=>{
 const tx=db.transaction(['boards','cards'],'readwrite'),cards=tx.objectStore('cards');
 const check=cards.get(p.id);
 check.onsuccess=()=>{
   if((check.result?.updated||0)!==prior){tx.abort();fail(Error('El proyecto cambió en otra pestaña. Descargá una copia antes de volver a abrirlo.'));return}
   tx.objectStore('boards').put(p);cards.put(card);
 };
 tx.oncomplete=ok;tx.onabort=()=>fail(tx.error||Error('No se pudo guardar.'));
 })
}
function persist(){
 const prior=b.updated||0;
 b.updated=Math.max(Date.now(),prior+1);
 const p=copy({...b,media:referenced(b)});
 saveCount++;$('#saved').textContent='Guardando…';
 saveQueue=saveQueue.then(async()=>{
   try{await writeBoard(p,prior);saveError=false}
   catch(e){saveError=true;toast(e.name==='QuotaExceededError'?'Sin espacio. Descargá una copia editable.':e.message,true)}
   finally{saveCount--;if(!saveCount)$('#saved').textContent=saveError?'Sin guardar':'Guardado aquí'}
 });return saveQueue
}
async function flush(){await saveQueue;if(saveError)throw Error('No se pudo guardar el proyecto. Descargá una copia editable antes de salir.')}
window.addEventListener('beforeunload',e=>{if(saveCount||saveError||working){e.preventDefault();e.returnValue=''}});
function snapshotBoard(){const {media,...p}=b;return {p:copy(p),idx,frame}}
function remember(){historyBack.push(snapshotBoard());if(historyBack.length>50)historyBack.shift();historyNext=[]}
function undoBoard(redo=false){
 const from=redo?historyNext:historyBack,to=redo?historyBack:historyNext;
 if(!from.length)return toast(redo?'No hay más cambios para rehacer.':'No hay más cambios para deshacer.');
 stop();to.push(snapshotBoard());const prev=from.pop();
 b={...prev.p,updated:b.updated,media:b.media};idx=prev.idx;frame=prev.frame;refreshBoard(false);persist()
}
function showProgress(label){
 working=true;document.body.classList.add('busy');
 progressBox.querySelector('p').textContent=label;
 if(!progressBox.open)progressBox.showModal()
}
progressBox.oncancel=e=>e.preventDefault();
function finishProgress(){
 progressBox.close();progressBox.querySelector('button').hidden=true;working=false;document.body.classList.remove('busy')
}
function warn(err){
 const msg=err.message||String(err);
 if(modal.open){
  let p=modal.querySelector('.error');
  if(!p){p=document.createElement('p');p.className='error';modal.querySelector('.modalbody').append(p)}
  p.textContent=msg;p.scrollIntoView({block:'nearest'})
 }else toast(msg,true)
}
async function runBusy(label,work){
 if(working)return;
 showProgress(label);
 try{await work()}catch(e){warn(e)}finally{finishProgress()}
}
function refreshBoard(rewind=true){
 stop();grid=false;idx=cl(idx,0,b.shots.length-1);timing();if(rewind)frame=offsets[idx];resetDraft();
 document.title=b.title+' · Storyboards';$('#name').textContent=b.title;
 $('#meta').textContent=[b.shots.length+(b.shots.length===1?' plano':' planos'),tc(total,false),b.format,b.fps+' fps'].join('  ·  ');
 $('#total').textContent=tc(total);$('#sound').innerHTML=ic('Music2',16)+'<span class="ell">'+esc(b.audioName||'Agregar música')+'</span>';
 $('#sound').dataset.a='music';$('#sound').title='Editar música';
 document.body.classList.toggle('noaudio',!b.audio);$('#vol').disabled=!b.audio;vol();
 const next=b.audio?mediaURL(b.audio):'';
 if((audio.getAttribute('src')||'')!==next){if(next)audio.src=next;else audio.removeAttribute('src');audio.load()}
 wave=b.peaks||[];
 if(!b.audio)$('#wave').width=0;
 paint();sidebar();timeline(true);highlight()
}
function showEditor(p){
 stop();releaseURLs();b=p;idx=0;frame=0;historyBack=[];historyNext=[];muted=false;tab='directions';
 art.dataset.key='';shelf.hidden=true;
 document.body.classList.remove('loading','catalogOpen','focus','postOpen');
 $('#postDesk').hidden=true;$('#showPost').setAttribute('aria-expanded','false');$('#splash').hidden=true;
 modal.close();history.replaceState(null,'','#'+p.id);refreshBoard();
}
async function startProject(p){
 await writeBoard(p,0);saveError=false;$('#saved').textContent='Guardado aquí';showEditor(p)
}
async function openProject(key){
 await flush();const p=await readStore('boards',key);
 if(!p)throw Error('Este proyecto no está en este navegador. Usá Abrir copia para importar el archivo .storyboard.');
 showEditor(p)
}
function coverCamino(){
 fetch(root+'current.json').then(r=>r.json()).then(data=>{
  const target=$('#caminoCover');if(!target)return;
  const pics=data.shots.filter(s=>s.file);
  for(const f of [.12,.49,.74]){const s=pics[Math.floor(pics.length*f)];if(s?.thumb){const img=new Image();img.src='data:image/webp;base64,'+s.thumb;img.alt='';target.append(img)}}
  $('#caminoMeta').textContent=data.shots.length+' planos · '+formatTime(data.shots.reduce((a,s)=>a+s.frames,0)/data.fps)+' · '+data.format
 }).catch(()=>{})
}
async function projects(){
 await flush();stop();modal.close();b=null;releaseURLs();audio.removeAttribute('src');audio.load();
 historyBack=[];historyNext=[];art.removeAttribute('src');$('#clips').replaceChildren();$('#grid').replaceChildren();
 document.title='Mis proyectos · Storyboards';history.replaceState(null,'',location.pathname);
 document.body.classList.remove('loading','focus','postOpen');document.body.classList.add('catalogOpen');shelf.hidden=false;$('#splash').hidden=true;
 const cards=$('#cards');
 cards.innerHTML='<button class="addCard" data-a="new">'+ic('Plus',30)+'Nuevo proyecto</button><a class="projectCard" href="/storyboards/#camino"><span class="cover" id="caminoCover"></span><span class="cardInfo"><small>PUBLICADO</small><strong>Al lado del camino</strong><span id="caminoMeta">Abrir storyboard</span></span></a>';
 coverCamino();
 const list=await readStore('cards');
 for(const card of list.sort((a,c)=>c.updated-a.updated)){
 const cover=card.cover?'<img alt="" src="'+assetURL(card.id,card.cover)+'">':ic('Film',36);
 const time=new Date(card.updated).toLocaleDateString('es-AR',{day:'numeric',month:'short'});
 cards.insertAdjacentHTML('beforeend','<button class="projectCard" data-a="open" data-v="'+esc(card.id)+'"><span class="cover">'+cover+'</span><span class="cardInfo"><small>BORRADOR · '+esc(time)+'</small><strong>'+esc(card.title)+'</strong><span>'+card.count+(card.count===1?' plano · ':' planos · ')+formatTime(card.duration)+' · '+esc(card.format)+'</span></span></button>')
 }
}
function downloadFile(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
// Binary envelope keeps the original media intact, without expanding it into base64.
function backup(){
 const {media,...data}=b,blobs=[],entries=[];
 for(const [key,m] of referenced(b)){
  entries.push({key,type:m.data.type,size:m.data.size,thumb:m.thumb?.size||0});
  blobs.push(m.data);if(m.thumb)blobs.push(m.thumb)
 }
 const header=new TextEncoder().encode(JSON.stringify({format:'Storyboards-1',data,entries}));
 const size=new DataView(new ArrayBuffer(4));size.setUint32(0,header.length);
 downloadFile(new Blob([size,header,...blobs],{type:'application/octet-stream'}),fileTitle()+'.storyboard');
 toast('Copia editable con imágenes y música. Abrila desde Mis proyectos.')
}
function validateBoard(p){
 const str=x=>typeof x==='string', key=s=>str(s)&&/^[a-z0-9_-]{1,60}$/i.test(s);
 const fx=o=>!o||Object.entries(o).every(([k,v])=>/^(light|warmth|saturation|sharp|vignette|contrast|zoom|hand|scale|x|y)$/.test(k)&&Number.isFinite(v)&&Math.abs(v)<=100);
 const valid=()=>str(p.title)&&formats.includes(p.format)&&fpsChoices.includes(p.fps)&&fx(p.grade)&&Array.isArray(p.peaks)&&p.peaks.every(n=>Number.isFinite(n)&&n>=0&&n<=1)&&(!p.audio||key(p.audio)&&p.media.has(p.audio)&&Number.isFinite(p.audioDuration)&&p.audioDuration>0)&&Array.isArray(p.shots)&&p.shots.length>0&&p.shots.length<=2000&&p.shots.every(s=>key(s.id)&&str(s.title)&&!s.poster&&(!s.file||key(s.file)&&p.media.has(s.file))&&Number.isInteger(s.frames)&&s.frames>0&&s.frames<=3600*p.fps&&fx(s.post)&&Object.hasOwn(statusNames,s.status)&&Array.isArray(s.notes)&&s.notes.every(n=>key(n.id)&&Number.isInteger(n.number)&&str(n.text)&&['general','point'].includes(n.kind)&&[n.x,n.y].every(Number.isFinite)&&Array.isArray(n.points)&&!n.points.length));
 if(!Number.isSafeInteger(p.serial)||p.serial<1||p.serial>1000000||!valid()||p.shots.reduce((sum,s)=>sum+s.frames,0)>p.fps*14400)throw Error('Hay datos inválidos en la copia.')
}
async function restore(file){
 const len=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0);
 if(!len||len>32000000)throw Error('El archivo no es una copia de Storyboards.');
 const pack=JSON.parse(await file.slice(4,4+len).text());
 if(pack.format!=='Storyboards-1')throw Error('Formato de copia desconocido.');
 const p=pack.data;p.media=new Map();let offset=4+len;
 for(const e of pack.entries){
 if(!Number.isSafeInteger(e.size)||e.size<1||!Number.isSafeInteger(e.thumb)||e.thumb<0||!/^(audio|image)\/[\w.+-]+$/.test(e.type)||e.type==='image/svg+xml')throw Error('Archivo de material inválido.');
 const data=file.slice(offset,offset+e.size,e.type);offset+=e.size;
 const thumb=e.thumb?file.slice(offset,offset+e.thumb,'image/webp'):null;offset+=e.thumb;
 p.media.set(e.key,{data,thumb})
 }
 if(offset!==file.size)throw Error('La copia está incompleta.');
 validateBoard(p);p.id=uid();p.updated=Date.now();p.local=true;p.title+=' · Copia';await startProject(p)
}
