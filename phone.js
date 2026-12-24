let latest;
$('controls').hidden=true;
bind(async action=>{
  if(!latest) return;
  try {
    const r=await fetch('action',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({rev:latest.rev,action})});
    if(!r.ok) $('status').textContent='Refresh score';
  }catch{$('status').textContent='Offline';}
});
async function sync(){
  try{
    const response=await fetch('score',{cache:'no-store',signal:AbortSignal.timeout(3500)});
    const {live,state}=await response.json();
    if(!live || !state)throw Error();
    latest=state;
    $('status').textContent=state.demo?'Demo • connected':'Live • Wi-Fi';
    $('controls').hidden=!state.control;
    display(state);
  }catch{
    latest=null;$('controls').hidden=true;$('status').textContent='Disconnected';
    $('notice').textContent='Scores may be stale. Check sharing or rescan the QR code.';
  }
  setTimeout(sync,450);
}
sync();