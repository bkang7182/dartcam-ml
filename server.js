const http=require('node:http');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const port=8765;
const url='http://127.0.0.1:'+port;
function addresses(){
  return Object.values(os.networkInterfaces()).flat().filter(n=>n.family==='IPv4' && !n.internal &&
    /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address)).map(n=>n.address);
}
function makeServer(){
  const token=crypto.randomBytes(15).toString('base64url');
  const link='/'+token+'/';
  let state=null,updated=0,enabled=false,command=null;
  const assets=['index.html','style.css','app.js','weights.js','core.js','game.js','qr.js','view.js'];
  return http.createServer(async (req,res)=>{
    const send=(code,obj,type='application/json')=>{
      res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
        'Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'"});
      res.end(type==='application/json'?JSON.stringify(obj):obj);
    };
    const local=req.socket.remoteAddress==='127.0.0.1' && req.headers.host==='127.0.0.1:'+port;
    const remote=enabled && Date.now()-updated<15000 && req.url.startsWith(link);
    const name=local && !remote ? req.url.slice(1)||'index.html' : remote ? req.url.slice(link.length)||'phone.html' : '';
    const live=Date.now()-updated<4000;
    if(req.method==='GET'){
      if((local && !remote && assets.includes(name)) || (remote && ['phone.html','style.css','view.js','phone.js'].includes(name))){
        return send(200,fs.readFileSync(path.join(__dirname,name)),name.endsWith('js')?'text/javascript':name.endsWith('css')?'text/css':'text/html; charset=utf-8');
      }
      if(remote && name==='score')return send(200,{state,live});
      if(local && name==='pair')return send(200,addresses().map(ip=>'http://'+ip+':'+port+link));
      return send(404,{});
    }
    if(req.method!=='POST'||req.headers['content-type']!=='application/json' ||
       req.headers.origin!=='http://'+req.headers.host) return send(403,{});
    try{
      let s='';
      for await(const b of req){s+=b;if(s.length>8192)return send(413,{});}
      const body=JSON.parse(s);
      if(local && !remote && name==='sync'){
        state=body.state; updated=Date.now(); enabled=body.enabled===true;
        const action=enabled && live && command?.rev===state.rev ? command.action:null;
        command=null;
        return send(200,{action});
      }
      if(remote && name==='action' && live && state.control && body.rev===state.rev && !command &&
         typeof body.action==='string' && /^(accept|skip|miss|undo|next|Bull|Outer bull|[SDT]([1-9]|1[0-9]|20))$/.test(body.action)){
        command=body;return send(200,{});
      }
      return send(403,{});
    }catch{return send(400,{});}
  });
}
if(require.main===module) {
  const server=makeServer();
  server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Port 8765 busy. Close the other server first.':e.message);process.exitCode=1;});
  server.listen(port,'0.0.0.0',()=>{
    console.log('DartCam running at '+url+' • Keep this window open. Ctrl+C stops sharing.');
    if(process.argv.includes('--open') && process.platform==='win32')
      require('node:child_process').execFile('explorer.exe',[url],()=>{});
  });
}
module.exports={makeServer,port};
