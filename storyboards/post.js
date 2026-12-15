'use strict';
(()=>{
 const local=typeof persist==='function'&&typeof flush==='function';
 const bridge='http://127.0.0.1:8795/';
 const bar=document.createElement('section');
 bar.id='postBar';
 bar.setAttribute('aria-label','Edición del montaje');
 const icon=path=>'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
 const control=(id,title,label)=>'<button id="'+id+'" title="'+title+'" aria-label="'+title+'" type="button">'+label+'</button>';
 const buttons=[
  control('showPost','Abrir o cerrar postproducción',icon('M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M8 4h4v4H8zM14 10h4v4h-4zM6 16h4v4H6z')+'<span>Post<span class="postLong">producción</span></span><i></i>'+icon('m6 9 6 6 6-6')),
  '<b id="postId"></b><div id="postTime">'+control('lessTime','Quitar un fotograma','−')+
  '<label title="Duración en segundos"><input id="shotSeconds" aria-label="Duración en segundos" type="text" inputmode="decimal" maxlength="10" autocomplete="off"> s</label>'+
  control('moreTime','Sumar un fotograma','+')+'</div><span id="durationFrames"></span><span id="postPair"></span>',
  '<div class="postSpace"></div>',
  control('previewShot','Reproducir solo este plano',icon('M3 5v14M21 5v14M8 5l10 7-10 7z')+'<span>Ver plano</span>'),
  local?'':control('backPost','Deshacer ajuste · Ctrl Z',icon('M3 10h11a6 6 0 0 1 0 12H9M9 4l-6 6 6 6'))+control('nextPost','Rehacer ajuste · Ctrl Y',icon('M21 10H10a6 6 0 0 0 0 12h5M15 4l6 6-6 6'))+
   control('savePost','Guardar los cambios en el storyboard compartido',icon('M4 12l5 5L20 6')+'<span>Guardado</span>'),
  control('postExport','Exportar el montaje en MP4',icon('M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5')+'<span>Exportar </span>MP4')
 ];
 bar.innerHTML='<div id="postTop">'+buttons.join('')+'</div><div id="postDesk" hidden><div id="postNav">'+
   ['Color','Cámara','Encuadre'].map((a,i)=>'<button type="button" data-panel="'+i+'">'+a+'</button>').join('')+
   '<div class="postRule"></div><select id="postScope" aria-label="Aplicar color a"><option value="all">Todo el video</option><option value="one">Este plano</option></select><b id="shotScope"></b>'+
   '<div class="postSpace"></div>'+control('resetPost','Restablecer esta sección','Restablecer')+'</div><div id="postTools"></div></div>';
 $('footer').prepend(bar);
 $('#showPost').setAttribute('aria-expanded','false');
 $('#showPost').setAttribute('aria-controls','postDesk');
 const groups=[['light','contrast','saturation','warmth','sharp','vignette'],['zoom','hand'],['scale','x','y']];
 const fields={light:['Brillo',-100,100],contrast:['Contraste',-100,100],saturation:['Saturación',-100,100],
  warmth:['Temperatura',-100,100],sharp:['Nitidez',0,100],vignette:['Viñeta',0,100],
  zoom:['Recorrido',0,60],hand:['Cámara en mano',0,100],scale:['Ampliación',0,100],x:['Centro horizontal',-100,100],y:['Centro vertical',-100,100]};
 let page=0,scope='all',editorBoard=null,current=null,base=null,edited=false,saving=false,exporting=false,gesture=null,previewEnd=null;
 const undo=[],redo=[];
 const snapshot=()=>({fps:b.fps,grade:{...b.grade},shots:b.shots.map(s=>({id:s.id,frames:s.frames,post:{...s.post}}))});
 const same=(u,v)=>JSON.stringify(u)===JSON.stringify(v);
 const bump=(obj,k,v)=>{if(v)obj[k]=v;else delete obj[k]};
 const target=()=>page===0&&scope==='all'?[b,'grade']:[shot(),'post'];
 function data(){const [o,k]=target();return o[k]||{}}
 function write(key,value){
   const [o,k]=target();
   const settings={...o[k]};bump(settings,key,value);
   bump(o,k,Object.keys(settings).length?settings:null);
 }
 function setStatus(){
  if(local||!b)return;
  edited=!same(base,snapshot());
  $('#backPost').disabled=saving||!undo.length;$('#nextPost').disabled=saving||!redo.length;
  $('#savePost').disabled=saving||!edited;
  $('#savePost span').textContent=saving?'Guardando…':edited?'Guardar':'Guardado';
  $('#savePost').classList.toggle('pending',edited);
  $('#savePost').title=edited?'Guardar para todos en la PC del estudio':'Sin cambios pendientes';
 }
 function begin(kind){
  if(gesture||saving)return false;
  stop();previewEnd=null;
  gesture={kind,start:snapshot(),i:idx,f:frame};
  if(local)remember();
  return true
 }
 function end(){
  if(!gesture)return;
  const prev=gesture;gesture=null;
  if(!same(prev.start,snapshot())){
    if(local)persist();
    else{undo.push(prev);if(undo.length>60)undo.shift();redo.length=0;setStatus()}
  }else if(local)historyBack.pop();
  update();
 }
 function restorePost(forward){
  if(saving||gesture)return;
  const from=forward?redo:undo,to=forward?undo:redo;
  if(!from.length)return;
  stop();to.push({start:snapshot(),i:idx,f:frame});
  const {start,i,f}=from.pop();
  b.grade=start.grade;
  b.shots.forEach((s,j)=>{s.frames=start.shots[j].frames;s.post=start.shots[j].post});
  idx=i;frame=f;timing();paint();sidebar();timeline();highlight();update();setStatus();
 }
 function newBoard(){
  editorBoard=b;current=null;
  if(!local){base=snapshot();undo.length=redo.length=0;setStatus()}
 }
 function pair(j=idx){
  if(b.shots.length===1)return -1;
  return j+1<b.shots.length?j+1:j-1
 }
 function bounds(j=idx){
  const k=pair(j),max=3600*b.fps;
  if(k<0)return [1,max];
  const n=b.shots[j].frames+b.shots[k].frames;
  return [Math.max(1,n-max),Math.min(n-1,max)]
 }
 function showTime(){
  const s=shot(),r=b.shots[pair()],range=local?[1,3600*b.fps]:bounds();
  $('#postId').textContent=s.id;
  if(document.activeElement!==$('#shotSeconds'))$('#shotSeconds').value=String(+(s.frames/b.fps).toFixed(3)).replace('.',',');
  $('#durationFrames').textContent=s.frames+' f';
  $('#postPair').textContent=local?'':r?'↔  '+r.id+'  ·  '+sec(r.frames):'';
  $('#postPair').title=local?'':r?'Si cambiás '+s.id+', '+r.id+' compensa la diferencia.':'';
  $('#lessTime').disabled=saving||s.frames<=range[0];$('#moreTime').disabled=saving||s.frames>=range[1];
 }
 function afterTime(f){
  timing();frame=cl(f,offsets[idx],offsets[idx]+shot().frames-1);
  paint();sidebar();timeline(false);highlight();reveal();showTime();
  if(local){
    $('#total').textContent=tc(total);
    $('#meta').textContent=[b.shots.length+(b.shots.length===1?' plano':' planos'),tc(total,false),b.format,b.fps+' fps'].join('   ·   ');
  }
 }
 function duration(value,roll=false){
  if(!b||saving)return;
  const s=shot(),next=b.shots[pair()],n=cl(Math.round(value)||1,...(local&&!roll?[1,3600*b.fps]:bounds()));
  if(!Number.isFinite(value)||value<=0){showTime();toast('Ingresá una duración mayor a cero.');return}
  if(n!==Math.round(value))toast('Cada plano necesita al menos un fotograma. Límite de este corte · '+sec(n));
  if(n===s.frames||!begin('time')){showTime();return}
  if(next&&(!local||roll))next.frames+=s.frames-n;
  s.frames=n;afterTime(frame);end()
 }
 $('#shotSeconds').onfocus=e=>{stop();e.target.select()};
 $('#shotSeconds').onblur=e=>{if(b)duration(Number(e.target.value.trim().replace(',','.'))*b.fps)};
 $('#shotSeconds').onkeydown=e=>{
  if(e.key==='Enter')e.target.blur();
  if(e.key==='Escape'){e.target.value=shot().frames/b.fps;e.target.blur()}
 };
 $('#lessTime').onclick=()=>duration(shot().frames-1);
 $('#moreTime').onclick=()=>duration(shot().frames+1);
 bar.addEventListener('keydown',e=>{if(e.target.matches('input,button,select')&&!e.ctrlKey&&!e.metaKey)e.stopPropagation()});
 $('#previewShot').onclick=()=>{
   if(playing&&previewEnd!==null){stop();return}
   choose(idx);previewEnd=offsets[idx]+shot().frames;start();
 };
 // Keep the pair's endpoints fixed, including when the pointer leaves its tile.
 film.onpointerdown=e=>{
   const handle=e.target.closest('.dragtime');
   if(!handle||!e.isPrimary||e.button!==0||saving||gesture)return;
   e.preventDefault();e.stopPropagation();stop();
   const j=+handle.closest('.clip').dataset.clip,s=b.shots[j],t=b.shots[j+1];
   if(!t)return;
   const start=s.frames,frames=start+t.frames,xx=e.clientX,scroll=strip.scrollLeft;
   const width=edges[j+2]-edges[j],left=edges[j+1]-edges[j],limits=bounds(j);
   const px=perTime?18+tl*1.4:width*b.fps/frames;
   const capture=e.pointerId;
   film.setPointerCapture(capture);
   if(local)drag='trim';
   let moved=false;
   const tip=document.createElement('div');tip.id='cutTip';document.body.append(tip);tip.hidden=true;
   function move(m){
     if(m.pointerId!==capture)return;
     const dx=m.clientX-xx+strip.scrollLeft-scroll;
     const n=cl(Math.round(start+dx*b.fps/px),...limits);
     if(n===s.frames)return;
     if(!moved){
       if(!begin('cut'))return;
       moved=true;idx=j;resetDraft();paint();highlight();document.body.classList.add('rolling');
     }
     s.frames=n;t.frames=frames-n;timing();frame=offsets[j+1]-1;
     const w=cl(left+(n-start)*px/b.fps,5,width-5);
     edges[j+1]=edges[j]+w;
     film.children[j].style.width=w+'px';film.children[j+1].style.width=width-w+'px';
     paintHead();showTime();
     tip.textContent=s.id+'  '+sec(n)+'   ↔   '+t.id+'  '+sec(frames-n);
     tip.hidden=false;const r=film.children[j].getBoundingClientRect();
     tip.style.left=cl(r.right,125,innerWidth-125)+'px';tip.style.top=(r.top-36)+'px';
   }
   function finish(u){
    if(u.pointerId!==capture)return;
    film.removeEventListener('pointermove',move);film.removeEventListener('lostpointercapture',finish);
    film.removeEventListener('pointerup',finish);film.removeEventListener('pointercancel',finish);
    if(film.hasPointerCapture(capture))film.releasePointerCapture(capture);
    tip.remove();document.body.classList.remove('rolling');
    if(local)drag=null;
    if(moved){
      if(u.type==='pointercancel'){s.frames=start;t.frames=frames-start}
      perTime=true;afterTime(offsets[j]+s.frames-1);end()
    }
   }
   film.addEventListener('pointermove',move);film.addEventListener('pointerup',finish);
   film.addEventListener('pointercancel',finish);film.addEventListener('lostpointercapture',finish);
 };
 // A draggable edge also accepts left/right arrows for frame-accurate rolls.
 film.addEventListener('keydown',e=>{
   if(!e.target.closest('.dragtime')||!['ArrowRight','ArrowLeft'].includes(e.key))return;
   e.stopImmediatePropagation();e.preventDefault();
   const j=+e.target.closest('.clip').dataset.clip;choose(j,false);
   duration(shot().frames+(e.key==='ArrowLeft'?-1:1),true);
   film.children[j].querySelector('.dragtime')?.focus({preventScroll:true})
 },true);
  // Separate the whole-film grade from shot overrides and camera direction.
 function showToolsPost(){
  $$('#postNav button[data-panel]').forEach((n,i)=>n.setAttribute('aria-pressed',String(i===page)));
  $('#postScope').hidden=page!==0;$('#shotScope').hidden=page===0;
  $('#postTools').dataset.page=page;
  const camera='<div class="motionMode" role="group" aria-label="Movimiento de cámara">'+
    ['Fijo','Zoom in','Zoom out'].map((label,i)=>'<button type="button" data-zoom="'+[0,1,-1][i]+'">'+label+'</button>').join('')+'</div>';
  $('#postTools').innerHTML=(page===1?camera:'')+groups[page].map(k=>{
   const [name,min,max]=fields[k];
   return '<label class="postRange"><span>'+name+'</span><output></output><input type="range" aria-label="'+name+'" data-key="'+k+'" min="'+min+'" max="'+max+'" step="1"></label>'
  }).join('')+(page===2?'<small>Ampliá o aplicá zoom para mover el centro.</small>':'');
  update()
 }
 function reflect(){
  const v=data(),z=v.zoom||0;
  $('#shotScope').textContent='Plano '+shot().id;
  $('#postScope option[value=one]').textContent='Plano '+shot().id;
  $$('#postTools [data-zoom]').forEach(n=>n.setAttribute('aria-pressed',String(+n.dataset.zoom===Math.sign(z))));
  $$('#postTools input').forEach(n=>{
    const k=n.dataset.key,val=k==='zoom'?Math.abs(z):v[k]||0;
    if(n!==document.activeElement||+n.value!==val)n.value=val;
    n.disabled=(k==='zoom'&&!z)||(page===2&&['x','y'].includes(k)&&!v.scale&&!z);
    n.min=k==='zoom'&&z?'1':fields[k][1];
    n.parentNode.querySelector('output').textContent=(val>0&&fields[k][1]<0?'+':'')+val+(['zoom','scale'].includes(k)?'%':'');
    n.style.setProperty('--pc',((val-fields[k][1])/(fields[k][2]-fields[k][1])*100)+'%');
  });
  $('#resetPost').disabled=!groups[page].some(k=>v[k]);
 }
 function update(){
   if(!b||!shot())return;
   if(editorBoard!==b)newBoard();
   current=shot();
   showTime();renderView();
   $('#showPost').classList.toggle('hasFx',!!Object.values({...b.grade}).some(Boolean)||!!Object.values({...current.post}).some(Boolean));
   if(!$('#postDesk').hidden)reflect()
 }
 $('#showPost').onclick=()=>{
   const show=$('#postDesk').hidden;
   $('#postDesk').hidden=!show;$('#showPost').setAttribute('aria-expanded',String(show));
   document.body.classList.toggle('postOpen',show);
   if(show)showToolsPost()
 };
 $('#postNav').onclick=e=>{
  const tab=e.target.closest('[data-panel]');
  if(!tab)return;
  page=+tab.dataset.panel;showToolsPost()
 };
 $('#postScope').onchange=e=>{scope=e.target.value;reflect()};
 $('#resetPost').onclick=()=>{
   if(!begin('reset'))return;
   for(const k of groups[page])write(k,0);
   end()
 };
 $('#postTools').onclick=e=>{
  const z=e.target.closest('[data-zoom]');if(!z||z.getAttribute('aria-pressed')==='true'||!begin('motion'))return;
  write('zoom',+z.dataset.zoom*(Math.abs(data().zoom)||15));end();
  if(data().zoom&&shot().frames>1){
    stepTo(offsets[idx]+(data().zoom>0?shot().frames-1:0),true)
  }
 };
 $('#postTools').addEventListener('pointerdown',e=>{if(e.target.matches('input'))stop()});
 $('#postTools').oninput=e=>{
  if(!e.target.matches('input')||saving)return;
  if(!gesture&&!begin('slider'))return;
  if(gesture?.kind!=='slider')return;
  const k=e.target.dataset.key;
  write(k,+e.target.value*(k==='zoom'&&data().zoom<0?-1:1));
  if(k==='zoom'&&shot().frames>1)stepTo(offsets[idx]+(data().zoom>0?shot().frames-1:0),true);
  reflect();scheduleView();
 };
 $('#postTools').onchange=()=>{if(gesture?.kind==='slider')end()};
 $('#postTools').addEventListener('focusout',()=>{if(gesture?.kind==='slider')end()});
 // Color is calculated once per source/grade. Only the transform runs on each frame.
 const view=document.createElement('div');view.id='postView';art.before(view);view.append(art);
 const graded=document.createElement('canvas');graded.id='postImage';graded.hidden=true;view.append(graded);
 const shade=document.createElement('div');shade.id='postShade';view.append(shade);
 const ctx=graded.getContext('2d',{willReadFrequently:true});
 let last='',source='',raw=null,paintId=0,geometry=null;
 function scheduleView(){if(!paintId)paintId=requestAnimationFrame(()=>{paintId=0;renderView()})}
 function gradeImage(fx){
   const needed=groups[0].some(k=>k!=='vignette'&&fx[k]);
   if(!needed||!art.naturalWidth||!art.complete||!art.hasAttribute('src')){
    graded.hidden=true;art.style.visibility='';return
   }
   const file=art.currentSrc||art.src;
   const key=[file,fx.light,fx.sharp,fx.contrast,fx.saturation,fx.warmth].join('|');
   if(last!==key){
    if(source!==file){
     const k=Math.min(1,2048/Math.max(art.naturalWidth,art.naturalHeight));
     graded.width=Math.round(art.naturalWidth*k);graded.height=Math.round(art.naturalHeight*k);
     ctx.clearRect(0,0,graded.width,graded.height);
     ctx.drawImage(art,0,0,graded.width,graded.height);
     raw=ctx.getImageData(0,0,graded.width,graded.height).data;source=file;
    }
    const out=ctx.createImageData(graded.width,graded.height),d=out.data,w=graded.width*4;
    const c=1+fx.contrast*.009,sat=1+fx.saturation*.01,k=fx.sharp*.004,temp=fx.warmth*.6,l=127.5+fx.light*1.25;
    for(let i=0;i<raw.length;i+=4){
     let r=raw[i],g=raw[i+1],bl=raw[i+2];
     if(k){
      const a=i%w>0?i-4:i,b=(i+4)%w?i+4:i,u=i>=w?i-w:i,v=i+w<raw.length?i+w:i;
      r+=k*(4*r-raw[a]-raw[b]-raw[u]-raw[v]);
      g+=k*(4*g-raw[a+1]-raw[b+1]-raw[u+1]-raw[v+1]);
      bl+=k*(4*bl-raw[a+2]-raw[b+2]-raw[u+2]-raw[v+2]);
     }
     const gray=r*.2126+g*.7152+bl*.0722;
     d[i]=(gray+(r-gray)*sat-127.5)*c+l+temp;
     d[i+1]=(gray+(g-gray)*sat-127.5)*c+l;
     d[i+2]=(gray+(bl-gray)*sat-127.5)*c+l-temp;d[i+3]=raw[i+3];
    }
    ctx.putImageData(out,0,0);last=key;
   }
   graded.hidden=false;art.style.visibility='hidden'
 }
 function moveImage(){
   const s=shot(),fx=s.post||{},t=(frame-offsets[idx])/b.fps;
   const u=cl((frame-offsets[idx])/Math.max(1,s.frames-1),0,1),z=fx.zoom||0,d=(fx.hand||0)*.01;
   const zoom=1+(fx.scale||0)*.01+Math.abs(z)*.01*(z>=0?u:1-u);
   const a=d*(.009*Math.sin(6.7*t)+.0035*Math.sin(15.9*t));
   const x=d*(.011*Math.sin(4.1*t)+.0035*Math.sin(13.5*t)+.0015*Math.sin(26*t))-(zoom-1)*(fx.x||0)/200;
   const y=d*(.008*Math.sin(5.7*t)+.003*Math.sin(17*t)+.001*Math.sin(31*t))-(zoom-1)*(fx.y||0)/200;
   const k=zoom+.065*d,trans='translate('+x*100+'%,'+y*100+'%) rotate('+a+'rad) scale('+k+')';
   const ratio=b.format.split(':').map(Number).reduce((a,c)=>a/c);
   const rel=art.naturalWidth?(art.naturalWidth/art.naturalHeight)/ratio:1;
   const sx=Math.min(1,rel),sy=Math.min(1,1/rel);
   geometry={x,y,a,k,sx,sy,ratio};
   art.style.transform=graded.style.transform=trans;
   const notes=trans+' scale('+sx+','+sy+')';
   $('#pins').style.transform=$('#drawing').style.transform=notes;
 }
 function point(e){
   const r=board.getBoundingClientRect(),g=geometry;
   const xx=(e.clientX-r.left)/r.width-.5-g.x,yy=(e.clientY-r.top)/r.height-.5-g.y;
   return [cl(.5+(xx*Math.cos(g.a)+yy*Math.sin(g.a)/g.ratio)/(g.k*g.sx),0,1),
           cl(.5+(yy*Math.cos(g.a)-xx*Math.sin(g.a)*g.ratio)/(g.k*g.sy),0,1)]
 }
 function renderView(){
   if(!b||!shot())return;
   const fx={...shot().post};
   for(const k of groups[0])fx[k]=cl((fx[k]||0)+(b.grade?.[k]||0),fields[k][1],fields[k][2]);
   shade.style.opacity=fx.vignette*.009;
   gradeImage(fx);moveImage()
 }
 art.addEventListener('load',renderView);
 art.addEventListener('error',()=>{graded.hidden=true;art.style.visibility=''});
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const connectError='Abrí Storyboards en la PC del estudio y permití el acceso a la red local.';
 async function request(path,token,payload,video=false){
   const headers=token?{'X-Plano-Session':token}:{};
   if(payload)headers['Content-Type']='application/json';
   let r;
   try{r=await fetch(bridge+path,{cache:'no-store',redirect:'error',headers,method:payload?'POST':'GET',
     body:payload&&JSON.stringify(payload),signal:AbortSignal.timeout(video?180000:22000)})}
   catch{throw Error(connectError)}
   if(video&&r.ok&&r.headers.get('content-type')==='video/mp4')return r.blob();
   let result;try{result=await r.json()}catch{throw Error(connectError)}
   if(!r.ok)throw Error(result.error||connectError);
   return result
 }
 async function savePost(){
   if(saving||gesture||!edited)return;
   stop();saving=true;bar.classList.add('saving');setStatus();
   try{
    const cut=snapshot();
    const {session}=await request('frames/session');
    const out=await request('post/save',session,{revision:b.revision,base,cut});
    base=cut;
    if(!out.merged)b.revision=out.revision;
    toast(out.merged?'Ajustes guardados. Se conservaron los cambios de otros editores.':'Guardado en la PC. Actualizando el enlace…');
    const rev=out.revision;
    (async()=>{
      for(let i=0;i<24;i++){
       await delay(1800);
       if(!b||b.revision>rev)return;
       try{
        const r=await fetch(root+'current.json',{cache:'no-store'});
        if(r.ok&&(await r.json()).revision>=rev){
          if(!edited)await load();
          if(!edited)toast('Montaje actualizado en el enlace');
          return
        }
       }catch{}
      }
      toast('Guardado en la PC. La publicación sigue pendiente.',true);
    })();
   }catch(err){toast(err.message,true)}
   finally{saving=false;bar.classList.remove('saving');setStatus();update()}
 }
 async function movie(){
   if(!b||exporting||saving||gesture)return;
   stop();exporting=true;
   const button=$('#postExport'),label=button.innerHTML,previous=button.title;
   button.disabled=true;button.textContent='Preparando…';
   try{
     const name=b.title.replace(/[^\p{L}\d_-]+/gu,'_').slice(0,80)+'_r'+b.revision+'.mp4';
     let session,job;
     if(local){
       await flush();
       job=(await req('export',{mode:'movie',project:b.id,revision:b.revision,mute:muted})).job
     }else{
       const payload={revision:b.revision,base,cut:snapshot(),mute:muted};
       session=(await request('frames/session')).session;
       job=(await request('post/export',session,payload)).job;
     }
     for(;;){
       await delay(800);
       const j=local?await req('job/'+job):await request('post/job/'+job,session);
       if(j.phase==='error')throw Error(j.error||'No pudimos exportar el montaje.');
       button.title=j.label;
       if(j.phase==='done'){
        const a=document.createElement('a');
        button.textContent='Descargando…';
        a.href=local?'/out/'+enc(j.result.file):URL.createObjectURL(await request('post/file/'+job,session,null,true));
        a.download=name;document.body.append(a);a.click();a.remove();
        if(!local)setTimeout(()=>URL.revokeObjectURL(a.href),120000);
        toast('MP4 listo · '+name);break
       }
       button.textContent='MP4 · '+(j.progress!=null?j.progress+'%':j.label.split(' · ').pop().slice(0,14))
     }
   }catch(err){toast(err.message,true)}
   finally{exporting=false;button.disabled=false;button.title=previous;button.innerHTML=label}
 }
 $('#postExport').onclick=local?exportMovie:movie;
 if(local){$('#postExport').innerHTML=icon('M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5')+'Video';$('#postExport').title='Exportar video con audio'}
 if(!local){
   $('#savePost').onclick=savePost;
   $('#backPost').onclick=()=>restorePost(false);
   $('#nextPost').onclick=()=>restorePost(true);
   window.addEventListener('beforeunload',e=>{if(edited||saving){e.preventDefault();e.returnValue=''}});
   document.addEventListener('keydown',e=>{
    if(!b||modal.open||e.target.matches('input:not([type=range]),textarea,select,[contenteditable]')||(!e.ctrlKey&&!e.metaKey))return;
    const k=e.key.toLowerCase();
    if(['z','y','s'].includes(k)){
     e.preventDefault();if(k==='s')savePost();else restorePost(k==='y'||e.shiftKey)
    }
   })
 }
 window.PlanoPost={
  duration,point,update,get geometry(){return geometry},
  get previewing(){return previewEnd!==null},
  get pending(){return !!(edited||gesture||saving||document.activeElement===$('#shotSeconds'))},
  tick(){
    if(!b||!shot())return;
    if(current!==shot()||editorBoard!==b)update();
    else if(shot().post?.hand||shot().post?.zoom)moveImage()
  },
  limit(f){
    if(previewEnd===null||f<previewEnd)return false;
    const last=previewEnd-1;
    stepTo(last,true);stop();return true
  },
  stopped(){previewEnd=null;$('#previewShot').classList.remove('isPlaying')},
  started(){if(previewEnd!==null)$('#previewShot').classList.add('isPlaying')},
 };
 if(b)update()
})();
