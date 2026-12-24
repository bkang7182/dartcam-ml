const canvas=$('still'), ctx=canvas.getContext('2d');
let view=0,packet,drafts=[];
let state,still,points=[],mode='',busy=false,photoRev=-1,request=0;
const targets=[20,6,3,11];
function draw(){
  if(!still)return;
  ctx.putImageData(still,0,0);
  const marks=mode==='mark'?points:state.points||[];
  function circle([x,y],color){
    ctx.beginPath();ctx.arc(x,y,canvas.width/160,0,2*Math.PI);
    ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#101010';ctx.stroke();
  }
  ctx.lineWidth=2;
  if(marks.length===4){
    const t=Dart.calibrate(marks);
    ctx.strokeStyle='#c5f76b';
    for(const r of [6.35,15.9,99,107,162,170]){
      ctx.beginPath();
      for(let i=0;i<=180;i++)ctx.lineTo(...t.toCamera(Dart.polar(r,2*i)));
      ctx.stroke();
    }
    for(let i=0;i<20;i++){
      ctx.beginPath();
      for(const r of [15.9,170])ctx.lineTo(...t.toCamera(Dart.polar(r,9+18*i)));
      ctx.stroke();
    }
  }
  marks.forEach(p=>circle(p,'#c5f76b'));
  if(state.marker&&mode!=='mark')circle(state.marker,'#ff8b36');
}
async function photo(){
  const id=++request;
  try{
    const res=await fetch(state.views?'still-'+view:'still',{signal:AbortSignal.timeout(8000)});
    if(!res.ok)throw Error('Camera disconnected.');
    const gray=new Uint8Array(await res.arrayBuffer());
    if(id!==request)return;
    if(gray.length!==state.width*state.height)throw Error('Frame size changed. Reload the page.');
    canvas.width=state.width;canvas.height=state.height;
    still=ctx.createImageData(canvas.width,canvas.height);
    for(let i=0,j=0;i<gray.length;i++,j+=4){
      still.data[j]=still.data[j+1]=still.data[j+2]=gray[i];still.data[j+3]=255;
    }
    photoRev=Number(res.headers.get('X-Revision'));canvas.hidden=false;
    document.querySelector('main').classList.remove('playing');draw();
  }catch(e){$('feedback').textContent=e.message;}
}
function hide(){request++;canvas.hidden=true;still=null;photoRev=-1;}
function render(raw){
  const previous=state;
  packet=raw;
  if(raw.views&&raw.review&&!previous?.review){view=raw.selected;hide();}
  $('camera').hidden=!raw.views;
  $('camera').value=String(view);
  const marks=raw.views?.map((v,i)=>drafts[i]||v.points);
  const missing=marks?.findIndex(p=>!p);
  const s=raw.views?{...raw,...raw.views[view],points:marks[view],online:raw.online}:raw;
  state=s;
  if(!s.online){hide();mode='';points=[];}
  if(s.review&&!previous?.review)mode='';
  if(!s.review&&previous?.review){mode='';hide();}
  $('setup').hidden=!!s.manual;
  if(s.manual&&!previous)$('entry').open=true;
  $('status').textContent=s.manual?'Manual practice':s.armed?'Pi • scoring':s.online?'Pi • connected':'Pi • no camera';
  $('controls').hidden=false;
  display(s);
  $('challenge').hidden=!s.drill;
  if(s.drill){
    $('mode').textContent=s.drill.name;
    $('challenge').textContent=s.drill.hint;
    $('points').textContent=s.drill.aim;
    $('caption').textContent=s.drill.stats;
    if(s.win)$('notice').textContent='Challenge complete';
  }
  if(s.manual&&!s.win)$('notice').textContent=s.full?'Next visit to continue':'Enter your dart below';
  if(s.manual&&s.win)$('notice').textContent='Game complete';
  document.querySelector('main').classList.toggle('playing',!!s.armed&&!s.review&&!mode&&canvas.hidden);
  $('tip').textContent=!s.online&&s.views?s.notice+' • Waiting for all three views.':
    !s.online?'Connect a USB camera. Retrying automatically.':
    s.views&&!s.armed&&missing>=0&&s.points&&(mode!=='mark'||points.length===4)?
      'Check the green rings. Select camera '+'ABC'[missing]+' and tap Calibrate.':
    mode==='mark'?(points.length<4?'Tap the outer midpoint of double '+targets[points.length]+'.':'Check the green rings. Start only with an empty board.'):
    s.review&&!s.marker?'No estimate in this view. Tap the entry or switch cameras. Accept uses the original estimate.':
    s.review?'Check the orange dot. Tap the actual entry point or choose Accept or Ignore below.':
    mode?'Tap the actual entry point in this image.':
    !s.armed?(s.points?'Check camera position, then start with an empty board.':'Clear the board and tap Calibrate.'):
    'Wait for the score after each throw. Pull all darts together.';
  $('arm').disabled=!s.online||!!s.review||missing>=0||s.checking===true||(mode==='mark'?points.length!==4:!s.points);
  $('mark').disabled=!s.online||!!s.review;
  $('mark').textContent=mode==='mark'?'Redo taps':'Calibrate';
  $('photo').disabled=!s.online;
  $('photo').textContent=canvas.hidden?'Show view':'Refresh view';
  $('pause').disabled=!s.armed||!!s.review;
  $('fix').disabled=!s.armed||!!s.review||!s.throws.length;
  $('add').disabled=!s.armed||!!s.review||s.full;
  $('learn').checked=s.reviewAll;
  if(document.activeElement!==$('sensitivity'))$('sensitivity').value=s.threshold;
  $('value').textContent=s.threshold;
  $('stats').textContent=s.width+' × '+s.height+' • '+s.rows+' label rows'+
    (s.pixels?' • '+s.pixels+' px across doubles'+(s.pixels<400?' • Try framing tighter.':''):'');
  if((s.review||!s.armed)&&s.online&&(!previous?.online||previous.rev!==s.rev))photo();
  else if(s.armed&&!s.review&&previous?.rev!==s.rev&&!mode)hide();
}
async function send(action,extra={}){
  if(!state||busy)return false;
  busy=true;
  try{
    const r=await fetch('action',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({rev:state.rev,view,action,...extra}),signal:AbortSignal.timeout(6000)});
    const v=await r.json();
    if(!r.ok)throw Error(v.error||'Action failed.');
    if(!['threshold','review'].includes(action)){mode='';hide();}
    $('feedback').textContent=v.message;
    if(action==='arm')drafts=[];
    render(v.state);return true;
  }catch(e){$('feedback').textContent=e.message;return false;}
  finally{busy=false;}
}
bind(send);
$('camera').onchange=e=>{
  view=Number(e.target.value);hide();mode='';points=[];
  render(packet);if(state.online)photo();
};
$('photo').onclick=()=>{if(mode==='fix'||mode==='tap')mode='';render(packet);photo();};
$('mark').onclick=async()=>{
  if(!state||state.armed&&!(await send('pause')))return;
  points=[];mode='mark';render(packet);await photo();
};
$('pause').onclick=()=>send('pause');
$('arm').onclick=()=>send('arm',{points:mode==='mark'?points:state.points,
  marks:packet.views?.map((v,i)=>drafts[i]||v.points)});
$('fix').onclick=()=>{mode='fix';render(packet);photo();};
$('add').onclick=()=>{mode='tap';render(packet);photo();};
canvas.onclick=e=>{
  if(!still||busy)return;
  if(photoRev!==state.rev){$('feedback').textContent='View changed. Refresh and tap again.';photo();return;}
  const b=canvas.getBoundingClientRect();
  const point=[(e.clientX-b.left)*canvas.width/b.width,(e.clientY-b.top)*canvas.height/b.height];
  if(mode==='mark'){
    if(points.length===4)return;
    points.push(point);
    try{draw();if(packet.views&&points.length===4)drafts[view]=points.slice();$('feedback').textContent='';}
    catch(err){points=[];$('feedback').textContent=err.message;draw();}
    render(packet);
  }else if(state.review||mode)send(state.review?'tap':mode,{point});
};
$('learn').onchange=e=>send('review',{value:e.target.checked});
$('sensitivity').onchange=e=>send('threshold',{value:+e.target.value});
const standard=()=>['0','301','501'].includes($('target').value);
$('target').onchange=()=>{$('players').hidden=!standard();};
$('restart').onclick=()=>{
  if((state.last.length||state.throws.length||state.review)&&
      !confirm('Reset this session? Export first to save scores. Clear the board before starting.'))return;
  send('new',{target:standard()?+$('target').value:0,players:standard()?+$('players').value:1,
    drill:standard()?'':$('target').value});
};
async function poll(){
  try{
    if(!busy){
      const before=state;
      const r=await fetch('score',{signal:AbortSignal.timeout(4000)});
      if(!r.ok)throw Error();
      const s=await r.json();
      if(!busy&&before===state){
        if(state&&s.rev<state.rev)location.reload();
        else render(s);
      }
    }
  }catch{
    $('status').textContent='Offline';$('notice').textContent='Scores may be stale. Reconnecting…';
    $('controls').hidden=true;
  }
  setTimeout(poll,500);
}
poll();

// A full-size touch target for manual practice. The selects provide a precise
// alternative for small rings. The server applies the same rules either way.
function drawPad(){
  const pad=$('pad'),c=pad.getContext('2d');
  c.setTransform(2,0,0,2,400,400);
  function disk(r,color){
    c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,2*Math.PI);c.fill();
  }
  disk(199,'#0b1014');
  for(const [i,sector] of Dart.sectors.entries()){
    const a=(i*18-90)*Math.PI/180;
    c.beginPath();
    for(const r of [170,162,107,99]){
      c.beginPath();c.moveTo(0,0);c.arc(0,0,r,a-Math.PI/20,a+Math.PI/20);
      c.fillStyle=[170,107].includes(r)?(i%2?'#139876':'#d94f4d'):(i%2?'#f0e9d8':'#22292e');
      c.fill();
    }
    c.fillStyle='white';c.font='bold 15px system-ui';c.textAlign='center';c.textBaseline='middle';
    c.fillText(String(sector),184*Math.cos(a),184*Math.sin(a));
  }
  disk(15.9,'#139876');disk(6.35,'#d94f4d');
  pad.onclick=e=>{
    if(!state||state.full)return;
    const box=pad.getBoundingClientRect();
    const point=[(e.clientX-box.left)/box.width*400-200,(e.clientY-box.top)/box.height*400-200];
    if(Math.hypot(...point)<=170)send(Dart.score(point).label);
  };
}
drawPad();
