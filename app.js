const board=$('board'), ctx=board.getContext('2d'), video=$('video');
const source=document.createElement('canvas'), raw=source.getContext('2d',{willReadFrequently:true});
const markers=[20,6,3,11];
let game=new Game(), mode='', clicks=[], transform, tracker, crop, pending, edit='', stream, fileURL;
let audit=[];
function record(actual){
  if(!$('audit').checked||mode==='demo'||!mode)return;
  const predicted=pending?.hit.label||'unseen';
  audit.push({predicted,actual,auto:!!pending?.auto});
  testStats();
}
function testStats(){
  const throws=audit.filter(a=>a.actual!=='noise');
  const accepted=throws.filter(a=>a.auto);
  const correct=accepted.filter(a=>a.actual===a.predicted).length;
  $('auditStats').textContent='Test • '+throws.length+' throws, '+accepted.length+' auto, '+correct+' correct auto, '+
    throws.filter(a=>a.predicted==='unseen').length+' unspotted, '+(audit.length-throws.length)+' false alarms. Log every throw.';
}
$('audit').onchange=()=>{if($('audit').checked)testStats();};
$('auditClear').onclick=()=>{if(confirm('Clear the test log?')){audit=[];testStats();}};
$('auditSave').onclick=()=>save(['prediction,actual,would_auto_score',...audit.map(a=>[a.predicted,a.actual,a.auto].join(','))].join('\n'),'text/csv','dartcam-test.csv');
$('reopen').onclick=()=>{
  if(game.turn.length||pending||!game.history.length){$('hint').textContent='Reopen just after the board clears and before the first dart of the next visit.';return;}
  game.turn=game.history.pop().throws;refresh();
};
let demoCount=0, rev=0, last, labels=[], model=starter, lastSync=false, pausedForReview=false;
try {labels=JSON.parse(localStorage.getItem('dartcam-v1')||'[]');} catch {}
function learn(){
  model=Dart.train(labels,starter);
  $('count').textContent=labels.length+' rows';
  try {localStorage.setItem('dartcam-v1',JSON.stringify(labels));} catch {$('hint').textContent='Storage unavailable. Export labels before closing.';}
}
learn();
function remember(result,point){
  if(!result || mode==='demo'||$('audit').checked)return;
  const rows=Dart.annotate(result.candidates,point);
  if(!rows.length){$('hint').textContent='Score saved. Tip too far from the detected object for training.';return;}
  labels=labels.concat(rows).slice(-1600);
  learn();
}
function refresh(){
  const v=game.visit;
  const notice=pending?'Check '+pending.hit.label+' • tap the actual tip or accept':
    v.win?'Game shot • Player '+(game.player+1):game.full?'Remove darts together':tracker?
    'Ready for dart '+(game.turn.length+1):'Start a source or enter a score';
  last={...game.snapshot(),notice,review:pending?.hit.label||'',full:game.full,rev:++rev,
    control:$('remote').checked,demo:mode==='demo'};
  display(last);
  $('tools').hidden=!mode;
  $('edit').hidden=!tracker || mode==='demo';
  $('correct').disabled=!game.turn.length||!!pending;
  $('manual').disabled=game.full||!!pending;
  $('cancel').hidden=!edit;
  $('throw').hidden=mode!=='demo';
  $('throw').textContent=demoCount===3?'Clear demo board':'Throw demo dart';
  $('play').hidden=$('timeline').hidden=mode!=='clip';
  $('play').textContent=video.paused?'Scan video':'Pause video';
  $('cal').hidden=$('empty').hidden=mode==='demo';
  $('badge').textContent=!mode?'Preview':mode==='demo'?'Simulation':!transform?'Calibrate':pending?'Review':mode==='clip'?'Recording':'Camera';
}
function act(action){
  if(action==='undo'){if(!pending)game.turn.pop();}
  else if(action==='next'){
    if(!pending){game.next();if(tracker&&mode!=='demo')tracker.reset(tracker.empty);}
  }else if(action==='skip'){
    if(!pending)return;
    record('noise');remember(pending.result,null);
  }else if(action==='accept'){
    if(!pending)return;
    record(pending.hit.label);game.add(pending.hit);
  }else{
    if(game.full)return;
    const n=Number(action.slice(1));
    const points=action==='Bull'?50:action==='Outer bull'?25:action==='miss'?0:n*({S:1,D:2,T:3}[action[0]]);
    record(action==='miss'?'Miss':action);
    game.add({label:action==='miss'?'Miss':action,points});
    if(tracker && !pending && mode!=='demo')tracker.reset(frame());
  }
  finishReview();
}
function finishReview(){
  pending=null; edit='';
  if(pausedForReview&&mode==='clip')runClip();
  pausedForReview=false;
  if(tracker)$('hint').textContent='Watch the markers. Use Fix last tip before the next throw to teach a correction.';
  refresh();paint();
}
bind(act);
function size(w,h){board.width=source.width=w;board.height=source.height=h;}
function circle(context,x,y,r,color){
  context.beginPath();context.arc(x,y,r,0,Math.PI*2);context.fillStyle=color;context.fill();
}
function drawDemo(){
  size(960,700);
  raw.fillStyle='#0d1519';raw.fillRect(0,0,960,700);
  raw.save();raw.translate(480,350);
  circle(raw,0,0,329,'#242e33');circle(raw,0,0,322,'#171d20');
  raw.scale(1.52,1.52);
  for(let i=0;i<20;i++){
    const a=(i*18-99)*Math.PI/180;
    for(const [r,ring] of [[170,1],[162,0],[107,1],[99,0]]){
      raw.beginPath();raw.moveTo(0,0);raw.arc(0,0,r,a,a+Math.PI/10);
      raw.closePath();raw.fillStyle=ring?(i%2?'#328774':'#be4b3d'):(i%2?'#ecdfbe':'#25282a');
      raw.fill();raw.strokeStyle='#9a9a8f';raw.lineWidth=.6;raw.stroke();
    }
    const [x,y]=Dart.polar(190,i*18);
    raw.fillStyle='#f3eee3';raw.font='bold 17px Segoe UI';raw.textAlign='center';raw.textBaseline='middle';
    raw.fillText(Dart.sectors[i],x,y);
  }
  circle(raw,0,0,15.9,'#328774');circle(raw,0,0,6.35,'#be4b3d');raw.restore();
}
function demoDart(){
  if(demoCount===3){demoCount=0;drawDemo();paint();refresh();return;}
  const [x,y]=transform.toCamera([[0,-103],[0,0],[-166,0]][demoCount++]);
  raw.save();raw.translate(x,y);raw.rotate(0.54);
  raw.fillStyle='#7594fa';
  raw.fillRect(0,-1,26,3);raw.fillRect(24,-5,43,10);raw.fillRect(67,-2,46,5);
  raw.beginPath();raw.moveTo(106,0);raw.lineTo(134,-22);raw.lineTo(151,-18);
  raw.lineTo(151,18);raw.lineTo(134,22);raw.closePath();raw.fill();raw.restore();
  paint();refresh();
}
function paint(){
  ctx.drawImage(source,0,0);
  if(transform){
    ctx.strokeStyle='rgba(191,255,104,0.66)';ctx.lineWidth=Math.max(1,board.width/900);
    for(const r of [170,162,107,99,15.9,6.35]){
      ctx.beginPath();
      for(let i=0;i<=180;i++)ctx.lineTo(...transform.toCamera(Dart.polar(r,2*i)));
      ctx.stroke();
    }
    for(let i=0;i<20;i++){
      ctx.beginPath();
      for(const r of [15.9,170]) ctx.lineTo(...transform.toCamera(Dart.polar(r,9+18*i)));
      ctx.stroke();
    }
    for(const hit of [...game.turn,pending?.hit]) if(hit?.pixel) {
      circle(ctx,...hit.pixel,board.width/130,'#111');
      circle(ctx,...hit.pixel,board.width/185,hit===pending?.hit?'#ffc858':'#c5f76b');
    }
  }else for(const p of clicks)circle(ctx,...p,board.width/150,'#c5f76b');
}
function frame(){
  const {x,y,w,h}=crop;
  const data=raw.getImageData(x,y,w,h).data;
  const pixels=new Uint8Array(w*h);
  for(let i=0,j=0;i<data.length;i+=4,j++)pixels[j]=(data[i]+2*data[i+1]+data[i+2])>>2;
  return pixels;
}
function baseline(){
  const a=clicks[0], b=clicks[2], c=clicks[1], d=clicks[3];
  const scale=(Math.hypot(a[0]-b[0],a[1]-b[1])+Math.hypot(c[0]-d[0],c[1]-d[1]))/680;
  const bound=Array.from({length:36},(_,i)=>transform.toCamera(Dart.polar(230,i*10)));
  const xx=bound.map(p=>p[0]), yy=bound.map(p=>p[1]);
  const x=Math.max(0,Math.floor(Math.min(...xx))),y=Math.max(0,Math.floor(Math.min(...yy)));
  crop={x,y,w:Math.min(board.width,Math.ceil(Math.max(...xx)))-x,h:Math.min(board.height,Math.ceil(Math.max(...yy)))-y};
  tracker=new Dart.Tracker(frame(),crop.w,scale,+$('sensitivity').value);
  $('hint').textContent='Check green lines against wires. '+Math.round(scale*340)+' px across scoring area. '+(scale<1.2?'Move closer and recalibrate. ':'')+(mode==='clip'?'Press Scan video.':'Throw one dart at a time.');
  paint();refresh();
}
function calibrate(){
  video.pause();pending=tracker=transform=null; clicks=[];edit='';pausedForReview=false;
  $('hint').textContent='With the board empty, click the outer edge of double 20 at its midpoint, directly under the number.';
  paint();refresh();
}
board.onclick=e=>{
  if(!mode||mode==='demo')return;
  const rect=board.getBoundingClientRect();
  const pixel=[(e.clientX-rect.left)*board.width/rect.width,(e.clientY-rect.top)*board.height/rect.height];
  if(!transform){
    clicks.push(pixel);
    if(clicks.length===4){
      try{transform=Dart.calibrate(clicks);baseline();}
      catch(err){calibrate();$('hint').textContent=err.message+' Start again at 20.';}
    } else $('hint').textContent='Click the outer edge at the midpoint of double '+markers[clicks.length]+'.';
    paint();return;
  }
  if(!pending && !edit)return;
  const result=pending?.result || (edit==='fix'?game.turn.at(-1)?.result:null);
  if(edit==='fix')game.turn.pop();
  remember(result,[pixel[0]-crop.x,pixel[1]-crop.y]);
  const hit={...Dart.score(transform.toBoard(pixel)),pixel,result};
  if(edit!=='fix')record(hit.label);
  game.add(hit);
  tracker.reset(frame());finishReview();
};
function process(){
  if(!mode || pending || edit)return;
  if(mode!=='demo'){
    if(video.readyState<2 || video.seeking)return;
    raw.drawImage(video,0,0,board.width,board.height);
    if(mode==='clip'){
      $('seek').value=video.currentTime;$('timestamp').textContent=video.currentTime.toFixed(1)+' s';
      if(video.paused) {paint();return;}
    }
  }
  paint();
  if(!tracker || game.visit.win)return;
  const result=tracker.step(frame(),model,game.turn.length>0);
  if(result?.clear){game.next();refresh();paint();return;}
  if(!result?.best||game.full)return;
  const pixel=result.best.point.map((a,i)=>a+(i?crop.y:crop.x));
  const mm=transform.toBoard(pixel);
  if(Math.hypot(...mm)>210 || result.best.p<0.18)return;
  const hit={...Dart.score(mm),pixel,result};
  const auto=Dart.confident(result)&&hit.wire>=2;
  if(!auto||(($('learn').checked||$('audit').checked)&&mode!=='demo')){
    pending={result,hit,auto};
    if(mode==='clip'){pausedForReview=true;video.pause();}
    $('hint').textContent=$('audit').checked?'Test mode. Verify the actual score. Learning is off.':'Check the orange marker. Click the entry point to teach the model, accept the estimate, or ignore the change.';
  }else game.add(hit);
  refresh();paint();
}
setInterval(process,100);
function stop(){
  mode='';pending=tracker=transform=null;edit='';clicks=[];demoCount=0;pausedForReview=false;
  video.pause();stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;
  if(fileURL)URL.revokeObjectURL(fileURL);
  fileURL=null;video.removeAttribute('src');video.load();
  $('devices').hidden=true;
  drawDemo();paint();refresh();
  $('hint').textContent='Source stopped. Starting a new source resets the session.';
}
function newGame(){game=new Game(+$('target').value,+$('players').value);pending=null;edit='';pausedForReview=false;refresh();paint();}
function confirmSource(){return !game.history.length&&!game.turn.length||confirm('Reset the current game? Save CSV first to keep a copy.');}
$('new').onclick=()=>{if(confirmSource()){newGame();if(mode==='demo'){demoCount=0;drawDemo();baseline();}else if(tracker)tracker.reset(tracker.empty);}};
$('demo').onclick=()=>{
  if(!confirmSource())return;
  stop();newGame();mode='demo';clicks=[[480,91.6],[738.4,350],[480,608.4],[221.6,350]];
  transform=Dart.calibrate(clicks);baseline();$('hint').textContent='Use Throw demo dart three times, waiting for each score. Then clear the board.';
};
$('throw').onclick=()=>{
  $('throw').disabled=true;demoDart();
  setTimeout(()=>{$('throw').disabled=false;},750);
};
$('stop').onclick=stop;
$('cal').onclick=calibrate;
$('empty').onclick=()=>{
  if(!transform)return calibrate();
  game.next();pending=null;edit='';pausedForReview=false;baseline();
};
$('manual').onclick=()=>{edit='add';$('hint').textContent='Click the uncounted dart where it enters the board.';refresh();};
$('correct').onclick=()=>{edit='fix';$('hint').textContent='Click the correct entry point for the most recent dart.';refresh();};
$('cancel').onclick=finishReview;
function prepare(){
  const f=Math.min(1,1920/video.videoWidth);
  size(Math.round(video.videoWidth*f),Math.round(video.videoHeight*f));
  raw.drawImage(video,0,0,board.width,board.height);calibrate();
}
async function camera(deviceId){
  if(!confirmSource())return;
  stop();
  try{
    if(!navigator.mediaDevices)throw Error('Run Start-DartCam.cmd and open http://127.0.0.1:8765');
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{width:{ideal:1920},height:{ideal:1080},...(deviceId?{deviceId:{exact:deviceId}}:{})}});
    video.srcObject=stream;await video.play();
    newGame();mode='camera';prepare();
    const devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
    $('devices').replaceChildren(...devices.map((d,i)=>new Option(d.label||'Camera '+(i+1),d.deviceId)));
    $('devices').value=stream.getVideoTracks()[0].getSettings().deviceId;
    $('devices').hidden=devices.length<2;
    stream.getVideoTracks()[0].onended=()=>{stop();$('hint').textContent='Camera disconnected. Reconnect and recalibrate.';};
  }catch(e){stop();$('hint').textContent='Camera unavailable. '+e.message+' Check permissions and close other camera apps.';}
}
$('camera').onclick=()=>camera();
$('devices').onchange=e=>camera(e.target.value);
$('openclip').onclick=()=>$('file').click();
$('file').onchange=e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file||!confirmSource())return;
  stop();newGame();fileURL=URL.createObjectURL(file);
  video.onloadeddata=()=>{
    if(!fileURL)return;
    mode='clip';$('learn').checked=true;$('seek').max=video.duration;
    prepare();$('hint').textContent='Seek to an empty board, then click the outer midpoint of double 20. Review mode is on.';
  };
  video.src=fileURL;
};
video.onerror=()=>{if(fileURL){stop();$('hint').textContent='Unsupported video. Try a browser-compatible MP4 or WebM.';}};
video.onended=()=>{refresh();$('hint').textContent='End of recording. Export labels or open another clip.';};
$('seek').oninput=e=>{if(mode==='clip'){video.currentTime=+e.target.value;calibrate();}};
function runClip(){video.play().then(refresh).catch(e=>{$('hint').textContent=e.message;});}
$('play').onclick=()=>{
  if(!tracker||pending||edit){$('hint').textContent='Complete calibration and any pending review first.';return;}
  if(video.paused)runClip();else{video.pause();refresh();}
};
$('sensitivity').oninput=e=>{if(tracker)tracker.threshold=+e.target.value;$('val').textContent=e.target.value;};
function save(data,type,name){
  const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([data],{type}));
  link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
$('save').onclick=()=>{
  const visits=[...game.history,game.visit].filter(v=>v.throws.length);
  save(['visit,player,dart1,dart2,dart3,points,balance,bust,win',...visits.map((v,i)=>
    [i+1,v.player+1,...[0,1,2].map(j=>v.throws[j]?.label||''),v.total,v.balance,v.bust,v.win].join(','))].join('\n'),'text/csv','dartcam.csv');
};
$('export').onclick=()=>save(JSON.stringify(labels),'application/json','labels.local.json');
$('import').onclick=()=>$('labels').click();
$('labels').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
    if(f.size>2000000)throw Error();
    const rows=JSON.parse(await f.text());
    if(!Array.isArray(rows)||!rows.length||!rows.every(r=>Array.isArray(r)&&r.length===4&&Array.isArray(r[0])&&r[0].length===10&&
      [0,1].includes(r[1])&&r.flat().every(x=>Number.isFinite(x)&&Math.abs(x)<100)))throw Error();
    if(!labels.length||confirm('Replace local labels with this file?')){labels=rows.slice(-1600);learn();}
  }catch{alert('Use a DartCam labels.local.json export.');}
};
$('reset').onclick=()=>{if(confirm('Remove local training labels?')){labels=[];learn();}};
async function codes(){
  $('codes').replaceChildren();
  if(!$('share').checked)return;
  try {
    const urls=await (await fetch('/pair')).json();
    if(!urls.length) throw Error();
    for(const url of urls){
      const canvas=document.createElement('canvas');canvas.width=canvas.height=222;
      const g=canvas.getContext('2d');g.fillStyle='white';g.fillRect(0,0,222,222);g.fillStyle='black';
      qr(url).forEach((r,y)=>r.forEach((b,x)=>{if(b)g.fillRect(24+x*6,24+y*6,6,6);}));
      const a=document.createElement('a');a.href=url;a.textContent=url;a.target='_blank';a.rel='noopener';
      $('codes').append(canvas,a);
    }
  }catch{$('codes').textContent='Start the Node server and connect the laptop to private Wi-Fi.';}
}
$('share').onchange=()=>{if(!$('share').checked)$('remote').checked=false;refresh();codes();};
$('remote').onchange=()=>{if($('remote').checked){$('share').checked=true;codes();}refresh();};
async function sync(){
  const enabled=$('share').checked;
  if(enabled||lastSync){
    const sent=last;
    try{
      const response=await fetch('/sync',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({enabled,state:sent}),signal:AbortSignal.timeout(2500)});
      const {action}=await response.json();
      lastSync=enabled;
      if(action&&enabled&&$('remote').checked&&last.rev===sent.rev)act(action);
      $('status').textContent=enabled?'Wi-Fi sharing':'Local scorer';
    }catch{$('status').textContent='Sharing unavailable';}
  }
  setTimeout(sync,350);
}
drawDemo();paint();refresh();sync();
