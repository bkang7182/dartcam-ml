// Pure geometry and machine learning, shared by Node and the browser.
const Dart = (() => {
  const sectors = [20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
  const polar = (r, deg) => [r*Math.sin(deg*Math.PI/180), -r*Math.cos(deg*Math.PI/180)];
  const anchors = [0,90,180,270].map(a => polar(170,a));

  function score([x,y]) {
    const r = Math.hypot(x,y);
    const a = (Math.atan2(x,-y)*180/Math.PI + 369)%360;
    const n = sectors[Math.floor(a/18)];
    const wire = Math.min(...[6.35,15.9,99,107,162,170].map(k => Math.abs(r-k)),
      r>15.9 && r<=170 ? r*Math.sin(Math.min(a%18,18-a%18)*Math.PI/180) : Infinity);
    const mult = r>=162 ? 2 : r>=99 && r<=107 ? 3 : 1;
    const [label,points] = r>170 ? ['Miss',0] : r<=6.35 ? ['Bull',50] : r<=15.9 ?
      ['Outer bull',25] : [['','S','D','T'][mult]+n,n*mult];
    return {label,points,wire};
  }

  // Gauss-Jordan elimination with partial pivoting.
  function solve(rows) {
    const n = rows.length;
    for (let i=0;i<n;i++) {
      let m=i;
      for (let j=i+1;j<n;j++) if (Math.abs(rows[j][i])>Math.abs(rows[m][i])) m=j;
      [rows[m],rows[i]]=[rows[i],rows[m]];
      const p=rows[i][i];
      if (Math.abs(p)<1e-9) throw Error('Check marker positions and order.');
      for (let k=i;k<=n;k++) rows[i][k]/=p;
      for (let j=0;j<n;j++) if (i!==j) {
        const f=rows[j][i];
        for (let k=i;k<=n;k++) rows[j][k]-=f*rows[i][k];
      }
    }
    return rows.map(r=>r[n]);
  }

  function project(src,dst) {
    const h=solve(src.flatMap(([x,y],i)=>{
      const [u,v]=dst[i];
      return [[x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]];
    }));
    return ([x,y])=>{
      const d=h[6]*x+h[7]*y+1;
      return [(h[0]*x+h[1]*y+h[2])/d,(h[3]*x+h[4]*y+h[5])/d];
    };
  }

  function calibrate(p) {
    if (p.length!==4 || p.some(([x,y],i)=>{
      const [u,v]=p[(i+1)%4], [a,b]=p[(i+2)%4];
      return (u-x)*(b-v)-(v-y)*(a-u)<2500;
    })) throw Error('Use a larger, unmirrored board. Click 20, 6, 3, 11 clockwise.');
    return {toBoard:project(p,anchors),toCamera:project(anchors,p)};
  }

  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const sigmoid=z=>1/(1+Math.exp(-z));
  // Rows are [shape features, isTip, axial correction, lateral correction].
  // Personalization regularizes toward the starter model, even with few labels.
  function train(rows,prior) {
    if (!rows.length) return prior;
    const n=rows[0][0].length;
    const start=prior?.weights || Array(n).fill(0);
    let weights=start.slice();
    const gram=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?(prior?12:5):0));
    const rhs=[0,1].map(k=>gram.map((r,i)=>r[i]*(prior?.offset[k][i]||0)));
    for (const [x,y,du,dv] of rows) if (y) {
      for (let i=0;i<n;i++) {
        for (let j=0;j<n;j++) gram[i][j]+=x[i]*x[j];
        rhs[0][i]+=du*x[i]; rhs[1][i]+=dv*x[i];
      }
    }
    const offset=rhs.map(b=>solve(gram.map((r,i)=>[...r,b[i]])));
    for (let pass=0;pass<160;pass++) {
      const grad=weights.map((w,j)=>(start[j]-w)*(prior?2:1));
      for (const [x,y] of rows) {
        const err=y-sigmoid(dot(weights,x));
        for (let j=0;j<n;j++) grad[j]+=err*x[j];
      }
      weights=weights.map((w,j)=>w+grad[j]*0.65/(rows.length+4));
    }
    return {weights,offset};
  }

  function describe(ids,w,scale) {
    const pts=ids.map(i=>[i%w,Math.floor(i/w)]);
    const n=pts.length;
    let cx=0,cy=0,xx=0,yy=0,xy=0;
    for (const [x,y] of pts) { cx+=x; cy+=y; }
    cx/=n; cy/=n;
    for (const [x,y] of pts) { xx+=(x-cx)**2; yy+=(y-cy)**2; xy+=(x-cx)*(y-cy); }
    const a=Math.atan2(2*xy,xx-yy)/2, c=Math.cos(a),s=Math.sin(a);
    const rot=pts.map(([x,y])=>[(x-cx)*c+(y-cy)*s,(y-cy)*c-(x-cx)*s]).sort((a,b)=>a[0]-b[0]);
    const cut=Math.floor(n*0.002);
    const lo=rot[cut][0], hi=rot[n-1-cut][0], L=hi-lo;
    const rms=Math.sqrt(rot.reduce((b,p)=>b+p[1]**2,0)/n);
    if (L<scale*18 || L>scale*250 || rms>L*0.23) return [];
    return [1,-1].map(sign=>{
      const end=sign===1?lo:hi, bins=Array(6).fill(0);
      let num=0,sum=0;
      for (const [u,v] of rot) {
        const t=sign*(u-end)/L;
        bins[Math.max(0,Math.min(5,Math.floor(t*6)))]++;
        if (t<0.13) {num++;sum+=v;}
      }
      const v=sum/num;
      const base=[cx+end*c-v*s,cy+end*s+v*c];
      const features=[1,L/(100*scale),rms*10/L,n/(L*scale*10),...bins.map(b=>b*4/n)];
      return {features,base,axis:[sign*c,sign*s],scale};
    });
  }

  function detect(before,after,w,scale,model,threshold=32) {
    const size=before.length, h=size/w;
    let shift=0;
    for(let i=0;i<size;i+=16) shift+=after[i]-before[i];
    shift/=Math.ceil(size/16);
    const mask=new Uint8Array(size);
    let count=0;
    for(let i=0;i<size;i++) if(Math.abs(after[i]-before[i]-shift)>threshold) {
      mask[i]=1; count++;
    }
    if (count>size*0.075) return {blocked:true};
    if (count<20) return null;
    const gap=Math.max(2,Math.min(5,Math.round(2*scale)));
    const groups=[];
    for(let i=0;i<size;i++) if(mask[i]) {
      mask[i]=0;
      const ids=[i];
      for(let k=0;k<ids.length;k++){
        const x=ids[k]%w,y=Math.floor(ids[k]/w);
        for(let b=Math.max(0,y-gap);b<=Math.min(h-1,y+gap);b++)
          for(let j=b*w+Math.max(0,x-gap);j<=b*w+Math.min(w-1,x+gap);j++)
            if(mask[j]) {mask[j]=0;ids.push(j);}
      }
      if(ids.length>Math.max(20,18*scale*scale)) groups.push(ids);
    }
    const candidates=groups.sort((a,b)=>b.length-a.length).slice(0,4)
      .flatMap(g=>describe(g,w,scale)).map(item=>{
        const {features:x,base,axis:[c,s]}=item;
        const [du,dv]=model.offset.map(v=>Math.max(-10,Math.min(10,dot(v,x)))*scale);
        const point=[base[0]+du*c-dv*s,base[1]+du*s+dv*c];
        return {...item,point,p:sigmoid(dot(model.weights,x))};
      }).sort((a,b)=>b.p-a.p);
    if(!candidates.length) return null;
    const best=candidates[0];
    return {best,candidates,margin:best.p-candidates[1].p};
  }

  function annotate(candidates,point) {
    const d=candidates.map(({base,scale})=>point?Math.hypot(point[0]-base[0],point[1]-base[1])/scale:Infinity);
    const idx=d.indexOf(Math.min(...d));
    if(point && d[idx]>14) return [];
    return candidates.map(({features,axis:[c,s],base,scale},i)=>{
      if(!point || i!==idx) return [features,0,0,0];
      const x=(point[0]-base[0])/scale,y=(point[1]-base[1])/scale;
      return [features,1,x*c+y*s,y*c-x*s];
    });
  }

  function changed(a,b,threshold) {
    let count=0, shift=0;
    for(let i=0;i<a.length;i+=16)shift+=b[i]-a[i];
    shift/=Math.ceil(a.length/16);
    for(let i=0;i<a.length;i++) if(Math.abs(b[i]-a[i]-shift)>threshold) count++;
    return count;
  }

  // Require several quiet frames, then compare with the last accepted state.
  class Tracker {
    constructor(empty,w,scale,threshold=32) {
      Object.assign(this,{empty,w,scale,threshold});
      this.reset(empty);
    }
    reset(frame) { this.ref=this.prev=frame; this.quiet=0; this.seen=false; }
    step(frame,model,occupied) {
      const n=frame.length, t=this.threshold;
      const motion=changed(this.prev,frame,t);
      this.prev=frame;
      if(motion>Math.max(15,n*0.00024)) {this.quiet=0;this.seen=false;return;}
      if(++this.quiet<3 || this.seen && this.quiet%10!==0) return;
      this.seen=true;
      const delta=changed(this.ref,frame,t);
      if(occupied && changed(this.empty,frame,t)<Math.max(18,n*0.00012,delta*0.13) &&
          changed(this.empty,this.ref,t)>n*0.00015) {
        this.reset(this.empty=frame);
        return {clear:true};
      }
      if(delta<20) return;
      const result=detect(this.ref,frame,this.w,this.scale,model,t);
      if(result && !result.blocked) this.reset(frame);
      return result;
    }
  }
  function confident(r) {return Boolean(r?.best && r.best.p>=0.78 && r.margin>=0.45);}
  return {confident,score,polar,sectors,calibrate,train,detect,annotate,Tracker};
})();
if(typeof module!=='undefined') module.exports=Dart;
