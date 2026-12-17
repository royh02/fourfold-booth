import { FilesetResolver, PoseLandmarker } from '/vision_bundle.mjs';

const $ = selector => document.querySelector(selector);
const video = $('video'), button = $('button'), shot = $('#shot'), strip = $('#strip');
const ink = strip.getContext('2d'), sprite = $('#krill').getContext('2d');
['.........p....p','..........p..p','....ppppppppp','...paaaaaaaappp','..paappppapaabp','pppaappapaappppp','papappappppp','pppp.p.p.p.p','paap..p.p.p.p','p..p'].forEach((line,y) => {
  [...line].forEach((pixel,x) => {
    if (pixel === '.') return;
    sprite.fillStyle = {p:'#ff797d',a:'#ffe4ba',b:'#001633'}[pixel];
    sprite.fillRect(x,y,1,1);
  });
});
const prompts = ['Raised hand','Arms wide','Hands overhead','Crab claws'];
let detector, round = 0, total = 0;
function describe(points,w,h) {
  if (!points || [0,11,12,13,14,15,16].some(i => points[i].visibility < .55 ||
    [points[i].x,points[i].y].some(n => n < 0 || n > 1))) return;
  const p = points.map(({x,y}) => ({x:x*w,y:y*h}));
  const span = Math.abs(p[11].x-p[12].x);
  if (span < w*.07) return;
  const arms = [11,12].map(i => {
    const s=p[i], e=p[i+2], hand=p[i+4];
    const dot=(s.x-e.x)*(hand.x-e.x)+(s.y-e.y)*(hand.y-e.y);
    return {up:hand.y < s.y-.2*span, high:hand.y < p[0].y-.25*span,
      out:Math.abs(e.x-s.x)>.28*span, bent:dot > -.45*Math.hypot(s.x-e.x,s.y-e.y)*Math.hypot(hand.x-e.x,hand.y-e.y)};
  });
  const words=[];
  if (arms[0].up !== arms[1].up) words.push(prompts[0]);
  if (Math.abs(p[15].x-p[16].x)>2.1*span) words.push(prompts[1]);
  if (arms.every(a=>a.high)) words.push(prompts[2]);
  if (arms.every(a=>a.up && a.out && a.bent)) words.push(prompts[3]);
  if (Math.abs(p[7].y-p[8].y)>.09*span) words.push('head tilted');
  if (Math.abs(p[11].y-p[12].y)>.14*span) words.push('shoulders angled');
  if (Math.abs(p[15].y-p[16].y)>.65*span) words.push('staggered hands');
  if (arms.some(a=>a.bent)) words.push('bent elbow');
  return words;
}
function judge(words,index) {
  const cue=prompts[index];
  if (!words.includes(cue)) return;
  const details = words.filter(word => word !== 'bent elbow' || !words.includes(prompts[3]));
  const points = 20 * Math.min(5,details.length);
  return {points,meters:points*10};
}
function ready(label,action) {
  button.textContent=label;
  button.onclick=action;
  button.disabled=false;
}
function pose() {
  $('#ocean').hidden=$('#card').hidden=$('#depth').hidden=true;
  $('#card').style.transform='';
  $('#prompt').textContent=(round+1)+'/4 · '+prompts[round];
  video.hidden=false;
  $('#note').textContent=round===3?'Elbows out.':'Hold until the flash.';
  ready('Snap in 3s',snap);
}
function stop() {
  video.srcObject?.getTracks().forEach(track=>track.stop());
}
window.addEventListener('pagehide',stop);
async function start() {
  button.disabled=true;
  $('#note').textContent='Loading pose detector…';
  try {
    detector ??= await PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(''),{
      baseOptions:{modelAssetPath:'/pose.task'},runningMode:'IMAGE'
    });
    video.srcObject=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false});
    await video.play();
    $('#intro').hidden=true;
    pose();
  } catch(error) {
    stop();
    console.error(error);
    $('#note').textContent=detector?'Allow camera access and check your camera.':'Pose detector could not load. Try refreshing.';
    ready('Try again',start);
  }
}
async function snap() {
  button.disabled=true;
  for(let i=3;i;i--) {
    button.textContent=i+'…';
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  shot.width=video.videoWidth;
  shot.height=video.videoHeight;
  const ctx=shot.getContext('2d');
  ctx.translate(shot.width,0);
  ctx.scale(-1,1);
  ctx.drawImage(video,0,0);
  video.animate([{opacity:0},{opacity:1}],250);
  let words;
  try {
    words=describe(detector.detect(shot).landmarks[0],shot.width,shot.height);
  } catch(error) { console.error(error); }
  const result=words && judge(words,round);
  if (!result) {
    $('#note').textContent=words?'Try again · '+prompts[round]:'Step back · Show both hands.';
    ready('Retry in 3s',snap);
    return;
  }
  const {meters,points}=result;
  const caption='Complexity '+points+'/100 · '+meters+' m';
  video.hidden=true;
  const detail=words.find(word=>word==='head tilted' || word==='shoulders angled')
    ?? words.find(word=>word==='staggered hands')
    ?? prompts[round];
  const description=detail[0].toUpperCase()+detail.slice(1);
  $('#label').textContent=description;
  $('#note').textContent='↓';
  $('#ocean').hidden=$('#card').hidden=$('#depth').hidden=false;
  button.textContent='Diving…';
  await descend(meters);
  total+=points;
  $('#score').textContent=total+' / 400 PTS';
  $('#note').textContent='Complexity  +'+points+' pts';
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    $('#note').animate([{transform:'scale(.65)'},{transform:'scale(1.15)'},{transform:'scale(1)'}],380);
  printRound(caption,description);
  round++;
  if(round===4) stop();
  ready(round===4?'See my strip':'Next pose',round===4?finish:pose);
}
function printRound(caption,description) {
  const y=round*480;
  ink.fillStyle=['#086b84','#105183','#113666','#151943'][round];
  ink.fillRect(0,y,600,480);
  ink.imageSmoothingEnabled=false;
  ink.drawImage($('#krill'),506,y+400,80,60);
  ink.imageSmoothingEnabled=true;
  const scale=Math.min(552/shot.width,375/shot.height);
  const w=shot.width*scale,h=shot.height*scale;
  ink.fillStyle='#071a37';
  ink.fillRect(20,y+16,560,383);
  ink.drawImage(shot,300-w/2,y+208-h/2,w,h);
  ink.fillStyle='#fff3ce';
  ink.font='bold 23px monospace';
  ink.fillText(description,24,y+430,470);
  ink.fillStyle='#85ffe5';
  ink.fillText(caption,24,y+461);
}
function finish() {
  $('#ocean').hidden=$('#card').hidden=$('#depth').hidden=true;
  ink.fillStyle='#071a37';
  ink.fillRect(0,1920,600,120);
  ink.fillStyle='#ffe89b';
  ink.font='bold 36px monospace';
  ink.fillText('KRILL DIVE  /  '+total+' PTS',32,1992);
  $('#prompt').textContent='Dive complete · '+total+' points';
  $('#note').textContent='Your four-cut is ready.';
  $('#save').href=strip.toDataURL();
  strip.hidden=$('#save').hidden=false;
  ready('Play again',()=>location.reload());
}
ready('Start dive',start);

function descend(meters) {
  const ocean=$('#ocean'), card=$('#card');
  const w=ocean.width=200, h=ocean.height=Math.round(200*ocean.clientHeight/ocean.clientWidth);
  const ctx=ocean.getContext('2d');
  ctx.imageSmoothingEnabled=false;
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start=performance.now();
  const travel=Math.max(0,ocean.clientHeight-card.offsetHeight-46);
  return new Promise(resolve=>{
    function frame(now) {
      const t=still?1:Math.min(1,(now-start)/(1900+meters*.85));
      const fall=Math.max(0,(t-.12)/.88);
      const progress=fall*fall*(3-2*fall);
      const depth=meters*progress;
      const scroll=depth*.65;
      const surface=Math.round(h*.26-scroll);
      const gradient=ctx.createLinearGradient(0,0,0,h);
      gradient.addColorStop(0,'#32d9dc');
      gradient.addColorStop(1,'#064381');
      ctx.fillStyle=gradient;
      ctx.fillRect(0,0,w,h);
      ctx.fillStyle='rgba(2,5,42,'+(.15+.8*depth/1000)+')';
      ctx.fillRect(0,0,w,h);
      if(surface>0) {
        ctx.fillStyle='#ffcfa8';
        ctx.fillRect(0,0,w,surface);
        ctx.fillStyle='#ecffff';
        for(let x=0;x<w;x+=4) ctx.fillRect(x,surface+Math.round(2*Math.sin(x*.2+t*25)),4,3);
      }
      for(let i=0;i<75;i++) {
        const y=Math.floor((i*47-scroll*(.25+i%4*.24)-t*40+1200*h)%h);
        if(y<surface) continue;
        const x=Math.round((i*73)%w+3*Math.sin(i+t*8));
        ctx.fillStyle=i%3?'#8bfaff77':'#eeffffbb';
        ctx.fillRect(x,y,2,i%3?2:3+Math.floor(6*Math.sin(progress*Math.PI)));
      }
      for(let i=0;i<14;i++) {
        const y=Math.round(h*.6+i*65-scroll);
        const x=Math.round((i%2?8:166)+6*Math.sin(t*9+i));
        ctx.drawImage($('#krill'),x,y,24,18);
        ctx.drawImage($('#krill'),x+10,y+17,14,11);
      }
      const splash=(t-.12)*4;
      if(splash>0 && splash<1) {
        ctx.fillStyle='#dcffff';
        for(let i=0;i<24;i++) {
          const x=100+(i%2?1:-1)*(45+splash*(30+i*2));
          const y=h*.26-(30+i)*Math.sin(splash*Math.PI)+splash*30;
          ctx.fillRect(Math.round(x),Math.round(y),3,4);
        }
      }
      const entry=Math.max(0,1-t/.18);
      const y=travel*(.28+.72*meters/1000)*progress-entry*entry*ocean.clientHeight;
      const tilt=Math.sin(t*13)*4*(1-t);
      card.style.transform='translateY('+y+'px) rotate('+tilt+'deg) scale('+(1-.12*Math.sin(t*Math.PI))+')';
      $('#depth').textContent=Math.round(depth)+' m';
      if(t<1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}
