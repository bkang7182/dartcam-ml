// A visit stays editable until the darts are pulled or Next is pressed.
class Game {
  constructor(target=0,players=1) {
    this.target=target;
    this.players=players;
    this.history=[];
    this.turn=[];
  }
  get player() { return this.history.length%this.players; }
  get scores() {
    const scores=Array(this.players).fill(this.target);
    for(const v of this.history) scores[v.player]=v.balance;
    return scores;
  }
  get visit() {
    const total=this.turn.reduce((s,t)=>s+t.points,0);
    const start=this.scores[this.player], left=start-total;
    const last=this.turn.at(-1)?.label;
    const win=this.target>0 && left===0 && (last==='Bull'||last?.startsWith('D'));
    const bust=this.target>0 && left<=1 && !win;
    return {player:this.player,total:bust?0:total,win,bust,
      balance:this.target?(bust?start:left):start+total,throws:this.turn.slice()};
  }
  get full() {return this.turn.length>=3||this.visit.bust||this.visit.win;}
  add(hit) {if(!this.full) this.turn.push(hit);}
  next() {
    if(!this.turn.length||this.visit.win) return;
    const visit=this.visit;
    visit.throws=visit.throws.map(({label,points})=>({label,points}));
    this.history.push(visit);
    this.turn=[];
  }
  snapshot() {
    const v=this.visit, scores=this.scores;
    scores[this.player]=v.balance;
    const visits=[...this.history,v].filter(a=>a.player===this.player);
    const count=visits.reduce((n,x)=>n+x.throws.length,0);
    return {target:this.target,player:this.player+1,scores,total:v.total,
      throws:this.turn.map(t=>t.label),win:v.win,bust:v.bust,
      average:count?(3*visits.reduce((s,x)=>s+x.total,0)/count).toFixed(1):'–',
      last:this.history.slice(-5).reverse().map(a=>'P'+(a.player+1)+'  ·  '+a.throws.map(t=>t.label).join('  ')+'  /  '+(a.bust?'Bust':a.total))};
  }
}
if(typeof module!=='undefined') module.exports=Game;
