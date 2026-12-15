'use strict';
const $=q=>document.querySelector(q), $$=q=>Array.from(document.querySelectorAll(q)), enc=encodeURIComponent,cl=(v,lo,hi)=>Math.max(lo,Math.min(hi,v)),id=()=>crypto.randomUUID().slice(0,12),copy=structuredClone,
esc=v=>String(v??'').replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a])),
el=(name,props)=>'<'+name+' '+Object.entries(props).map(([k,v])=>k+'="'+esc(v)+'"').join(' ')+'/>',
ic=(k,n=17)=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(paths[k]||paths.Circle).map(x=>el(...x)).join('')}</svg>`,
btn=(a,k,label='',cls='ico',title='',d='')=>`<button class="${cls}" data-a="${a}" data-v="${esc(d)}" title="${esc(title||label)}" aria-label="${esc(title||label)}">${k?ic(k):''}${label}</button>`;
const modal=$('#modal'),strip=$('#strip'),audio=$('#audio'),board=$('#artboard'),art=$('#art'),side=$('#detail'),panel=$('aside'),stage=$('#stage');

let b,idx=0,frame=0,total=0,offsets=[],edges=[],tl=42,perTime=true,tab='directions',scale=1,pan=[0,0],hidden=false,grid=false,marked=null,draft=null,wave=[],muted=false,playing=false,raf,t0,f0,toastTimer,playingAudio=false;
const root='/storyboards/datos/', shot=()=>b.shots[idx],ver=(s=shot())=>s,pad=v=>String(v).padStart(2,'0');
const src=(f,low=false)=>!f?'':b?.local?mediaURL(f,low):low?b.thumbs.get(f):root+f;
const statusNames={review:'En revisión',changes:'Con cambios',done:'Aprobado'};
const tc=(f,frames=true)=>pad(Math.floor(f/b.fps/60))+':'+pad(Math.floor(f/b.fps)%60)+(frames?':'+pad(Math.floor(f)%b.fps):''),sec=n=>(n/b.fps).toFixed(2).replace('.',',')+' s';
$$('[data-i]').forEach(e=>{e.insertAdjacentHTML('afterbegin',ic(e.dataset.i));e.setAttribute('aria-label',e.title||e.innerText)});
function toast(s,long=false){let e=$('#toast');e.textContent=s;e.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove('show'),long?8000:3400)}
function timing(){total=0;offsets=b.shots.map(s=>{let p=total;total+=s.frames;return p});frame=cl(frame,0,total-1);idx=cl(idx,0,b.shots.length-1)}
function resetDraft(){draft=null;marked=null;pan=[0,0];scale=1}
function choose(i,center=true,go=null){if(i<0||i>=b.shots.length)return;stop();idx=i;frame=go??offsets[i];resetDraft();if(grid){grid=false;stage.classList.remove('overview')}paint();sidebar();highlight();paintHead();if(center)reveal();rememberPlace()}
function rememberPlace(){}
function vol(){audio.muted=muted;$('#vol').innerHTML=ic(muted||!b.audio?'VolumeX':'Volume2',17);$('#vol').title=(!b.audio?'Agregar audio':muted?'Activar audio':'Silenciar')+' · M'}
function stepTo(f,follow=false){
 frame=cl(Math.floor(f),0,total-1);let i=offsets.findLastIndex(k=>k<=frame);
 if(idx!==i){idx=i;resetDraft();paint();sidebar();highlight()}
 paintHead();if(follow)reveal()
}
function stop(){window.PlanoPost?.stopped();const was=playing;cancelAnimationFrame(raf);playing=false;playLabel();playingAudio=false;audio.pause();document.body.classList.remove('playing');$('#play').innerHTML=ic('Play');if(b){rememberPlace();if(was){showTools();renderNotes()}}}
function start(){
 if(playing)return stop();if(grid){grid=false;paint()}if(frame>=total-1&&!window.PlanoPost?.previewing){frame=0;idx=0;paint();sidebar();highlight()}
 f0=frame;t0=performance.now();playing=true;window.PlanoPost?.started();playLabel();document.body.classList.add('playing');$('#play').innerHTML=ic('Pause');
 playingAudio=false;renderNotes();
 if(b.audio&&f0/b.fps<b.audioDuration){audio.currentTime=f0/b.fps;playingAudio=true;audio.play().catch(()=>{if(playing){playingAudio=false;t0=performance.now();toast('No se pudo reproducir el audio. El montaje sigue en silencio.')}})}
 function tick(){
  if(!playing)return;
  if(playingAudio&&audio.ended){f0=Math.round(b.audioDuration*b.fps);t0=performance.now();playingAudio=false}
  if(playingAudio&&audio.seeking){raf=requestAnimationFrame(tick);return}
  const f=playingAudio?Math.max(f0,audio.currentTime*b.fps+.0001):f0+(performance.now()-t0)*b.fps/1000;
  if(window.PlanoPost?.limit(f))return;if(f>=total){stepTo(total-1,true);stop();return}stepTo(f,true);raf=requestAnimationFrame(tick)
 }tick()
}
function xAt(f){let j=cl(offsets.findLastIndex(n=>n<=f),0,b.shots.length-1);return edges[j]+(f-offsets[j])/b.shots[j].frames*(edges[j+1]-edges[j])}
function fAt(x){let j=cl(edges.findLastIndex(n=>n<=x),0,b.shots.length-1);return offsets[j]+(x-edges[j])/(edges[j+1]-edges[j])*b.shots[j].frames}
function paintHead(){window.PlanoPost?.tick();$('#current').textContent=tc(frame);$('#head').style.left=(18+xAt(frame))+'px'}
function timeline(center=true){
 let w=0;edges=b.shots.map((s,j)=>{let v=w;w+=perTime?Math.max(16,(18+tl*1.4)*s.frames/b.fps):Math.round(41+tl*.93);return v});edges.push(w);
 $('#mode').innerHTML=ic(perTime?'Clock':'GalleryHorizontal',16);$('#mode').classList.toggle('on',perTime);
 $('#sequence').style.width=w+36+'px';$('#sequence').style.minWidth=w+36+'px';
 let html='',last=-150;let unit=total/b.fps>480?10:total/b.fps>150?5:1;
 for(let s=0;s<total/b.fps;s+=unit){let x=xAt(s*b.fps);html+=`<i style="left:${x}px"></i>`;if(x-last>=64&&x<w-30){html+=`<span style="left:${x}px">${tc(s*b.fps,false)}</span>`;last=x}}
 $('#ruler').innerHTML=html;clips();paintWave();paintHead();if(center)reveal(true)
}
function clips(){
 $('#clips').innerHTML=b.shots.map((s,j)=>{
   const n=ver(s).notes.filter(n=>!n.done).length,w=edges[j+1]-edges[j],u=src(ver(s).file,true);
   return `<div role="button" tabindex="0" draggable="false" title="${esc(s.id+' · '+s.title+' · '+sec(s.frames))}" data-clip="${j}" class="clip ${idx===j?'active':''}" style="width:${w}px"><div class="tilepic">${u?`<img draggable="false" src="${u}" alt="">`:''}${w>37?`<code>${esc(s.id)}</code>`:''}${w>38&&(s.status==='done'||n)?`<em>${s.status==='done'?ic('Check',11):ic('MessageCircle',10)+n}</em>`:''}</div>${j<b.shots.length-1?`<div class="dragtime" draggable="false" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Corte ${esc(s.id)} y ${esc(b.shots[j+1].id)}" title="Arrastrá para ajustar el corte · Flechas para mover un fotograma"></div>`:''}</div>`
 }).join('')
}
function highlight(){$$('.clip.active').forEach(c=>c.classList.remove('active'));$('#clips').children[idx]?.classList.add('active');$('.back').disabled=!idx;$('.forward').disabled=idx===b.shots.length-1}
function reveal(center=false){
 let x=xAt(frame)+18,W=strip.clientWidth;
 if(center)strip.scrollLeft=x-W*.49;
 else if(x<strip.scrollLeft+10||x>strip.scrollLeft+W-35)strip.scrollLeft=x-W*(playing?.25:.49)
}
function paintWave(){
 if(!b.audio||!edges.length)return;let can=$('#wave'),W=edges.at(-1),H=can.clientHeight||36;
 can.width=Math.min(22000,W*1.5);can.height=H*2;let c=can.getContext('2d');c.scale(can.width/W,2);c.fillStyle=muted?'#b5b4bf':'#8073c9';c.fillRect(0,H/2,W,.6);
 if(!wave.length)return;
 for(let x=0;x<W;x+=Math.max(2,W/16000)){let i=Math.floor(fAt(x)/(b.fps*b.audioDuration)*wave.length);if(i>=wave.length)continue;
  let z=Math.round(wave[i]*H*.86)+1;c.fillRect(x,(H-z)/2,1.27,z)}
}
function seek(e){const x=e.clientX-$('#ruler').getBoundingClientRect().left;stepTo(fAt(x));rememberPlace()}
for(const elm of [$('#ruler'),$('#wave')]){elm.onpointerdown=e=>{stop();elm.setPointerCapture(e.pointerId);seek(e)};elm.onpointermove=e=>{if(elm.hasPointerCapture(e.pointerId))seek(e)}}
strip.addEventListener('wheel',e=>{if(e.ctrlKey){e.preventDefault();zoomTime(tl-Math.sign(e.deltaY)*6)}else if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){strip.scrollLeft+=e.deltaY;e.preventDefault()}},{passive:false})
function zoomTime(n){tl=cl(n,0,100);$('#slider').value=tl;timeline()}
$('#slider').oninput=e=>zoomTime(+e.target.value);
const film=$('#clips');
film.onclick=e=>{let item=e.target.closest('.clip');if(item&&!e.target.closest('.dragtime'))choose(+item.dataset.clip)};
film.onkeydown=e=>{if(e.key==='Enter')choose(+e.target.closest('.clip').dataset.clip)};
function fit(){
 if(!b)return;
 let r=b.format.split(':').map(Number).reduce((a,c)=>a/c);
 let sm=innerWidth<650,h=Math.min(stage.clientHeight-(sm?16:44),(stage.clientWidth-(sm?100:160))/r),w=h*r;
 board.style.width=w+'px';board.style.height=h+'px';stage.style.setProperty('--iw',w+'px');
 pan=[cl(pan[0],-w*scale*.55,w*scale*.55),cl(pan[1],-h*scale*.55,h*scale*.55)];
 board.style.transform='translate('+pan[0]+'px,'+pan[1]+'px) scale('+scale+')';board.style.setProperty('--inv',1/scale);
 $('#zoomval').textContent=Math.round(scale*100)+'%';stage.classList.toggle('iszoom',scale!==1||pan[0]!==0||pan[1]!==0);
}
function zoomBy(f,x,y){
 let next=cl(scale*f,.45,6),r=stage.getBoundingClientRect();
 if(x!==undefined){pan[0]+=(x-r.left-r.width/2-pan[0])*(1-next/scale);pan[1]+=(y-r.top-r.height/2-pan[1])*(1-next/scale)}
 scale=next;if(Math.abs(scale-1)<.01){scale=1;pan=[0,0]}fit()
}
function geom(n){
 let [a,c]=n.points[0]||[n.x,n.y],[m,t]=n.points.at(-1)||[a,c],cx=(a+m)/2,cy=(c+t)/2,rx=Math.abs(m-a)/2,ry=Math.abs(t-c)/2;
 if(Math.max(rx,ry)<.013){rx=.076;ry=.046}
 return {cx,cy,rx,ry}
}
function renderNotes(){
 let marks=(hidden||playing)?[]:ver().notes.filter(n=>!n.done&&n.kind!=='general');if(draft&&!playing)marks=[...marks,draft];
 $('#pins').innerHTML=marks.map(n=>`<button class="pin ${n===draft?'new':''} ${n.id===marked?'hover':''}" style="left:${n.x*100}%;top:${n.y*100}%;scale:var(--inv);transform-origin:0 0" data-a="mark" data-v="${n.id}" aria-label="Nota ${n.number}">${n.number}${n.text?`<span class="tip">${esc(n.text)}</span>`:''}</button>`).join('');
 let lines=marks.map(n=>{
  let {cx,cy,rx,ry}=geom(n);
  if(n.kind==='circle')return `<ellipse cx="${cx*1000}" cy="${cy*1000}" rx="${rx*1000}" ry="${ry*1000}"/>`;
  if(n.kind==='pen')return `<polyline points="${n.points.map(([x,y])=>x*1000+','+y*1000).join(' ')}"/>`;
  if(n.kind==='cross')return `<path d="M${1000*(cx-rx)},${1000*(cy-ry)} L${1000*(cx+rx)},${1000*(cy+ry)} M${1000*(cx+rx)},${1000*(cy-ry)} L${1000*(cx-rx)},${1000*(cy+ry)}"/>`;
  return ''
 }).join('');
 $('#drawing').innerHTML=`<g fill="none" stroke="#ff5723" stroke-linejoin="round" stroke-linecap="round" stroke-width="7">${lines}</g>`
}
stage.addEventListener('wheel',e=>{if(grid)return;e.preventDefault();zoomBy(Math.exp(-e.deltaY*.0018),e.clientX,e.clientY)},{passive:false});
function dialog(title,html,cls=''){
 stop();modal.className=cls;modal.innerHTML=`<div class="modalhead"><h2>${esc(title)}</h2>${btn('close','X','','ico','Cerrar')}</div><div class="modalbody">${html}</div>`;
 if(!modal.open)modal.showModal();modal.scrollTop=0
}
function reviewList(mode){
 const tests={open:s=>s.status!=='done',notes:s=>corrections(s).length>0,done:s=>s.status==='done',all:()=>true};
 const names={open:'Por revisar',notes:'Con notas',done:'Aprobados',all:'Todos'};
 const filters=Object.keys(tests).map(k=>btn('reviewlist','',names[k]+' · '+b.shots.filter(tests[k]).length,k===mode?'on':'',names[k],k)).join('');
 dialog('Revisión del storyboard','<div class="modtabs">'+filters+'</div><label class="field"><input type="search" id="searchReview" placeholder="Buscá un plano, una frase o un comentario" aria-label="Buscar"></label><div id="reviewRows"></div>','wide');
 const query=$('#searchReview');
 function update(){
   const lower=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
   $('#reviewRows').innerHTML=b.shots.map((s,i)=>{
    const notes=corrections(s).map(n=>n.text);
    if(!tests[mode](s)||!lower([s.id,s.title,s.action,s.cue,s.camera,...notes].join(' ')).includes(lower(query.value)))return '';
    return '<button class="menuline" data-a="navshot" data-v="'+i+'">'+(ver(s).file?'<img src="'+src(ver(s).file,true)+'" loading="lazy" width="48" height="72" style="object-fit:cover;border-radius:5px">':ic('Image'))+'<span class="grow"><b>'+s.id+' · '+esc(s.title)+'</b><small>'+esc(notes.length?notes.join(' · '):s.cue||s.action)+'</small></span><span class="chip">'+esc(statusNames[s.status])+'</span><span class="mono">'+tc(offsets[i])+'</span></button>'
   }).join('')||'<p>Sin planos para esta selección.</p>'
 }
 query.oninput=update;update();query.focus()
}

const corrections=s=>s.notes.filter(n=>!n.done), baseLink=()=>location.origin+'/storyboards/';
const playLabel=()=>{const p=$('#play');p.title=playing?'Pausar · Espacio':'Reproducir · Espacio';p.setAttribute('aria-label',p.title)};
function showTools(){
 $('#eyes').innerHTML=ic(hidden?'EyeOff':'Eye'); $('#eyes').classList.toggle('on',hidden);
 $('#eyes').hidden=!shot().notes.some(n=>!n.done&&n.kind!=='general');
 $('#hint').textContent=b.local?'Arrastrá imágenes al visor · Espacio para reproducir':'Clic para comentar · Arrastrá para reemplazar';
 $('#expand').innerHTML=ic(document.body.classList.contains('focus')?'Minimize2':'Maximize2');
}
function paint(){
 const s=shot();
 stage.classList.toggle('overview',grid);
 for(let a of ['single','grid'])$('#viewmode [data-a='+a+']').classList.toggle('on',(a==='grid')===grid);
 if(grid){
   $('#grid').innerHTML=b.shots.map((v,i)=>'<button class="tile '+(i===idx?'on':'')+'" data-a="tile" data-v="'+i+'">'+(v.file?'<img src="'+src(v.file,true)+'" alt="">':'<div>Sin imagen</div>')+'<div class="ell"><b>'+esc(v.id)+'</b> '+esc(v.title)+'</div></button>').join('');return
 }
 let ov=$('#overlay');if(s.poster)ov.src=src(s.poster);else ov.removeAttribute('src');
 if(s.file){
   if(art.dataset.key!==s.file){
     art.dataset.key=s.file;art.alt=s.title;
     const img=new Image();img.onload=()=>{if(b&&shot()?.file===s.file){art.src=img.src;fit()}};
     art.src=src(s.file,true);img.src=src(s.file);
     for(const next of b.shots.slice(idx+1,idx+5)){if(next.file){let i=new Image();i.fetchPriority="low";i.src=src(next.file)}}
   }
 }else{art.removeAttribute('src');art.dataset.key=''}
 $('#empty').textContent=s.file?'':'Sin imagen';
 showTools();fit();renderNotes();window.PlanoPost?.update();
}
art.onload=()=>{if(b)fit()};
function sidebar(){
 if(b.local)return editorSide();
 const s=shot(), n=s.notes, count=corrections(s).length;
 $('#shot').innerHTML='<div class="row"><div class="shotno"><b>'+esc(s.id)+'</b><em> PLANO '+pad(idx+1)+' / '+b.shots.length+'</em></div><span class="grow"></span><span class="status '+s.status+'">'+esc(statusNames[s.status])+'</span></div><div class="shot-title">'+esc(s.title)+'</div><div class="time">'+ic('Clock3',14)+'<span class="mono">'+tc(offsets[idx])+' – '+tc(offsets[idx]+s.frames)+'</span><button class="chip" data-a="length" title="Ajustar duración">'+sec(s.frames)+'</button></div>';
 $('#tabs').innerHTML=btn('tab','','Dirección',tab==='directions'?'on':'','Dirección','directions')+btn('tab','','Notas <span class="count">'+count+'</span>',tab==='notes'?'on':'','Notas','notes')+'<span class="grow"></span><small>V'+s.version+'</small>'+btn('comment','MessageCircle','','quick','Comentar')+btn('studio','RotateCcw','','quick','Regenerar');
 if(tab==='notes'){
  side.innerHTML=n.map(m=>'<article class="note '+(m.id===marked?'selected':'')+(m.done?' resolved':'')+'" data-a="mark" data-v="'+m.id+'" tabindex="0" role="button"><div class="row"><span class="num">'+m.number+'</span><b>'+esc(m.by)+'</b><span class="tiny">'+(m.done?'Resuelta':m.kind==='general'?'General':'Sobre el plano')+'</span></div><div class="body">'+esc(m.text)+'</div>'+noteActions(m)+'</article>').join('')||'<div class="emptytext">Tocá un punto de la foto para dejar una nota.</div>';
 }else{
  side.innerHTML=Object.entries({action:'Acción',cue:'Señal musical',lens:'Encuadre y lente',camera:'Cámara',light:'Luz',lock:'Continuidad',exit:'Empalme'}).map(([k,label])=>s[k]?'<div class="direction"><h3>'+label+'</h3><p>'+esc(s[k])+'</p></div>':'').join('');
 }
 side.scrollTop=0;
}
function mark(id){if(playing)stop();marked=id;tab='notes';hidden=false;sidebar();showTools();renderNotes();side.querySelector('.selected')?.scrollIntoView({block:'nearest'})}
function info(){dialog('Ficha del corto','<h2>'+esc(b.title)+'</h2><p>Lucas Casagrande · '+b.format+' · '+b.fps+' fps</p><p>'+esc(b.description)+'</p><p>'+esc(b.audioName)+'</p><hr><p>'+b.shots.length+' planos · '+tc(total,false)+' · Revisión '+b.revision+'</p><small>Tocá la foto para comentar un detalle. El montaje y las notas se actualizan al recibir cambios.</small>')}
async function copyLink(specific){
 let url=baseLink()+(specific?'#'+shot().id:'');
 try{await navigator.clipboard.writeText(url);modal.close();toast(specific?'Enlace al plano '+shot().id+' copiado':'Enlace al storyboard copiado')}
 catch{dialog('Enlace para compartir','<input id="url" readonly style="width:100%" value="'+esc(url)+'">');$('#url').select()}
}
function act(a,v){
 if(!b)return;
 if(playing&&!['mute','focus','play','plus','minus','fit','tlplus','tlminus'].includes(a))stop();
 switch(a){
 case 'length':$('#shotSeconds').focus();break;
  case 'comment':newNote();break;
 case 'studio':if(window.PlanoPost?.pending)toast('Guardá primero los ajustes del montaje.');else studioDialog();break;
 case 'comment-edit':editComment(v);break;
 case 'comment-solve':solveComment(v);break;
 case 'comment-delete':deleteComment(v);break;
 case 'close':modal.close();break;
 case 'play':start();break;
 case 'mute':muted=!muted;vol();paintWave();break;
 case 'start':choose(0);strip.scrollLeft=0;break;
 case 'prev':choose(idx-1);break;
 case 'next':choose(idx+1);break;
 case 'single':grid=false;paint();break;
 case 'grid':grid=!grid;paint();if(grid)$('#grid .on')?.scrollIntoView({block:'center'});break;
 case 'tile':case 'navshot':modal.close();choose(+v);break;
 case 'scale':perTime=!perTime;timeline();break;
 case 'tlplus':zoomTime(tl+10);break;
 case 'tlminus':zoomTime(tl-10);break;
 case 'focus':document.body.classList.toggle('focus');grid=false;resetDraft();paint();reveal(true);break;
 case 'hide':hidden=!hidden;showTools();renderNotes();break;
 case 'plus':zoomBy(1.25);break;
 case 'minus':zoomBy(.8);break;
 case 'fit':scale=1;pan=[0,0];fit();break;
 case 'mark':mark(v);break;
 case 'tab':tab=v;sidebar();break;
 case 'info':info();break;
 case 'list':case 'reviewlist':reviewList(v||'all');break;
 case 'linkShot':copyLink(true);break;
 case 'linkBoard':copyLink(false);break;
 case 'share':dialog('Compartir storyboard','<p>Quien tenga el enlace podrá ver el montaje y comentar los cuadros. Para reemplazar o regenerar imágenes hace falta la PC del estudio.</p><div class="sharelinks">'+btn('linkBoard','Copy','Copiar enlace al storyboard','btn black')+btn('linkShot','Link2','Copiar enlace al plano '+esc(shot().id),'btn')+'</div>');break;
 case 'help':dialog('Atajos',Object.entries({'C':'Comentar el cuadro','R':'Reemplazar la imagen','Mayús + D':'Descargar el cuadro','Ctrl + V':'Pegar una imagen','Espacio':'Reproducir o pausar','←  →':'Plano anterior o siguiente',',  .':'Retroceder o avanzar un fotograma','Inicio':'Ir al comienzo','V':'Mostrar u ocultar marcas','F':'Ampliar el visor','G':'Ver todos los planos','0':'Ajustar la imagen','L':'Buscar','M':'Silenciar o activar el audio'}).map(([k,label])=>'<div class="sheetline between">'+label+'<span class="key">'+k+'</span></div>').join(''));break;
 }
}
let dragStart;
board.onpointerdown=e=>{if(e.target.closest('button')||!b||!e.isPrimary||e.button!==0)return;dragStart=[e.clientX,e.clientY,...pan];board.setPointerCapture(e.pointerId)};
board.onpointermove=e=>{if(dragStart&&scale>1&&Math.hypot(e.clientX-dragStart[0],e.clientY-dragStart[1])>6){pan=[dragStart[2]+e.clientX-dragStart[0],dragStart[3]+e.clientY-dragStart[1]];fit()}};
board.onpointerup=e=>{
 if(!dragStart || !e.isPrimary)return;
 const [x,y]=dragStart;dragStart=null;
 const dx=e.clientX-x,dy=e.clientY-y;
 if(scale<=1&&Math.abs(dx)>40&&Math.abs(dy)<65){act(dx<0?'next':'prev');return}
 if(Math.hypot(dx,dy)>7)return;
 if(playing){stop();return}
 if(window.PlanoPost){const [x,y]=window.PlanoPost.point(e);newNote({x,y});return}
  const bounds=board.getBoundingClientRect();
 newNote({x:cl((e.clientX-bounds.left)/bounds.width,0,1),y:cl((e.clientY-bounds.top)/bounds.height,0,1)});
};
board.onpointercancel=()=>dragStart=null;
document.onclick=e=>{let el=e.target.closest('[data-a]');if(el)act(el.dataset.a,el.dataset.v)};
document.onkeydown=e=>{
 if(!b||modal.open||document.body.classList.contains('busy')||e.target.matches('input,textarea,select,[contenteditable]')||e.altKey||e.ctrlKey||e.metaKey)return;
 if(e.key==='Enter' && e.target.matches('article')){e.target.click();return}
 let k=e.key.toLowerCase();
 if(k==='escape'){act(grid?'single':document.body.classList.contains('focus')?'focus':'fit');return}
 if(k===','||k==='.'){stop();stepTo(frame+(k===','?-1:1),true);return}
 const a={' ':'play',arrowleft:'prev',arrowright:'next',home:'start',g:'grid',l:'list',c:'comment',f:'focus',v:'hide',m:'mute','0':'fit','?':'help','+':'plus','-':'minus','=':'plus'}[k];
 if(a){e.preventDefault();act(a)}
};
new ResizeObserver(()=>{if(b){fit();paintWave();reveal(true)}}).observe(stage);
function openHash(){
 let where=location.hash.split('/').at(-1).replace(/^#/,'');
 let pos=b.shots.findIndex(s=>s.id===where);if(pos!==-1)choose(pos);
}
window.addEventListener('hashchange',()=>{if(b&&!b.local)openHash()});
let refreshing=false;
async function load(){
 if(document.body.hasAttribute('data-editor')||refreshing||playing||modal.open||document.hidden||window.PlanoPost?.pending)return;
 refreshing=true;
 try{
 const res=await fetch(root+'current.json');if(!res.ok)throw Error('data');
 const data=await res.json();
 if(playing||modal.open||window.PlanoPost?.pending||b&&data.revision<=b.revision)return;
 let old=b&&shot().id,oldAudio=b?.audio;
 data.thumbs=new Map();
 for(let s of data.shots){
   if(!/^[a-zA-Z0-9_-]+$/.test(s.id)||!['review','changes','done'].includes(s.status))throw Error('data');
   if(s.file)data.thumbs.set(s.file,'data:image/webp;base64,'+s.thumb);
   s.notes.forEach((n,i)=>{n.id=String(i+1);n.number=Number(n.number)||i+1;n.points=n.points||[]})
 }
 for(const s of data.shots)s.directorNotes=[...s.notes];
 b=data;idx=Math.max(0,b.shots.findIndex(s=>s.id===old));timing();frame=offsets[idx];resetDraft();
 document.title=b.title+' · Storyboards';$('#name').textContent=b.title;
 $('#meta').textContent=[b.shots.length+' planos',tc(total,false),b.format,b.fps+' fps'].join('  ·  ');
 $('#total').textContent=tc(total);$('#sound').innerHTML=b.audio?ic('Music2',16)+'<span class="ell">'+esc(b.audioName)+'</span>':'';
 document.body.classList.toggle('noaudio',!b.audio);$('#vol').disabled=!b.audio;vol();
 if(oldAudio!==b.audio){audio.pause();if(b.audio)audio.src=src(b.audio);else audio.removeAttribute('src');audio.load()}
 wave=(b.peaks||[]).map(v=>v/255);
 document.body.classList.remove('loading');$('#splash').hidden=true;
 paint();sidebar();timeline(true);highlight();if(!old)openHash();else toast('Storyboard actualizado');
 if(typeof refreshComments==='function')refreshComments();
 }catch(err){if(!b)$('#splash span').textContent='No se pudo abrir el storyboard. Reintentando…';console.error(err)}
 finally{refreshing=false}
}
document.addEventListener('visibilitychange',load);
window.addEventListener('focus',load);
setInterval(load,25000);

