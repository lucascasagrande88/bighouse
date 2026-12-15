'use strict';
function exportMovie(){
 stop();if(working)return;
 if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)return toast('Para exportar el video, usá Chrome o Edge en la computadora.',true);
 const mime=['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
 if(!mime)return toast('Este navegador no permite grabar el montaje.',true);
 runBusy('Preparando video…',()=>recordMovie(mime))
}
async function recordMovie(mime){
 const original=frame;
 let cancelled=false,context,stream,rec,source,failure;
 const cancel=progressBox.querySelector('button');
 cancel.hidden=false;cancel.onclick=()=>{cancelled=true};
 const lost=()=>{if(document.hidden){cancelled=true;failure=Error('La grabación se interrumpió. Dejá abierta la pestaña durante la exportación.')}};
 document.addEventListener('visibilitychange',lost);
 try{
 const canvas=document.createElement('canvas'),[x,y]=b.format.split(':').map(Number);
 const w=canvas.width=2*Math.round(640*x/Math.max(x,y)),h=canvas.height=2*Math.round(640*y/Math.max(x,y));
 const c=canvas.getContext('2d',{alpha:false}),parts=[];
 stream=canvas.captureStream(b.fps);
 if(b.audio){
 context=new AudioContext();await context.resume();
 const dst=context.createMediaStreamDestination();
 source=context.createBufferSource();source.buffer=await context.decodeAudioData(await b.media.get(b.audio).data.arrayBuffer());source.connect(dst);
 stream.addTrack(dst.stream.getAudioTracks()[0])
 }
 const images=new Map();
 for(const s of b.shots){
  if(cancelled)break;
  if(s.file&&!images.has(s.file)){const image=new Image();image.src=mediaURL(s.file);await image.decode();images.set(s.file,image)}
 }
 if(cancelled){if(failure)throw failure;return}
 grid=false;choose(0);if(shot().file)await art.decode().catch(()=>{});
 const draw=f=>{
  stepTo(f);const s=shot(),g=window.PlanoPost.geometry,filtered=$('#postImage');
  c.fillStyle='#131313';c.fillRect(0,0,w,h);
  const image=images.get(s.file);
  if(image){
   const k=Math.min(w/image.naturalWidth,h/image.naturalHeight),iw=k*image.naturalWidth,ih=k*image.naturalHeight;
   c.save();c.translate(w*(.5+g.x),h*(.5+g.y));c.rotate(g.a);c.scale(g.k,g.k);
   c.drawImage(!filtered.hidden&&art.complete&&art.currentSrc===image.src?filtered:image,-iw/2,-ih/2,iw,ih);c.restore();
   const shade=Number($('#postShade').style.opacity);
   if(shade){c.save();c.scale(w,h);const grad=c.createRadialGradient(.5,.5,.15,.5,.5,.71);grad.addColorStop(0,'transparent');grad.addColorStop(1,'rgba(0,0,0,'+shade+')');c.fillStyle=grad;c.fillRect(0,0,1,1);c.restore()}
  }else{c.font='bold '+Math.round(w/24)+'px sans-serif';c.textAlign='center';c.fillStyle='white';c.fillText(s.title,w/2,h/2,w*.9)}
 };
 draw(0);rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4800000});
 const done=new Promise(ok=>{rec.onstop=ok;rec.onerror=e=>{failure=e.error||Error('No se pudo grabar.');cancelled=true;ok()}});
 rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
 rec.start(1000);const startTime=performance.now(),audioStart=context?.currentTime;source?.start();
 while(!cancelled){
  const elapsed=(performance.now()-startTime)/1000;
  const t=context?context.currentTime-audioStart:elapsed;
  if(elapsed>t+.45&&elapsed>1)throw Error('Se desincronizó la grabación. Cerrá otras aplicaciones y volvé a exportar.');
  if(t>=total/b.fps)break;
  draw(Math.floor(t*b.fps));progressBox.querySelector('p').textContent='Exportando '+Math.floor(t*b.fps/total*100)+' % · Mantené esta pestaña abierta';
  await new Promise(ok=>setTimeout(ok,Math.max(5,500/b.fps)))
 }
 if(rec.state!=='inactive')rec.stop();await done;
 if(failure)throw failure;
 if(!cancelled){if(!parts.length)throw Error('No se generó el video.');const out=new Blob(parts,{type:mime});const probe=document.createElement('video'),url=URL.createObjectURL(out);try{await new Promise(ok=>{probe.onloadedmetadata=probe.onerror=ok;probe.src=url;setTimeout(ok,2000)});if(Number.isFinite(probe.duration)&&Math.abs(probe.duration-total/b.fps)>.25)throw Error('El video quedó fuera de tiempo. Cerrá otras aplicaciones y reintentá la exportación.');downloadFile(out,fileTitle()+(mime.startsWith('video/mp4')?'.mp4':'.webm'))}finally{URL.revokeObjectURL(url)}}
 }finally{
 document.removeEventListener('visibilitychange',lost);
 if(rec&&rec.state!=='inactive')rec.stop();
 stream?.getTracks().forEach(t=>t.stop());if(context)await context.close();
 stepTo(original,true);paint();sidebar()
 }
}
