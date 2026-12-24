const test=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {Ring,cameras,decide}=require('./ring');
const {handler,probe}=require('./pi');
const Session=require('./practice');
const configs=cameras({DART_DEVICES:'/dev/video0,/dev/video2,/dev/video4',DART_SIZE:'640x480'});
const empty=new Uint8Array(640*480).fill(72);
const marks=[[320,42],[518,240],[320,438],[122,240]];
function dart(x,y){
  const f=empty.slice();
  for(let i=0;i<=125;i++){
    const r=i<16?1:i<60?4:i<86?2:Math.min(16,i-82,127-i);
    for(let j=-r;j<=r;j++)f[(y+j)*640+x+i]=241;
  }
  return f;
}
function rig(){
  let time=0;
  const ring=new Ring(configs,{},()=>{},()=>time);
  const tick=(frames,n=10)=>{
    for(let j=0;j<n;j++){
      time+=200;frames.forEach((f,i)=>ring.ingest(i,f));
    }
  };
  tick([empty,empty,empty],1);
  ring.handle({action:'arm',marks:[marks,marks,marks]});
  return {ring,tick};
}
test('one camera remains the default, refuse duplicate or partial rigs',()=>{
  assert.equal(cameras({}).length,1);
  assert.throws(()=>cameras({DART_DEVICES:'/dev/a,/dev/b,/dev/a'}));
  assert.throws(()=>cameras({DART_DEVICES:'/dev/a,/dev/b'}));
});
test('two agreeing detectors make one score, retrieval advances once',()=>{
  const {ring,tick}=rig();
  tick([dart(320,120),dart(321,120),empty],15);
  assert.deepEqual(ring.state().throws,['T20']);
  tick([empty,empty,empty]);
  assert.equal(ring.state().last.length,1);
  assert.equal(ring.state().total,0);
  ring.disconnect(1);assert.equal(ring.armed,false);
  assert.throws(()=>ring.handle({action:'arm',marks:[marks,marks,marks]}));
});
test('one view goes to review, correction teaches only its camera',()=>{
  const {ring,tick}=rig();
  tick([empty,dart(320,120),empty]);
  assert.equal(ring.state().review,'T20');
  assert.equal(ring.state().selected,1);
  ring.handle({action:'tap',view:1,point:[320,120]});
  assert.deepEqual(ring.state().views.map(v=>v.rows>0),[false,true,false]);
  assert.equal(ring.state().total,60);
});
test('wire, low margin, distance and disagreement prevent automation',()=>{
  const a={mm:[0,100],label:'T20',wire:3,result:{best:{p:.9},margin:.6}};
  for(const v of [{label:'S20'},{mm:[10,100]},{wire:1},{result:{best:{p:.9},margin:.1}}])
    assert.equal(decide([a,{...a,...v}]).auto,false);
});
test('private still selection and export',async()=>{
  const {ring,tick}=rig();
  const f=dart(320,120);tick([empty,empty,f],1);
  const request=async url=>{
    let code,body;
    await handler(ring,'key')({method:'GET',url},{
      writeHead(c){code=c;},setHeader(){},end(b){body=b;}
    });
    return {code,body};
  };
  assert.equal((await request('/key/still-2')).body,f);
  assert.equal((await request('/session.csv')).code,404);
  ring.handle({action:'new',target:0,players:1,drill:'61'});
  ring.handle({action:'T15'});ring.handle({action:'D8'});
  assert.equal(ring.state().win,true);
  assert.match((await request('/key/session.csv')).body,/drill-61,1,1,2,D8,16,0,1/);
});
test('checkout bust, retry, undo and double finish',()=>{
  const {ring}=rig();
  ring.handle({action:'new',target:0,players:1,drill:'40'});
  ring.handle({action:'T13'});assert.ok(ring.state().bust);
  ring.handle({action:'next'});assert.equal(ring.state().drill.aim,'40');
  ring.handle({action:'D20'});assert.ok(ring.state().win);
  ring.handle({action:'undo'});assert.equal(ring.state().win,false);
  assert.equal(ring.state().drill.aim,'40');
});
test('three training games and terminal scores',()=>{
  const s=new Session(0,1,'clock');
  for(let i=1;i<=20;i++){s.add({label:'S'+i,points:i});if(s.full)s.next();}
  assert.equal(s.progress().aim,'Bull');
  s.add({label:'Outer bull',points:25});assert.ok(s.visit.win);
  for(const id of ['doubles','trebles']){
    const g=new Session(0,1,id);
    for(let i=0;i<(id==='doubles'?60:30);i++){
      g.add({label:g.progress().aim,points:id==='doubles'?2*(1+Math.floor(i/3)):60});
      if(g.full)g.next();
    }
    assert.ok(g.visit.win);assert.match(g.progress().stats,/^(60|30) hits/);
  }
});
test('three concurrent FFmpeg pipe probes using generated frames',async t=>{
  const {spawnSync}=require('node:child_process');
  if(spawnSync('ffmpeg',['-version']).error)return t.skip('FFmpeg unavailable');
  const virtual=(cmd,args,opts)=>spawn(cmd,['-nostdin','-loglevel','error','-f','lavfi',
    '-i','color=size=640x480:rate=5','-threads','1',...args.slice(args.indexOf('-an'))],opts);
  const stats=await Promise.all(configs.map(c=>probe(c,virtual)));
  assert.equal(stats.length,3);
});
test('ideal 100 degree diagonal lens sees the full scoring circle from every planned mount',()=>{
  const Dart=require('./core');
  const f=Math.hypot(640,360)/Math.tan(50*Math.PI/180);
  const settings=cameras({DART_DEVICES:'/dev/a,/dev/b,/dev/c'});
  const ring=new Ring(settings);
  const marks=[60,180,300].map((angle,i)=>{
    // Tangential horizontal axis and 45 degrees inward from board normal.
    const [u,v]=Dart.polar(1,angle);
    const project=([x,y])=>{
      const t=(-v*x+u*y)/25.4,r=(x*u+y*v)/25.4;
      const z=(10.25-r+8)/Math.SQRT2;
      return [640+f*t/z,360+f*(10.25-r-8)/(Math.SQRT2*z)];
    };
    const taps=[0,90,180,270].map(a=>project(Dart.polar(170,a)));
    const transform=Dart.calibrate(taps);
    for(let j=0;j<360;j++){
      const mm=Dart.polar(170,j);
      const [x,y]=project(mm);
      assert.ok(x>=0&&x<1280&&y>=0&&y<720);
      const [tx,ty]=transform.toBoard([x,y]);
      assert.ok(Math.hypot(tx-mm[0],ty-mm[1])<0.01);
    }
    ring.ingest(i,new Uint8Array(1280*720));
    return taps;
  });
  ring.handle({action:'arm',marks});assert.equal(ring.armed,true);
});
test('downloadable practice app matches the current UI and starts without a server',async()=>{
  const fs=require('node:fs'),vm=require('node:vm');
  const html=fs.readFileSync(__dirname+'/DartCam-Practice.html','utf8');
  assert.equal(html,require('./build-practice')());
  const doc={},ctx=new Proxy({},{get:()=>()=>{}});
  for(const [,id] of html.matchAll(/id="([^"]+)"/g))doc[id]={
    children:[],classList:{toggle(){},remove(){}},add(){},getContext(){return ctx;},
    getBoundingClientRect(){return {top:0,left:0,width:400,height:400};}
  };
  let download;
  const anchor={addEventListener:(e,f)=>{download=f;}};
  const document={getElementById:id=>doc[id],querySelector:s=>s==='main'?doc.setup:anchor};
  vm.runInNewContext(html.split('<script>')[1].split('</script>')[0],{
    URL,Blob,document,Option:class{},setTimeout:()=>{},AbortSignal,confirm:()=>true
  });
  const wait=()=>new Promise(r=>setImmediate(r));
  await wait();assert.equal(doc.setup.hidden,true);
  doc.target.value='40';doc.players.value='1';doc.restart.onclick();await wait();
  doc.pad.onclick({clientX:200,clientY:34});await wait();
  assert.equal(doc.points.textContent,'Out');
  download();assert.match(anchor.href,/^blob:/);URL.revokeObjectURL(anchor.href);
  await doc.undo.onclick();assert.equal(doc.points.textContent,'40');
});
