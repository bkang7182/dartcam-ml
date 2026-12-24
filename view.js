const $=id=>document.getElementById(id);
function display(v) {
  $('mode').textContent=v.target?v.target+' / Double out':'Practice';
  $('player').textContent='Player '+v.player;
  $('points').textContent=v.target?v.scores[v.player-1]:v.total;
  $('caption').textContent=v.win?'Game shot':v.bust?'Bust • turn reset':v.target?'Remaining':'Points this visit';
  $('metric').textContent=v.scores.length===2?'P1 / P2':v.target?'Left':'Total';
  $('total').textContent=v.scores.join(' / ');
  $('avg').textContent=v.average;$('visit').textContent=v.total;
  [...$('darts').children].forEach((el,i)=>{el.textContent=v.throws[i]||'–';});
  $('history').textContent=v.last.join('\n')||'No visits yet';
  $('notice').textContent=v.notice;
  $('review').hidden=!v.review;
  $('accept').textContent='Accept '+(v.review||'');
  $('notice').classList.toggle('warn',!!v.review);
  $('next').disabled=!!v.review||!v.throws.length||v.win;
  $('undo').disabled=!!v.review||!v.throws.length;
  for(const key of ['miss','enter','outer','bull']) $(key).disabled=v.full;
}
function bind(action){
  for(let n=20;n>0;n--) $('sector').add(new Option(n,n));
  for(const key of ['miss','undo','next','accept','skip']) $(key).onclick=()=>action(key);
  $('enter').onclick=()=>action($('mult').value+$('sector').value);
  $('bull').onclick=()=>action('Bull'); $('outer').onclick=()=>action('Outer bull');
}