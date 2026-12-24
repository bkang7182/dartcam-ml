// In-memory self-test. Works without a camera or a listening socket.
const {Station,options,command,assembler}=require('../pi-engine');
const {handler}=require('../pi');
const fs=require('node:fs');
const config=options({DART_SIZE:'640x480'});
const marks=[[320,42],[518,240],[320,438],[122,240]];
const empty=new Uint8Array(640*480).fill(72);
function check(ok,name){if(!ok)throw Error(name);console.log('PASS',name);}
function dartFrame(x,y,base=empty){
  const f=base.slice();
  for(let i=0;i<=125;i++){
    const r=i<16?1:i<60?4:i<86?2:Math.min(16,i-82,127-i);
    for(let j=-r;j<=r;j++)f[(y+j)*640+x+i]=241;
  }
  return f;
}
async function run(){
  const frames=[],push=assembler(4,b=>frames.push(b));
  push(Uint8Array.of(1));push(Uint8Array.of(2,3,4,5,6,7,8));
  check(frames.length===2&&frames[0][3]===4&&frames[1][0]===5,'split pipe frames');
  check(command(options({DART_FORMAT:'mjpeg'})).includes('mjpeg'),'camera format');
  let saved;
  const e=new Station(config,{},s=>{saved=s;});
  const input=assembler(empty.length,f=>e.ingest(f));
  input(empty);e.handle({action:'arm',points:marks});
  let frame=empty;
  for(const [x,y] of [[320,120],[320,240],[127,240]]){
    frame=dartFrame(x,y,frame);
    for(let j=0;j<8;j++){input(frame.subarray(0,7000));input(frame.subarray(7000));}
  }
  check(e.state().review==='D11','wire review');
  e.handle({action:'accept'});
  check(e.state().total===132&&e.state().throws.join(',')==='T20,Bull,D11','three-dart visit');
  for(let j=0;j<8;j++)input(empty);
  check(e.state().total===0&&e.state().scores[0]===132,'automatic removal');
  e.handle({action:'review',value:true});
  for(let j=0;j<6;j++)input(dartFrame(320,120));
  e.handle({action:'tap',point:[320,120]});
  check(saved.labels.length>0,'tip labels');
  const fresh=new Station(config,saved);
  fresh.ingest(empty);
  check(!fresh.state().armed&&fresh.points.length===4,'safe restart');
  fresh.handle({action:'arm'});
  fresh.disconnect();
  check(!fresh.state().online&&!fresh.state().armed,'disconnect');
  e.handle({action:'new',target:301,players:2});e.handle({action:'T20'});
  check(e.state().scores[0]===241,'301 score');
  const fn=handler(e,'token');
  async function call(url,body,origin='http://pi.local:8765'){
    let status,data;await fn({url,method:body?'POST':'GET',headers:{host:'pi.local:8765',origin,'content-type':'application/json'},
      async *[Symbol.asyncIterator](){yield JSON.stringify(body);}},
      {setHeader(){},writeHead(code){status=code;},end(v){data=v;}});
    return {status,data};
  }
  check((await call('/still')).status===404&&(await call('/token/still')).data.length===640*480,'private camera still');
  const cmd={action:'D20',rev:e.rev};
  check((await call('/token/action',cmd,'http://other')).status===403,'foreign origin refused');
  check((await call('/token/action',cmd)).status===200&&(await call('/token/action',cmd)).status===409,'one action per revision');
  const html=fs.readFileSync(__dirname+'/../pi.html','utf8');
  const scripts=Array.from(html.matchAll(/<script src="(.*?)"/g),m=>fs.readFileSync(__dirname+'/../'+m[1],'utf8'));
  new Function(scripts.join('\n'));
  for(const [,id] of scripts.join('\n').matchAll(/\$\('([^']+)'\)/g))if(!html.includes('id="'+id+'"'))throw Error(id);
  check(scripts.length===3,'controller scripts and DOM');
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
module.exports=run;
