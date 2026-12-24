// Generate the self-contained, manual-only practice page from the Pi UI.
// Run after changing the listed modules or the Pi client. No network required.
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
function build(){
  const modules=['core','game','practice','weights','pi-engine'].map(name=>
    "modules['./"+name+"']=(()=>{const module={};\n"+read(name+'.js')+"\nreturn module.exports;})();"
  ).join('\n');
  const script=`(()=>{
  const modules={}, require=id=>modules[id];
  ${modules}
  const Dart=require('./core');
  const {Station,options}=require('./pi-engine');
  const station=new Station(options({}));
  const snapshot=()=>({...station.state(),manual:true});
  const fetch=async(route,options)=>{
    if(route==='score')return {ok:true,json:snapshot};
    if(route!=='action')throw Error('Camera views require a Pi.');
    const result=station.handle(JSON.parse(options.body));
    return {ok:true,json:()=>({...result,state:snapshot()})};
  };
  const download=document.querySelector('a[download]');
  download.addEventListener('click',()=>{
    const url=URL.createObjectURL(new Blob([station.game.csv()],{type:'text/csv'}));
    download.href=url;
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  });
  ${read('view.js')}
  ${read('pi-client.js')}
  })();`;
  return read('pi.html').replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
    .replace(/<script src="view.js">[\s\S]*?<\/body>/,()=>'<script>'+script+'</script></body>');
}
if(require.main===module)fs.writeFileSync(path.join(__dirname,'..','DartCam-Practice.html'),build());
module.exports=build;
