// Shared detector and game rules, with the camera owner running on the Pi.
const Dart=require('./core');
const Game=require('./practice');
const starter=require('./weights');

function options(env=process.env){
  const device=env.DART_DEVICE||'/dev/video0';
  const size=env.DART_SIZE||'1280x720';
  const format=env.DART_FORMAT||'auto';
  const fps=Number(env.DART_FPS||6);
  if(!['640x480','800x600','960x540','1280x720','1920x1080'].includes(size) ||
    !['auto','mjpeg','yuyv422'].includes(format) || !Number.isInteger(fps)||fps<3||fps>12)
    throw Error('Invalid camera settings. See PI.md.');
  const [width,height]=size.split('x').map(Number);
  return {width,height,device,fps,format};
}
function command({device,width,height,fps,format}){
  return ['-nostdin','-hide_banner','-loglevel','error','-f','v4l2',
    ...(format==='auto'?[]:['-input_format',format]),'-video_size',width+'x'+height,
    '-i',device,'-an','-vf','fps='+fps,'-pix_fmt','gray','-f','rawvideo','pipe:1'];
}

// No assumption about where a pipe read ends relative to video frames.
function assembler(bytes,onFrame){
  let next=new Uint8Array(bytes),offset=0;
  return chunk=>{
    let i=0;
    while(i<chunk.length){
      const n=Math.min(bytes-offset,chunk.length-i);
      next.set(chunk.subarray(i,i+n),offset);
      offset+=n;i+=n;
      if(offset===bytes){
        const frame=next;
        next=new Uint8Array(bytes);offset=0;
        onFrame(frame);
      }
    }
  };
}

class Station {
  constructor(config,saved={},persist=()=>{}){
    this.config=config;this.persist=persist;
    this.game=new Game();this.rev=0;this.reviewAll=false;
    this.labels=saved.labels||[];
    this.model=Dart.train(this.labels,starter);
    this.threshold=saved.threshold||32;
    this.points=saved.device===config.device && saved.width===config.width &&
      saved.height===config.height ? saved.points : null;
    this.disconnect();
  }
  disconnect(){
    this.latest=this.tracker=this.pending=null;
    this.rev++;
  }
  save(){
    const {width,height,device}=this.config;
    this.persist({width,height,device,points:this.points,labels:this.labels,threshold:this.threshold});
  }
  valid(p){
    return Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[1]>=0&&
      p[0]<this.config.width&&p[1]<this.config.height;
  }
  arm(points){
    if(!this.latest)throw Error('Wait for camera.');
    if(!Array.isArray(points)||points.length!==4||!points.every(p=>this.valid(p)))
      throw Error('Mark the outer edge at 20, 6, 3 and 11.');
    const t=Dart.calibrate(points);
    const diameters=[0,1].map(i=>Math.hypot(points[i][0]-points[i+2][0],points[i][1]-points[i+2][1]));
    if(Math.min(...diameters)<170)throw Error('Move closer or check your four taps.');
    const scale=(diameters[0]+diameters[1])/680;
    const bound=Array.from({length:36},(_,i)=>t.toCamera(Dart.polar(230,i*10)));
    const {width,height}=this.config;
    if(!bound.every(([x,y])=>Number.isFinite(x+y)&&Math.abs(x)<width*4&&Math.abs(y)<height*4))
      throw Error('Camera angle too steep or taps out of order.');
    const xs=bound.map(p=>p[0]),ys=bound.map(p=>p[1]);
    const x=Math.max(0,Math.floor(Math.min(...xs))),y=Math.max(0,Math.floor(Math.min(...ys)));
    const w=Math.min(width,Math.ceil(Math.max(...xs)))-x,h=Math.min(height,Math.ceil(Math.max(...ys)))-y;
    if(w<=0||h<=0)throw Error('Invalid crop.');
    this.rect={x,y,w,h};this.transform=t;this.points=points;
    this.tracker=new Dart.Tracker(this.crop(this.latest),w,scale,this.threshold);
    this.pending=null;this.save();
  }
  crop(frame){
    const {x,y,w,h}=this.rect, stride=this.config.width;
    const out=new Uint8Array(w*h);
    for(let j=0;j<h;j++){
      const start=(y+j)*stride+x;
      out.set(frame.subarray(start,start+w),j*w);
    }
    return out;
  }
  ingest(frame){
    if(!this.latest)this.rev++;
    this.latest=frame;
    if(!this.tracker||this.pending||this.game.visit.win)return;
    const result=this.tracker.step(this.crop(frame),this.model,this.game.turn.length>0);
    if(result?.clear){this.game.next();this.rev++;return;}
    if(!result?.best||this.game.full||result.best.p<0.18)return;
    const pixel=[this.rect.x+result.best.point[0],this.rect.y+result.best.point[1]];
    const mm=this.transform.toBoard(pixel);
    if(!this.valid(pixel)||Math.hypot(...mm)>210)return;
    const hit={...Dart.score(mm),pixel,result};
    if(this.reviewAll||!Dart.confident(result)||hit.wire<2)this.pending={hit,frame};
    else this.game.add(hit);
    this.rev++;
  }
  teach(result,point){
    if(!result)return;
    const rows=Dart.annotate(result.candidates,point?[point[0]-this.rect.x,point[1]-this.rect.y]:null);
    if(rows.length){
      this.labels=this.labels.concat(rows).slice(-400);
      this.model=Dart.train(this.labels,starter);this.save();
    }
    return rows.some(r=>r[1]);
  }
  state(){
    const g=this.game,review=this.pending?.hit.label||'';
    const notice=!this.latest?'Waiting for USB camera':!this.tracker?'Clear the board and set up camera':
      review?'Check '+review+' before throwing again':g.visit.win?'Game shot':
      g.full?'Pull darts together':'Ready for dart '+(g.turn.length+1);
    return {...g.snapshot(),rev:this.rev,control:true,notice,review,full:g.full,
      online:!!this.latest,armed:!!this.tracker,points:this.points,width:this.config.width,height:this.config.height,
      threshold:this.threshold,reviewAll:this.reviewAll,rows:this.labels.length,
      pixels:this.tracker?Math.round(this.tracker.scale*340):0,
      marker:this.pending?.hit.pixel||g.turn.at(-1)?.pixel||null};
  }
  handle({action,points,point,target,players,value,drill}){
    const g=this.game,p=this.pending;
    let message='';
    switch(action){
      case 'arm':
        this.arm(points||this.points);g.next();break;
      case 'pause':this.tracker=this.pending=null;break;
      case 'new':
        if(![0,301,501].includes(target)||![1,2].includes(players))throw Error('Invalid game.');
        this.game=new Game(target,players,drill);this.pending=null;
        if(this.tracker)this.tracker.reset(this.tracker.empty);
        break;
      case 'review':this.reviewAll=value===true;break;
      case 'threshold':
        if(!Number.isInteger(value)||value<15||value>85)throw Error('Threshold must be 15 to 85.');
        this.threshold=value;if(this.tracker)this.tracker.threshold=value;this.save();break;
      case 'accept':case 'skip':
        if(!p)throw Error('No review pending.');
        if(action==='accept')g.add(p.hit);else this.teach(p.hit.result,null);
        this.pending=null;break;
      case 'undo':if(!p)g.turn.pop();break;
      case 'next':if(!p){g.next();if(this.tracker)this.tracker.reset(this.tracker.empty);}break;
      case 'tap':case 'fix':{
        if(!this.tracker||!this.valid(point))throw Error('Check the camera and point.');
        const fix=action==='fix';
        if(fix?(p||!g.turn.length):g.full)throw Error('Check the current visit.');
        const result=fix?g.turn.at(-1).result:p?.hit.result;
        const taught=this.teach(result,point);
        if(fix)g.turn.pop();
        const hit={...Dart.score(this.transform.toBoard(point)),pixel:point,result};
        g.add(hit);this.pending=null;
        message=hit.label+(taught?' saved • model updated':' saved • score only');
        if(!p)this.tracker.reset(this.crop(this.latest));
        break;
      }
      default:{
        if(g.full||typeof action!=='string'||!/^(miss|Bull|Outer bull|[SDT]([1-9]|1[0-9]|20))$/.test(action))
          throw Error('Choose a valid score.');
        const score=action==='miss'?0:action==='Bull'?50:action==='Outer bull'?25:
          Number(action.slice(1))*({S:1,D:2,T:3}[action[0]]);
        g.add({points:score,label:action==='miss'?'Miss':action});
        if(this.tracker&&!p)this.tracker.reset(this.crop(this.latest));
        this.pending=null;
      }
    }
    this.rev++;
    return {state:this.state(),message};
  }
}
module.exports={Station,command,options,assembler};
