// Headless appliance. Only a paired browser can request a still or change scores.
const fs=require('node:fs');
const http=require('node:http');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const {spawn,spawnSync}=require('node:child_process');
const {Station,command,assembler}=require('./pi-engine');
const {Ring,cameras}=require('./ring');
const port=8765;
const dir=path.join(os.homedir(),'.dartcam');
const file=key=>path.join(dir,key);

function startCamera(config,engine,launch=spawn){
  let running=true,child,retry,watchdog;
  function connect(){
    const proc=child=launch('ffmpeg',command(config),{stdio:['ignore','pipe','pipe']});
    const arm=()=>{
      clearTimeout(watchdog);
      watchdog=setTimeout(()=>{engine.disconnect();proc.kill('SIGKILL');},12000);
    };
    arm();
    proc.stdout.on('data',assembler(config.width*config.height,frame=>{
      if(!running||proc!==child)return;
      arm();engine.ingest(frame);
    }));
    proc.stderr.on('data',b=>console.error(b.toString().trim()));
    proc.on('error',e=>console.error('Camera process:',e.message));
    proc.once('close',()=>{
      clearTimeout(watchdog);
      if(!running)return;
      engine.disconnect();
      console.error('Camera unavailable. Retrying in 5 seconds.');
      retry=setTimeout(connect,5000);
    });
  }
  connect();
  return ()=>{running=false;clearTimeout(retry);clearTimeout(watchdog);child?.kill('SIGKILL');};
}
function handler(engine,key){
  const base='/'+key+'/';
  const files=['pi.html','style.css','core.js','pi-client.js','view.js'];
  return async(req,res)=>{
    function send(code,data,type='application/json'){
      res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
        'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"});
      res.end(type==='application/json'?JSON.stringify(data):data);
    }
    if(!req.url.startsWith(base))return send(404,{error:'Use the private link shown on the Pi.'});
    const route=req.url.slice(base.length)||'pi.html';
    if(req.method==='GET'){
      if(files.includes(route))return send(200,fs.readFileSync(path.join(__dirname,route)),
        route.endsWith('js')?'text/javascript':route.endsWith('css')?'text/css':'text/html; charset=utf-8');
      if(route==='score')return send(200,{...engine.state(),manual:!!engine.manual});
      if(route==='session.csv'){
        res.setHeader('Content-Disposition','attachment; filename="dartcam.csv"');
        return send(200,engine.game.csv(),'text/csv;charset=utf-8');
      }
      if(/^still(?:-[012])?$/.test(route)){
        const index=Number(route.split('-')[1]||0);
        const frame=engine.frame?engine.frame(index):engine.pending?.frame||engine.latest;
        if(!frame)return send(503,{error:'No frame yet'});
        res.setHeader('X-Revision',String(engine.rev));
        return send(200,frame,'application/octet-stream');
      }
      return send(404,{});
    }
    if(req.method!=='POST'||route!=='action'||req.headers.origin!=='http://'+req.headers.host||
       req.headers['content-type']!=='application/json')return send(403,{});
    try{
      let data='';
      for await(const part of req){data+=part;if(data.length>2048)return send(413,{});}
      const input=JSON.parse(data);
      if(input.rev!==engine.rev)return send(409,{error:'Score changed. Check the latest visit.'});
      const result=engine.handle(input);
      result.state.manual=!!engine.manual;
      return send(200,result);
    }catch(e){
      return send(400,{error:e.code?'Cannot save settings. Check disk permissions.':e.message});
    }
  };
}
function readKey(){
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  if(!fs.existsSync(file('key')))fs.writeFileSync(file('key'),crypto.randomBytes(16).toString('hex'),{mode:0o600,flag:'wx'});
  const token=fs.readFileSync(file('key'),'utf8').trim();
  if(!/^[0-9a-f]{32}$/.test(token))throw Error('Invalid ~/.dartcam/key');
  return token;
}
function links(key){
  let interfaces={};
  try{interfaces=os.networkInterfaces();}catch{console.log("Network addresses unavailable. Use the local link on this computer.");}
  const ips=Object.values(interfaces).flat().filter(n=>!n.internal&&n.family==='IPv4'&&
    /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address));
  console.log('This computer • http://127.0.0.1:'+port+'/'+key+'/');
  if(!ips.length)console.log('No private IPv4 address yet. Connect to Wi-Fi and run node pi.js --link again.');
  for(const {address} of ips){
    const url='http://'+address+':'+port+'/'+key+'/';
    console.log('Private controller • same trusted Wi-Fi only\n'+url);
    spawnSync('qrencode',['-t','ANSIUTF8',url],{stdio:'inherit'});
  }
}
// Run all probes together: a sequential check can miss a saturated hub.
function probe(config,launch=spawn){
  return new Promise((resolve,reject)=>{
    const args=command(config);
    args.splice(-1,0,'-frames:v','12');
    const child=launch('ffmpeg',args,{stdio:['ignore','pipe','inherit']});
    const timer=setTimeout(()=>child.kill('SIGKILL'),20000);
    let bytes=0;
    child.stdout.on('data',b=>{bytes+=b.length;});
    child.on('error',reject);
    child.on('close',code=>{
      clearTimeout(timer);
      if(code!==0||bytes!==config.width*config.height*12)
        reject(Error('Capture failed on '+config.device+'. Check the node, MJPEG mode, power and bandwidth.'));
      else resolve(config.device+' • 12 frames OK');
    });
  });
}
async function main(){
  const manual=process.argv.includes('--practice');
  const configs=manual?cameras({}):cameras(),multi=configs.length===3;
  if(process.argv.includes('--check')){
    const stats=await Promise.allSettled(configs.map(c=>probe(c)));
    for(const result of stats)console.log(result.value||result.reason.message);
    if(stats.some(r=>r.status==='rejected'))process.exitCode=1;
    return;
  }
  const key=readKey();
  if(process.argv.includes('--link'))return links(key);
  const settings=multi?'ring.json':'settings.json';
  const saved=fs.existsSync(file(settings))?JSON.parse(fs.readFileSync(file(settings),'utf8')):{};
  function persist(data){
    fs.writeFileSync(file(settings+'.tmp'),JSON.stringify(data),{mode:0o600});
    fs.renameSync(file(settings+'.tmp'),file(settings));
  }
  const engine=multi?new Ring(configs,saved,persist):new Station(configs[0],saved,persist);
  engine.manual=manual;
  const server=http.createServer(handler(engine,key));
  server.listen(port,'0.0.0.0',()=>{
    console.log(manual?'DartCam • manual practice':'DartCam • '+configs.map(c=>c.device).join(' / '));
    if(!process.argv.includes('--service'))links(key);
    const stops=manual?[]:configs.map((cfg,i)=>startCamera(cfg,multi?{
      ingest:frame=>engine.ingest(i,frame),disconnect:()=>engine.disconnect(i)
    }:engine));
    function close(){stops.forEach(stop=>stop());server.close();server.closeAllConnections();}
    process.once('SIGINT',close);process.once('SIGTERM',close);
  });
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={handler,startCamera,probe};
