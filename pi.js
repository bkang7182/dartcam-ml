// Headless appliance. Only a paired browser can request a still or change scores.
const fs=require('node:fs');
const http=require('node:http');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const {spawn,spawnSync}=require('node:child_process');
const {Station,command,options,assembler}=require('./pi-engine');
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
      if(route==='score')return send(200,engine.state());
      if(route==='still'){
        const frame=engine.pending?.frame||engine.latest;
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
      return send(200,engine.handle(input));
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
  const ips=Object.values(os.networkInterfaces()).flat().filter(n=>!n.internal&&n.family==='IPv4'&&
    /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address));
  if(!ips.length)console.log('No private IPv4 address yet. Connect to Wi-Fi and run node pi.js --link again.');
  for(const {address} of ips){
    const url='http://'+address+':'+port+'/'+key+'/';
    console.log('Private controller • same trusted Wi-Fi only\n'+url);
    spawnSync('qrencode',['-t','ANSIUTF8',url],{stdio:'inherit'});
  }
}
function main(){
  const config=options();
  if(process.argv.includes('--check')){
    const args=command(config);
    args.splice(-1,0,'-frames:v','8');
    const n=config.width*config.height*8;
    const r=spawnSync('ffmpeg',args,{timeout:20000,maxBuffer:n+1024});
    if(r.status!==0||r.stdout?.length!==n){
      console.error(r.error||r.stderr?.toString()||'No camera. See PI.md.');
      process.exitCode=1;return;
    }
    console.log('Camera OK • 8 frames • '+config.width+'x'+config.height);
    return;
  }
  const key=readKey();
  if(process.argv.includes('--link'))return links(key);
  const saved=fs.existsSync(file('settings.json'))?JSON.parse(fs.readFileSync(file('settings.json'),'utf8')):{};
  const engine=new Station(config,saved,settings=>{
    fs.writeFileSync(file('settings.tmp'),JSON.stringify(settings),{mode:0o600});
    fs.renameSync(file('settings.tmp'),file('settings.json'));
  });
  const server=http.createServer(handler(engine,key));
  server.listen(port,'0.0.0.0',()=>{
    console.log('DartCam headless • '+config.device+' • '+config.width+'x'+config.height);
    if(!process.argv.includes('--service'))links(key);
    const stop=startCamera(config,engine);
    function close(){stop();server.close();server.closeAllConnections();}
    process.once('SIGINT',close);process.once('SIGTERM',close);
  });
}
if(require.main===module)main();
module.exports={handler,startCamera};
