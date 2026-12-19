'use strict';
function setupCamera(){
  const video=$('#viewfinder'), photo=$('#still'), ctx=photo.getContext('2d');
  let stream=null;

  const camera=$('#camera');
  let facing='environment', zoomLevel=1, shutterAnimationTimer;
  const shutterSound=new Audio('assets/iphone-camera-shutter.mp3');
  shutterSound.volume=.18;
  const tools=$('#options');
  function status(text,kind=''){
    $('#status').textContent=text;
    $('#status').dataset.kind=kind;
  }
  function animateShutter() {
    const button=document.querySelector('#capture');
    clearTimeout(shutterAnimationTimer);
    document.body.classList.remove('shutter-active');
    button.classList.remove('firing');
    void button.offsetWidth;
    document.body.classList.add('shutter-active');
    button.classList.add('firing');
    shutterAnimationTimer=setTimeout(()=>{ document.body.classList.remove('shutter-active'); button.classList.remove('firing'); shutterAnimationTimer=null; },440);
  }
  const flash=document.querySelector('#flash');
  const zoomButtons=Array.from(document.querySelectorAll('#zoom button'));
  let cameraStarting=false;
  function renderTorch(track) {
    const on=!!track?.getSettings?.().torch;
    flash.classList.toggle('flash-on',on);
    flash.setAttribute('aria-pressed',String(on));
    flash.disabled=!track?.getCapabilities?.().torch;
  }
  function renderZoom(level,digital) {
    zoomLevel=digital;
    document.querySelector('#zoomFrame').style.transform='scale('+digital+')';
    for(const button of zoomButtons) {
      const active=Number(button.dataset.zoom)===level;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    }
  }
  function enableZoom(track) {
    const min=track?.getCapabilities?.().zoom?.min;
    for(const button of zoomButtons) {
      const level=Number(button.dataset.zoom);
      button.disabled=!track||(level<1&&!(min<=level));
    }
  }
  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) { status('Camera requires HTTPS or a supported browser', 'error'); return; }
    if(cameraStarting || camera.hidden) return;
    try {
      cameraStarting=true;
      if (stream) stream.getTracks().forEach(t=>t.stop());
      stream=null;
      renderTorch(null);
      enableZoom(null);
      renderZoom(1,1);
      const nextStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:facing},audio:false});
      if(camera.hidden || document.body.classList.contains('photo-preview')){
        nextStream.getTracks().forEach(track=>track.stop());
        return;
      }
      stream=nextStream;
      const track=stream.getVideoTracks()[0];
      renderTorch(track);
      enableZoom(track);
      video.srcObject=stream; await video.play(); document.body.classList.toggle('front-camera-active',track.getSettings().facingMode==='user' || (!track.getSettings().facingMode && facing==='user')); status('');
    } catch(e) { status(e.name==='NotAllowedError'?'Camera access was declined':'Unable to start camera', 'error'); }
    finally { cameraStarting=false; }
  }
  flash.onclick=async()=>{
    const track=stream?.getVideoTracks()[0];
    if(!track?.getCapabilities?.().torch) return;
    const next=!track.getSettings().torch;
    flash.disabled=true;
    try {
      await track.applyConstraints({advanced:[{torch:next}]});
      if(track===stream?.getVideoTracks()[0]) {
        status(track.getSettings().torch===next?'':'Torch change unavailable','error');
      }
    } catch { if(track===stream?.getVideoTracks()[0]) status('Torch unavailable','error'); }
    finally { if(track===stream?.getVideoTracks()[0]) renderTorch(track); }
  };
  enableZoom(null);
  zoomButtons.forEach(button=>button.onclick=async()=>{
    const track=stream?.getVideoTracks()[0];
    if(!track) return;
    const level=Number(button.dataset.zoom);
    // Use hardware for wide angle only. Larger ratios use one matching preview/canvas crop.
    const hardware=Math.min(1,level);
    enableZoom(null);
    try {
      if((track.getSettings().zoom??1)!==hardware) {
        await track.applyConstraints({advanced:[{zoom:hardware}]});
        if(track.getSettings().zoom!==hardware) throw new Error('Unsupported zoom');
      }
      if(track!==stream?.getVideoTracks()[0]) return;
      renderZoom(level,Math.max(1,level));
      status('');
    } catch { if(track===stream?.getVideoTracks()[0]) status('Zoom unavailable','error'); }
    finally { if(track===stream?.getVideoTracks()[0]) enableZoom(track); }
  });
  let capturedAt,original;
  const panel=$('#photoPanel'),brightness=$('#adjust input');
  function panelFor(id,message){
    if(message) $('#details').textContent=message;
    for(const item of panel.children) item.hidden=item.id!==id && item.id!=='closePanel';
    panel.hidden=false;
  }
  function stamp(){
    const time=$('#photoDate time');
    time.dateTime=capturedAt.toISOString();
    time.textContent=capturedAt.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
    $('#photoDate small').textContent=capturedAt.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
  }
  function adjust(){
    const filter=brightness.value==='100'?'':`brightness(${brightness.value}%)`;
    photo.style.filter=filter;
  }
  function resetViewer(){
    panel.hidden=true;
    $('#photoHeart').setAttribute('aria-pressed','false');
    brightness.value=100;
    adjust();
  }
  $('#photoBack').onclick=dismiss;
  $('#photoHeart').onclick=e=>{
    const btn=e.currentTarget;
    btn.setAttribute('aria-pressed',String(btn.getAttribute('aria-pressed')!=='true'));
  };
  $('#photoDate').onclick=$('#photoInfo').onclick=()=>{
    panelFor('details',capturedAt.toLocaleString()+' · '+photo.width+' × '+photo.height);
  };
  $('#photoEdit').onclick=()=>panelFor('adjust');
  brightness.oninput=adjust;
  $('#photoMore').onclick=()=>panelFor('savePhoto');
  $('#closePanel').onclick=()=>{panel.hidden=true;};
  $('#photoTrash').onclick=()=>panelFor('removePhoto');
  $('#removePhoto').onclick=()=>{
    capturedAt=null;

    resetViewer();
    original=null;

    $('#photoMini').removeAttribute('src');
    $('#thumbnail').innerHTML='<span>▧</span>';
    ctx.clearRect(0,0,photo.width,photo.height);
    dismiss();
  };
  $('#savePhoto').onclick=()=>{
    const a=document.createElement('a');
    a.download='Photo.png';
    a.href=URL.createObjectURL(original);
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    panel.hidden=true;
  };
  $('#photoShare').onclick=async()=>{
    if(!original) return;
    const files=[new File([original],'Photo.png',{type:'image/png'})];
    if(!navigator.canShare?.({files})) return panelFor('savePhoto');
    try { await navigator.share({files}); }
    catch(err){ if(err.name!=='AbortError') panelFor('savePhoto'); }
  };
  $('#photoCopy').onclick=async()=>{
    if(!original) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png':original})]);
      panelFor('details','Photo copied');
    } catch { panelFor('savePhoto'); }
  };

  function showPreview(){
    if(!capturedAt) return;
    tools.hidden=panel.hidden=true;
    stamp();
    document.body.classList.add('photo-preview');
    if(stream){
      stream.getTracks().forEach(track=>track.stop());
      stream=null;
      video.srcObject=null;
    }
  }
  function dismiss(restart=true){
    if(!document.body.classList.contains('photo-preview')) return;
    document.body.classList.remove('photo-preview','photo-clean');
    if(restart) startCamera();
  }
  function capture(source){
    tools.hidden=true;
    const live=source===video;
    const w=live?video.videoWidth:source.naturalWidth;
    const h=live?video.videoHeight:source.naturalHeight;
    const scale=Math.max(photo.width/w,photo.height/h)*(live?zoomLevel:1);
    ctx.save();
    ctx.translate(photo.width/2,photo.height/2);
    if(live && document.body.classList.contains('front-camera-active')) ctx.scale(-1,1);
    ctx.drawImage(source,-w*scale/2,-h*scale/2,w*scale,h*scale);
    ctx.restore();
    const thumb=new Image();
    thumb.alt='Latest photo';
    const small=document.createElement('canvas');
    small.width=120;small.height=160;
    small.getContext('2d').drawImage(photo,0,0,120,160);
    thumb.src=small.toDataURL('image/jpeg',.9);
    const timestamp=new Date();
    const imageBlob=new Promise(resolve=>photo.toBlob(resolve,'image/png'));
    resetViewer();
    capturedAt=timestamp;
    original=null;
    imageBlob.then(blob=>{if(capturedAt===timestamp) original=blob;});
    $('#photoMini').src=thumb.src;
    $('#thumbnail').replaceChildren(thumb);
    status('');
    if(!live) showPreview();
  }
  $('#capture').onclick=()=>{
    if(!stream || video.readyState<2) return $('#cameraInput').click();
    animateShutter();
    shutterSound.currentTime=0;
    shutterSound.play().catch(()=>{});
    capture(video);
  };
  $('#switchCamera').onclick=()=>{
    if(cameraStarting || camera.hidden) return;
    facing=facing==='environment'?'user':'environment';
    startCamera();
  };
  $('#portrait').onclick=()=>$('#grid').classList.toggle('off');
  $('#cameraTools').onclick=()=>{tools.hidden=!tools.hidden;};
  $('#thumbnail').onclick=()=>capturedAt?showPreview():$('#photoInput').click();
  $('#openCameraClip').onclick=()=>{
    tools.hidden=true;
    location.assign('camera-clip.html'+location.search);
  };
  $('#choose').onclick=()=>$('#photoInput').click();
  for(const input of document.querySelectorAll('#camera input[type=file]')) input.onchange=async()=>{
    const file=input.files[0];
    if(!file) return;
    input.value='';
    const img=new Image();
    img.src=URL.createObjectURL(file);
    try {await img.decode();capture(img);}
    catch {status('Choose a different photo','error');}
    finally {URL.revokeObjectURL(img.src);}
  };
  return {
    open:startCamera,
    close(){
      dismiss(false);
      tools.hidden=true;
      stream?.getTracks().forEach(track=>track.stop());
      stream=null;
      video.srcObject=null;
    },

  };
}
