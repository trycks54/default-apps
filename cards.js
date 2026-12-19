'use strict';

// Find the white border as one connected region, ignoring printed pips.
function findCard(pixels,w,h) {
  const mask=new Uint8Array(w*h), queue=new Int32Array(w*h);
  for(let i=w+1;i<mask.length-w-1;i++){
    if(i%w===0 || i%w===w-1) continue;
    const r=pixels[i*4],g=pixels[i*4+1],b=pixels[i*4+2];
    const low=Math.min(r,g,b);
    mask[i]=low>125 && Math.max(r,g,b)-low<55;
  }
  let best=w*h*.012, result=null;
  const steps=[1,-1,w,-w];
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  for(let i=0;i<mask.length;i++){
    if(!mask[i]) continue;
    let n=1;
    queue[0]=i;
    mask[i]=0;
    for(let j=0;j<n;j++){
      for(const step of steps){
        const k=queue[j]+step;
        if(mask[k]) { mask[k]=0; queue[n++]=k; }
      }
    }
    if(n<best) continue;
    // Opposite ends of a diagonal, then extrema either side of it.
    function extreme(score){
      let high=-Infinity, point;
      for(let j=0;j<n;j++){
        const x=queue[j]%w+.5,y=Math.floor(queue[j]/w)+.5;
        const s=score(x,y);
        if(s>high){ high=s; point={x,y}; }
      }
      return point;
    }
    const a=extreme((x,y)=>-x-y);
    const c=extreme((x,y)=>(x-a.x)**2+(y-a.y)**2);
    const side=(x,y)=>(x-a.x)*(c.y-a.y)-(y-a.y)*(c.x-a.x);
    const b=extreme(side),d=extreme((x,y)=>-side(x,y));
    const area=(side(b.x,b.y)-side(d.x,d.y))/2;
    const ab=distance(a,b),bc=distance(b,c),cd=distance(c,d),da=distance(d,a);
    const ratio=(ab+cd)/(bc+da);
    if(n<area*.4 || n>area*1.18 || area<(ab+cd)*(bc+da)*.21 ||
       Math.min(ratio,1/ratio)<.52 || Math.min(ratio,1/ratio)>.86 ||
       Math.abs(ab-cd)>.3*ab || Math.abs(bc-da)>.3*bc) continue;
    best=n;
    result=ratio<1?[a,b,c,d]:[b,c,d,a];
  }
  return result;
}

function aceTexture(suit){
  const canvas=document.createElement('canvas');
  canvas.width=300; canvas.height=420;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff'; ctx.fillRect(0,0,300,420);
  ctx.fillStyle='♥♦'.includes(suit)?'#c2122b':'#17171b';
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.font='180px serif'; ctx.fillText(suit,150,210);
  for(let i=0;i<2;i++){
    ctx.font='bold 42px serif'; ctx.fillText('A',29,36);
    ctx.font='35px serif'; ctx.fillText(suit,29,74);
    ctx.translate(300,420); ctx.rotate(Math.PI);
  }
  return ctx.getImageData(0,0,300,420).data;
}

// Inverse perspective map from the two pairs of opposite card edges.
function paintCard(ctx,points,texture,progress){
  const [a,b,c,d]=points;
  const edge=(p,q)=>({x:p.y-q.y,y:q.x-p.x,z:p.x*q.y-q.x*p.y});
  const at=(l,x,y)=>l.x*x+l.y*y+l.z;
  const left=edge(d,a),right=edge(b,c),top=edge(a,b),bottom=edge(c,d);
  // Normalize opposite lines to equal values at the diagonal intersection.
  const diagonal=edge(b,d);
  const t=at(diagonal,a.x,a.y)/(at(diagonal,a.x,a.y)-at(diagonal,c.x,c.y));
  const cx=a.x+t*(c.x-a.x),cy=a.y+t*(c.y-a.y);
  for(const l of [left,right,top,bottom]){
    const k=at(l,cx,cy);
    l.x/=k; l.y/=k; l.z/=k;
  }
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const x0=Math.floor(Math.min(...xs)),y0=Math.floor(Math.min(...ys));
  const region=ctx.getImageData(x0,y0,Math.ceil(Math.max(...xs))-x0,Math.ceil(Math.max(...ys))-y0);
  const data=region.data;
  // Use the border exposure across the whole face so old ink cannot show through.
  let sum=0,count=0;
  for(let i=0;i<data.length;i+=32){
    const low=Math.min(data[i],data[i+1],data[i+2]);
    if(low>125 && Math.max(data[i],data[i+1],data[i+2])-low<55){
      sum+=data[i+1];
      count++;
    }
  }
  const light=count?sum/(count*255):.93;
  for(let i=0;i<data.length;i+=4){
    const x=x0+(i/4)%region.width,y=y0+Math.floor(i/4/region.width);
    const l=at(left,x,y),r=at(right,x,y),u=l/(l+r);
    const m=at(top,x,y),v=m/(m+at(bottom,x,y));
    if(u<.018||u>.982||v<.014||v>.986||v>progress) continue;
    // Leave warm-toned fingers in front of the card.
    if(data[i]-data[i+2]>30 && data[i+1]>data[i+2]+9) continue;
    const index=4*(Math.floor(v*420)*300+Math.floor(u*300));

    for(let j=0;j<3;j++) data[i+j]=texture[index+j]*light;
  }
  ctx.putImageData(region,x0,y0);
}

function setupCardChange(video,tools){
  const bar=$('#cardBar'),trigger=$('#cardTrigger'),mode=$('#cardMode');
  const canvas=document.createElement('canvas'),sample=document.createElement('canvas');
  canvas.id='cardFrame';
  canvas.hidden=true;
  video.after(canvas);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const probe=sample.getContext('2d',{willReadFrequently:true});
  const suits='♥♠♦♣';
  let suit=0,texture=aceTexture(suits[0]),start=null,request,last=0;
  function reset(){
    start=null;
    canvas.hidden=true;
    trigger.disabled=true;
    trigger.textContent='White card · dark background';
  }
  function tick(now){
    request=requestAnimationFrame(tick);
    if(now-last<32) return;
    last=now;
    if(!video.srcObject || video.readyState<2) return reset();
    const scale=Math.min(1,1280/Math.max(video.videoWidth,video.videoHeight));
    const w=Math.round(video.videoWidth*scale),h=Math.round(video.videoHeight*scale);
    if(canvas.width!==w || canvas.height!==h){
      canvas.width=w; canvas.height=h;
      sample.width=Math.round(w/4); sample.height=Math.round(h/4);
    }
    const sw=sample.width,sh=sample.height;
    probe.drawImage(video,0,0,sw,sh);
    const points=findCard(probe.getImageData(0,0,sw,sh).data,sw,sh);
    if(!points){
      canvas.hidden=true;
      trigger.disabled=start===null;
      trigger.textContent=start===null?'White card · dark background':'Reset';
      return;
    }
    trigger.disabled=false;
    trigger.textContent=start===null?'Change card':'Reset';
    if(start===null) return;
    ctx.drawImage(video,0,0,w,h);
    paintCard(ctx,points.map(p=>({x:p.x*w/sw,y:p.y*h/sh})),texture,Math.min(1,(now-start)/140));
    canvas.hidden=false;
  }
  function close(){
    cancelAnimationFrame(request);
    bar.hidden=true;
    mode.setAttribute('aria-pressed','false');
    reset();
  }
  mode.onclick=()=>{
    tools.hidden=true;
    if(!bar.hidden) return close();
    reset();
    bar.hidden=false;
    mode.setAttribute('aria-pressed','true');
    request=requestAnimationFrame(tick);
  };
  $('#cardExit').onclick=close;
  $('#cardSuit').onclick=event=>{
    suit=(suit+1)%suits.length;
    texture=aceTexture(suits[suit]);
    event.currentTarget.textContent='A'+suits[suit];
  };
  trigger.onclick=()=>{
    if(start!==null) reset();
    else start=performance.now();
  };
  return {close,frame:()=>canvas.hidden?video:canvas};
}
