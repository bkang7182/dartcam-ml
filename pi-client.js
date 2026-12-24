const canvas=$('still'), ctx=canvas.getContext('2d');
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
    const res=await fetch('still',{signal:AbortSignal.timeout(8000)});
    if(!res.ok)throw Error('Camera disconnected.');
    const gray=new Uint8Array(await res.arrayBuffer());
    if(id!==request)return;
    if(gray.length!==state.width*state.height)throw Error('Frame size changed. Reload the page.');
    canvas.width=state.width;canvas.height=state.height;
    still=ctx.createImageData(canvas.width,canvas.height);
    for(let i=0,j=0;i<gray.length;i++,j+=4){
      still.data[j]=still.data[j+1]=still.data[j+2]=gray[i];still.data[j+3]=255;
    }
    photoRev=Number(res.headers.get('X-Revision'));canvas.hidden=false;draw();
  }catch(e){$('feedback').textContent=e.message;}
}
function hide(){request++;canvas.hidden=true;still=null;photoRev=-1;}
function render(s){
  const previous=state;
  state=s;
  if(!s.online){hide();mode='';points=[];}
  if(s.review&&!previous?.review)mode='';
  if(!s.review&&previous?.review){mode='';hide();}
  $('status').textContent=s.armed?'Pi • scoring':s.online?'Pi • connected':'Pi • no camera';
  $('controls').hidden=false;
  display(s);
  $('tip').textContent=!s.online?'Connect a USB camera. Retrying automatically.':
    mode==='mark'?(points.length<4?'Tap the outer midpoint of double '+targets[points.length]+'.':'Check the green rings. Start only with an empty board.'):
    s.review?'Check the orange dot. Tap the actual entry point or choose Accept or Ignore below.':
    mode?'Tap the actual entry point in this image.':
    !s.armed?(s.points?'Check camera position, then start with an empty board.':'Clear the board and tap Calibrate.'):
    'Wait for the score after each throw. Pull all darts together.';
  $('arm').disabled=!s.online||!!s.review||(mode==='mark'?points.length!==4:!s.points);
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
      body:JSON.stringify({rev:state.rev,action,...extra}),signal:AbortSignal.timeout(6000)});
    const v=await r.json();
    if(!r.ok)throw Error(v.error||'Action failed.');
    if(!['threshold','review'].includes(action)){mode='';hide();}
    $('feedback').textContent=v.message;
    render(v.state);return true;
  }catch(e){$('feedback').textContent=e.message;return false;}
  finally{busy=false;}
}
bind(send);
$('photo').onclick=()=>{if(mode==='fix'||mode==='tap')mode='';render(state);photo();};
$('mark').onclick=async()=>{
  if(!state||state.armed&&!(await send('pause')))return;
  points=[];mode='mark';render(state);await photo();
};
$('pause').onclick=()=>send('pause');
$('arm').onclick=()=>send('arm',{points:mode==='mark'?points:state.points});
$('fix').onclick=()=>{mode='fix';render(state);photo();};
$('add').onclick=()=>{mode='tap';render(state);photo();};
canvas.onclick=e=>{
  if(!still||busy)return;
  if(photoRev!==state.rev){$('feedback').textContent='View changed. Refresh and tap again.';photo();return;}
  const b=canvas.getBoundingClientRect();
  const point=[(e.clientX-b.left)*canvas.width/b.width,(e.clientY-b.top)*canvas.height/b.height];
  if(mode==='mark'){
    if(points.length===4)return;
    points.push(point);
    try{draw();$('feedback').textContent='';}
    catch(err){points=[];$('feedback').textContent=err.message;draw();}
    render(state);
  }else if(state.review||mode)send(state.review?'tap':mode,{point});
};
$('learn').onchange=e=>send('review',{value:e.target.checked});
$('sensitivity').onchange=e=>send('threshold',{value:+e.target.value});
$('restart').onclick=()=>{if(confirm('Reset the game? Clear the board first.'))
  send('new',{target:+$('target').value,players:+$('players').value});};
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
