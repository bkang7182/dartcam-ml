const test=require('node:test');
const assert=require('node:assert/strict');
const D=require('../core'), model=require('../weights'), Game=require('../game');
const {sample,rng}=require('../tools/train');
const {makeServer,port}=require('../server');
const qr=require('../qr');
const fs=require('node:fs');
test('all wedge centers across all rings',()=>{
  const expected=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
  expected.forEach((n,i)=>{
    for(const [r,m] of [[38,1],[103,3],[135,1],[166,2],[180,0]])
      assert.equal(D.score(D.polar(r,18*i)).points,n*m);
  });
  assert.equal(D.score([0,0]).points,50);
  assert.equal(D.score([9,0]).points,25);
  assert.ok(D.score([0,99.2]).wire<2);
  assert.ok(D.score(D.polar(70,8.9)).wire<2);
});
test('projective correction on an oblique board',()=>{
  const p=([x,y])=>[(2*x+400)/(1+0.001*x),(y+300)/(1+0.001*x)];
  const t=D.calibrate([0,90,180,270].map(a=>p(D.polar(170,a))));
  for(const mm of [[0,0],[64,-105],[107,15],[-87,-24]]) {
    const out=t.toBoard(p(mm));
    assert.ok(Math.hypot(out[0]-mm[0],out[1]-mm[1])<1e-7);
  }
  assert.throws(()=>D.calibrate([[1,1],[2,2],[3,3],[4,4]]));
});
test('two player scoring, visit lock, bust, double and bull checkout',()=>{
  const g=new Game(50,2), add=(label,points)=>g.add({label,points});
  add('S20',20);add('T10',30);
  assert.ok(g.visit.bust);assert.equal(g.visit.balance,50);
  g.next();assert.equal(g.player,1);add('Bull',50);assert.ok(g.visit.win);
  g.next();assert.equal(g.player,1);
  g.turn=[];add('S10',10);add('D20',40);assert.ok(g.visit.win);
  const a=new Game();for(let i=0;i<4;i++)a.add({label:'T20',points:60});
  assert.equal(a.visit.total,180);a.next();assert.equal(a.snapshot().average,'180.0');
});
test('new stable dart counts once, removal resets, no change on exposure shift',()=>{
  const w=256,e=new Uint8Array(w*w).fill(80), f=e.slice();
  for(let x=40;x<=165;x++){
    const width=x<56?1:x<100?4:x<126?2:Math.min(16,x-122,167-x);
    for(let y=100-width;y<=100+width;y++)f[y*w+x]=235;
  }
  const tracker=new D.Tracker(e,w,1.3);
  let seen=0,cleared=0;
  for(let i=0;i<40;i++) {
    const r=tracker.step(f,model,seen>0);
    if(r?.best){seen++;assert.ok(D.confident(r));assert.ok(Math.abs(r.best.point[0]-40)<5);}
  }
  for(let i=0;i<20;i++)if(tracker.step(e,model,true)?.clear)cleared++;
  assert.equal(seen,1);assert.equal(cleared,1);
  for(let i=0;i<10;i++)assert.ok(!tracker.step(e.map(x=>x+45),model,false));
});
test('local labels update classifier and regression without mutating starter',()=>{
  const before=JSON.stringify(model), rand=rng(10);
  const {result,truth}=sample(rand,false,model);
  const rows=D.annotate(result.candidates,truth);
  assert.equal(rows.filter(r=>r[1]).length,1);
  const tuned=D.train(rows,model);
  assert.notDeepEqual(tuned.weights,model.weights);
  assert.notDeepEqual(tuned.offset,model.offset);
  assert.equal(JSON.stringify(model),before);
  assert.deepEqual(D.annotate(result.candidates,[999,999]),[]);
});
test('QR agrees with independent reference encoder for version 3-L, mask 0',()=>{
  const matrix=qr('http://192.168.1.20:8765/abcdef12345678901234/');
  assert.equal(require('node:crypto').createHash('sha256').update(JSON.stringify(matrix)).digest('hex'),
    '6706754b734c9c540f3734253e91b947110a70081e423f678c3a4d163d96d35e');
  assert.throws(()=>qr('x'.repeat(54)));
});
test('phone routes and opt-in controls via in-process request handler',async t=>{
  const os=require('node:os');
  t.mock.method(os,'networkInterfaces',()=>({wifi:[{family:'IPv4',address:'192.168.1.20'}]}));
  const handler=makeServer().listeners('request')[0];
  async function call(url,local=false,body){
    const host=(local?'127.0.0.1':'192.168.1.20')+':'+port;
    let status,output;
    await handler({url,method:body?'POST':'GET',socket:{remoteAddress:local?'127.0.0.1':'192.168.1.25'},
      headers:{host,origin:'http://'+host,'content-type':'application/json'},
      async *[Symbol.asyncIterator](){yield JSON.stringify(body);}},
      {writeHead(code){status=code;},end(s){output=s;}});
    return {status,output};
  }
  const base=new URL(JSON.parse((await call('/pair',true)).output)[0]).pathname;
  assert.equal((await call('/')).status,404);
  assert.equal((await call('/pair')).status,404);
  assert.equal((await call(base+'score')).status,404);
  const update={enabled:true,state:{rev:42,control:false}};
  await call('/sync',true,update);
  assert.equal((await call(base)).status,200);
  assert.equal((await call(base+'app.js')).status,404);
  assert.equal((await call(base+'score')).status,200);
  const cmd={rev:42,action:'D20'};
  assert.equal((await call(base+'action',false,cmd)).status,403);
  update.state.control=true;await call('/sync',true,update);
  assert.equal((await call(base+'action',false,cmd)).status,200);
  assert.equal((await call(base+'action',false,cmd)).status,403);
  assert.equal(JSON.parse((await call('/sync',true,update)).output).action,'D20');
  assert.equal(JSON.parse((await call('/sync',true,update)).output).action,null);
  await call('/sync',true,{...update,enabled:false});
  assert.equal((await call(base+'score')).status,404);
});
test('YouTube query filters for Creative Commons HD videos without downloading media',async()=>{
  const list=await require('../tools/youtube')('amateur darts','dummy',async url=>{
    const params=new URL(url).searchParams;
    assert.equal(params.get('videoLicense'),'creativeCommon');
    assert.equal(params.get('videoDefinition'),'high');
    return {ok:true,json:async()=>({items:[{id:{videoId:'example'},snippet:{title:'Practice',channelTitle:'Club'}}]})};
  });
  assert.equal(list[0].url,'https://www.youtube.com/watch?v=example');
});
test('all static DOM IDs and script paths exist',()=>{
  for(const page of ['index.html','phone.html']){
    const html=fs.readFileSync(page,'utf8');
    for(const [,file] of html.matchAll(/<script src="(.*?)"/g)){
      const code=fs.readFileSync(file,'utf8');new (require('node:vm').Script)(code);
      for(const [,id] of code.matchAll(/\$\('([^']+)'\)/g))assert.ok(html.includes('id="'+id+'"'),id);
    }
  }
});
