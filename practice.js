// Pi session. Derive drill progress from the editable throws so corrections
// and undo use the exact same rules as a first-time score.
const Game=require('./game');
const finishes={
  '40':'D20',
  '61':'T15 + D8',
  '81':'T19 + D12',
  '121':'T20 + T11 + D14',
  '170':'T20 + T20 + Bull'
};
class Session extends Game {
  constructor(target=0,players=1,drill=''){
    if(![0,301,501].includes(target)||![1,2].includes(players)||
      typeof drill!=='string'||(!['','clock','doubles','trebles'].includes(drill)&&!Object.hasOwn(finishes,drill)))
      throw Error('Choose a game or drill.');
    super(drill?0:target,drill?1:players);
    this.drill=drill;
  }
  progress(){
    const id=this.drill;
    if(!id)return null;
    const visits=[...this.history.map(v=>v.throws),this.turn];
    const all=visits.flat();
    let hits=0;
    if(id==='clock'){
      for(const h of all)if(hits<20?Number(h.label.slice(1))===hits+1:
        ['Bull','Outer bull'].includes(h.label))hits++;
      return {name:'Around the clock',aim:hits>=21?'Done':hits===20?'Bull':String(hits+1),
        hint:'Any bed of 1 through 20, then either bull.',done:hits>=21,
        stats:hits+' / 21 targets · '+all.length+' darts'};
    }
    if(id==='doubles'||id==='trebles'){
      const doubles=id==='doubles',limit=doubles?60:30;
      const goal=i=>doubles?'D'+(1+Math.floor(i/3)):'T20';
      all.forEach((h,i)=>{if(h.label===goal(i))hits++;});
      return {name:doubles?'Doubles ladder':'Treble 20 sprint',
        aim:all.length>=limit?'Done':goal(all.length),done:all.length>=limit,
        hint:doubles?'Throw three at each double, D1 through D20.':'Hit as many treble 20s as possible in 30 darts.',
        stats:hits+' hits · '+all.length+' / '+limit+' darts'};
    }
    let left=Number(id),bust=false;
    for(const h of this.turn){
      left-=h.points;
      if(left<2&&!(left===0&&(h.label.startsWith('D')||h.label==='Bull'))){bust=true;break;}
    }
    const done=!bust&&left===0,stop=bust||this.turn.length===3;
    return {name:id+' checkout',aim:done?'Out':stop?'Retry':String(left),done,bust,
      hint:done?'Double out. Start a new game to play again.':
        stop?'Clear the board and advance to retry from '+id+'.':
        this.turn.length?'Finish on a double or inner bull.':'One visit. Try '+finishes[id]+'.',
      stats:'Attempt '+visits.length+' · '+(bust?'Bust':this.turn.length+' / 3 darts')};
  }
  get visit(){
    const v=super.visit;
    if(this.drill){
      const d=this.progress();
      v.win=d.done;v.bust=!!d.bust;
    }
    return v;
  }
  snapshot(){return {...super.snapshot(),drill:this.progress()};}
  csv(){
    const rows=['game,player,visit,dart,bed,points,bust,win'];
    [...this.history,this.visit].forEach((v,i)=>v.throws.forEach((h,j)=>{
      rows.push([this.drill?'drill-'+this.drill:this.target||'practice',v.player+1,
        i+1,j+1,h.label,h.points,Number(v.bust),Number(v.win)].join(','));
    }));
    return rows.join('\r\n')+'\r\n';
  }
}
module.exports=Session;
