const fs=require('node:fs');
const D=require('../core');
const w=256;
const blank={weights:Array(10).fill(0),offset:[Array(10).fill(0),Array(10).fill(0)]};
function rng(seed) {
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}

// Render the delta between two stable views. Sample contrast, occlusion,
// tip visibility, flight width, length, camera azimuth and clutter independently.
function sample(rand,negative,model) {
  const scale=0.9+rand()*0.75, len=(36+rand()*95)*scale;
  const a=rand()*2*Math.PI, c=Math.cos(a), s=Math.sin(a);
  const truth=[128-c*len/2,128-s*len/2];
  const before=new Uint8Array(w*w).fill(127),after=before.slice();
  const hidden=rand()**3*0.065, tail=0.59+rand()*0.23;
  const spread=3+rand()*16, barrel=2+rand()*2.5, drop=rand()*0.38;
  const clutter=1+9*rand(),kind=Math.floor(rand()*3);
  const radius=Math.min(126,Math.ceil(len/2+22*scale));
  for(let y=128-radius;y<128+radius;y++) for(let x=128-radius;x<128+radius;x++){
    const t=((x-128)*c+(y-128)*s)/len+0.5;
    if(t<hidden || t>1) continue;
    const v=Math.abs((y-128)*c-(x-128)*s)/scale;
    const u=(t-tail)/(1-tail);
    const width=negative ? clutter*(kind===0?1:kind===1?Math.sin(t*Math.PI):0.2+rand()) :
      t<0.15?0.85:t<0.48?barrel:t<tail?1.55:1.6+spread*Math.min(1,u*2.3,(1-u)*3.1);
    if(v<=width && rand()>=drop) after[y*w+x]=rand()>0.5?220:35;
  }
  for(let i=0;i<70;i++) after[Math.floor(rand()*w*w)]=190;
  const result=D.detect(before,after,w,scale,model);
  return {result,truth,scale};
}

function fit(seed,n) {
  const rand=rng(seed), rows=[];
  for(let i=0;i<n;i++) {
    const negative=i%4===0;
    const {result,truth}=sample(rand,negative,blank);
    if(result?.best) rows.push(...D.annotate(result.candidates,negative?null:truth));
  }
  return D.train(rows);
}

function evaluate(seed,n,model) {
  const rand=rng(seed), distances=[];
  let accepted=0,correct=0,noiseAccepted=0;
  for(let i=0;i<n;i++) {
    const {result,truth,scale}=sample(rand,false,model);
    const [x,y]=D.polar(Math.sqrt(rand())*170,rand()*360);
    const neg=sample(rand,true,model).result;
    if (D.confident(neg)) noiseAccepted++;
    if(!D.confident(result)) continue;
    const [dx,dy]=result.best.point.map((v,j)=>(v-truth[j])/scale);
    const predicted=D.score([x+dx,y+dy]);
    if(predicted.wire<2) continue;
    accepted++;
    distances.push(Math.hypot(dx,dy));
    if(D.score([x,y]).label===predicted.label) correct++;
  }
  distances.sort((a,b)=>a-b);
  return {simulatedDarts:n,autoScored:accepted,correctAuto:correct,
    medianTipErrorMm:+distances[Math.floor(distances.length/2)].toFixed(2),
    simulatedClutter:n,clutterPassingShapeGate:noiseAccepted};
}

if(require.main===module) {
  const model=fit(7182,3200);
  fs.writeFileSync(require('node:path').join(__dirname,'..','weights.js'),'const starter = '+JSON.stringify(model)+';\nif(typeof module!=="undefined") module.exports=starter;\n');
  console.log(evaluate(123456,1000,model));
}
module.exports={fit,evaluate,sample,rng};
