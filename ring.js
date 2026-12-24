// Three independent views, one game. Each camera keeps its own reference,
// board transform, training rows and preprocessed region.
const Dart=require('./core');
const {Station,options}=require('./pi-engine');
const Game=require('./practice');
function cameras(env=process.env){
  if(!env.DART_DEVICES)return [options(env)];
  const paths=env.DART_DEVICES.split(',').map(p=>p.trim());
  if(paths.length!==3||new Set(paths).size!==3||paths.some(p=>!p.startsWith('/dev/')))
    throw Error('DART_DEVICES needs three distinct /dev/ capture paths.');
  return paths.map(device=>options({DART_FORMAT:'mjpeg',DART_FPS:5,...env,DART_DEVICE:device}));
}

// A score can only be automatic when two strong, spatially close estimates
// agree on the bed and both lie clear of the wires. Do not average across a wire.
function decide(votes){
  const ranked=votes.filter(Boolean).sort((a,b)=>b.result.best.p-a.result.best.p);
  if(!ranked.length)return null;
  let pair=null,dist=Infinity;
  for(const a of ranked)for(const b of ranked){
    if(a===b||a.label!==b.label||a.wire<2||b.wire<2||
       !Dart.confident(a.result)||!Dart.confident(b.result))continue;
    const d=Math.hypot(a.mm[0]-b.mm[0],a.mm[1]-b.mm[1]);
    if(d<=6&&d<dist){pair=a;dist=d;}
  }
  return {chosen:pair||ranked[0],auto:!!pair};
}
class Ring {
  constructor(configs,saved={},persist=()=>{},clock=Date.now){
    this.clock=clock;this.rev=0;this.reviewAll=false;this.game=new Game();
    this.views=configs.map(cfg=>new Station(cfg,saved[cfg.device]||{},data=>{
      saved[cfg.device]=data;persist(saved);
    }));
    this.resetBatch();
  }
  resetBatch(){this.votes=[];this.clears=new Set();this.due=null;}
  get online(){return this.views.every(v=>v.latest);}
  get armed(){return this.views.every(v=>v.tracker);}
  disarm(){
    for(const v of this.views)v.tracker=null;
    this.pending=null;this.resetBatch();this.rev++;
  }
  disconnect(i){this.views[i].disconnect();this.disarm();}
  frame(i){return this.pending?.frames[i]||this.views[i]?.latest;}
  ingest(i,f){
    const v=this.views[i];
    if(!v.latest)this.rev++;
    v.latest=f;
    if(!this.armed||this.pending||this.game.visit.win)return;
    const now=this.clock();
    const r=v.tracker.step(v.crop(f),v.model,this.game.turn.length>0);
    if(r?.clear)this.clears.add(i);
    if(!this.game.full&&r?.best&&r.best.p>=.18&&!this.votes[i]){
      const pixel=[v.rect.x+r.best.point[0],v.rect.y+r.best.point[1]];
      const mm=v.transform.toBoard(pixel);
      if(v.valid(pixel)&&Math.hypot(...mm)<=210)
        this.votes[i]={...Dart.score(mm),pixel,mm,result:r,index:i};
    }
    if(this.due===null&&(this.clears.size||this.votes.length))this.due=now+600;
    if(this.due!==null&&now>=this.due)this.finish();
  }
  rebase(empty=false){
    for(const v of this.views)if(v.tracker){
      const frame=v.crop(v.latest);
      if(empty)v.tracker.empty=frame;
      v.tracker.reset(frame);
    }
    this.resetBatch();
  }
  finish(){
    const votes=this.votes;
    const decision=decide(votes);
    if(this.clears.size>=2){
      this.game.next();
      // Retain the original empty references in case a hand is in view.
      for(const v of this.views)v.tracker.reset(v.tracker.empty);
      this.resetBatch();
    }else if(this.clears.size||!decision){
      this.resetBatch();
    }else{
      const hit={...decision.chosen,votes};
      this.rebase();
      if(!decision.auto||this.reviewAll)this.pending={hit,frames:this.views.map(v=>v.latest)};
      else this.game.add(hit);
    }
    this.rev++;
  }
  state(){
    const g=this.game,review=this.pending?.hit.label||'';
    const last=this.pending?.hit||g.turn.at(-1);
    const count=this.views.filter(v=>v.latest).length;
    const views=this.views.map((v,i)=>({
      online:!!v.latest,points:v.points,threshold:v.threshold,rows:v.labels.length,
      pixels:v.tracker?Math.round(v.tracker.scale*340):0,
      marker:last?.votes?.[i]?.pixel||null
    }));
    const {width,height}=this.views[0].config;
    const notice=!this.online?count+'/3 cameras online • check USB':!this.armed?'Set up the three views':
      review?'Review '+review+' before throwing again':g.visit.win?'Game shot':g.full?'Pull darts together':
      this.due!==null?'Checking all views…':'Ready for dart '+(g.turn.length+1);
    return {...g.snapshot(),rev:this.rev,control:true,notice,review,full:g.full,
      online:this.online,armed:this.armed,reviewAll:this.reviewAll,width,height,views,
      selected:last?.index??0,checking:this.due!==null};
  }
  handle(input){
    const {action,view=0,point,marks}=input;
    if(!Number.isInteger(view)||!this.views[view])throw Error('Invalid view.');
    const v=this.views[view],g=this.game,p=this.pending;
    let message='';
    if(action==='arm'){
      if(!this.online||!Array.isArray(marks)||marks.length!==3)throw Error('Set up all three views.');
      try{this.views.forEach((cam,i)=>cam.arm(marks[i]));}
      catch(e){this.disarm();throw e;}
      this.pending=null;this.resetBatch();g.next();
    }else if(action==='pause')this.disarm();
    else if(action==='review')this.reviewAll=input.value===true;
    else if(action==='threshold')v.handle(input);
    else if(action==='new'){
      v.handle(input);this.game=v.game;this.pending=null;this.resetBatch();
      for(const cam of this.views)if(cam.tracker)cam.tracker.reset(cam.tracker.empty);
    }else if(this.due!==null)throw Error('Wait for the three views to settle.');
    else if(action==='accept'||action==='skip'){
      if(!p)throw Error('No pending score.');
      if(action==='accept')g.add(p.hit);
      else p.hit.votes.forEach((vote,i)=>{if(vote)this.views[i].teach(vote.result,null);});
      this.pending=null;
    }else if(action==='fix'||action==='tap'){
      const fix=action==='fix';
      if(!this.armed||!v.valid(point)||(fix?(p||!g.turn.length):g.full))throw Error('Check view and visit.');
      const old=fix?g.turn.at(-1):p?.hit;
      const taught=v.teach(old?.votes?.[view]?.result,point);
      const votes=old?.votes?.slice()||[];
      votes[view]={...votes[view],pixel:point};
      const hit={...Dart.score(v.transform.toBoard(point)),votes,index:view};
      if(fix)g.turn.pop();
      g.add(hit);this.pending=null;this.rebase();
      message=hit.label+(taught?' saved • selected view trained':' saved • score only');
    }else{
      // Reuse single-camera manual entry, double-out, undo and visit validation.
      v.game=g;v.pending=p;
      try{v.handle(input);this.pending=v.pending;}finally{v.pending=null;}
      if(action==='next'&&!p){
        for(const cam of this.views)if(cam.tracker)cam.tracker.reset(cam.tracker.empty);
      }else if(action!=='undo'&&!this.pending)this.rebase();
    }
    this.rev++;
    return {state:this.state(),message};
  }
}
module.exports={Ring,cameras,decide};
