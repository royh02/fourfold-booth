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
const prompts = ['Catch a wave · Raise one hand','Manta wings · Spread arms wide','Jellyfish · Both hands overhead','Crab claws · Elbows out, hands up'];
const tiers = ['Lagoon','Reef','Twilight','Abyss','Trench'];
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
  if (arms[0].up !== arms[1].up) words.push('one hand raised');
  if (Math.abs(p[15].x-p[16].x)>2.1*span) words.push('arms spread wide');
  if (arms.every(a=>a.high)) words.push('hands overhead');
  if (arms.every(a=>a.up && a.out && a.bent)) words.push('open crab claws');
  if (Math.abs(p[7].y-p[8].y)>.09*span) words.push('head tilted');
  if (Math.abs(p[11].y-p[12].y)>.14*span) words.push('shoulders angled');
  if (Math.abs(p[15].y-p[16].y)>.65*span) words.push('staggered hands');
  if (arms.some(a=>a.bent)) words.push('bent elbow');
  return words;
}
function judge(words,index) {
  const cue=['one hand raised','arms spread wide','hands overhead','open crab claws'][index];
  if (!words.includes(cue)) return;
  const extras=words.filter(word=>word!==cue && !(index===3 && word==='bent elbow'));
  const level=Math.min(4,extras.length);
  return {tier:tiers[level],points:[15,35,55,80,100][level],meters:[15,120,450,1200,3000][level]};
}
function ready(label,action) {
  button.textContent=label;
  button.onclick=action;
  button.disabled=false;
}
function pose() {
  $('#card').hidden=$('#depth').hidden=true;
  $('#card').style.top='4%';
  $('#prompt').textContent=(round+1)+'/4 · '+prompts[round];
  video.hidden=false;
  $('#note').textContent='Keep both hands in view. Hold your pose until the flash.';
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
    $('#note').textContent=words?'Try the cue again. Saw '+(words.join(', ')||'a neutral pose')+'.':'Step back so your head, shoulders, elbows and hands are visible.';
    ready('Retry in 3s',snap);
    return;
  }
  const {tier,meters,points}=result;
  const caption=tier+' · '+meters+' m · +'+points+' pts';
  total+=points;
  $('#score').textContent=total+' / 400 PTS';
  video.hidden=true;
  $('#label').textContent=prompts[round].split(' · ')[0];
  $('#note').textContent=words.join(' · ');
  $('#card').hidden=$('#depth').hidden=false;
  button.textContent='Diving…';
  $('#depth').textContent='0 m';
  const begin=performance.now();
  const distance=($('#sea').clientHeight-$('#card').offsetHeight-18)*(.16+.84*Math.sqrt(meters/3000));
  $('#card').getBoundingClientRect();
  $('#card').style.top=distance+'px';
  function dive(now) {
    const progress=Math.min(1,(now-begin)/1600);
    $('#depth').textContent=Math.floor(progress*meters)+' m';
    if(progress<1) return requestAnimationFrame(dive);
    $('#note').textContent=caption+' — '+words.join(', ');
    printRound(caption);
    round++;
    if(round===4) stop();
    ready(round===4?'See my strip':'Next pose',round===4?finish:pose);
  }
  requestAnimationFrame(dive);
}
function printRound(caption) {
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
  ink.fillText(prompts[round],24,y+430,470);
  ink.fillStyle='#85ffe5';
  ink.fillText(caption,24,y+461);
}
function finish() {
  $('#card').hidden=$('#depth').hidden=true;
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
