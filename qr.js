// Local QR for ASCII pairing URLs. Version 3, level L, byte mode, mask 0.
// No link or pairing secret is sent to an external QR service.
function qr(text) {
  if(text.length>53 || /[^ -~]/.test(text)) throw Error('Invalid pairing URL');
  const bits=[];
  function write(n,k){for(let i=k-1;i>=0;i--) bits.push(n>>i&1);}
  write(4,4); write(text.length,8);
  for(const c of text) write(c.charCodeAt(0),8);
  write(0,4);
  for(let j=0;bits.length<440;j++) write(j%2?17:236,8);
  const data=[];
  for(let i=0;i<440;i+=8) data.push(bits.slice(i,i+8).reduce((n,b)=>2*n+b));
  function mul(a,b){
    let v=0;
    while(b){if(b&1) v^=a;b>>=1;a=(a<<1)^((a&128)?285:0);}
    return v;
  }
  let poly=[1],root=1;
  for(let i=0;i<15;i++){
    const p=[...poly,0];
    poly.forEach((x,j)=>p[j+1]^=mul(x,root));
    poly=p;root=mul(root,2);
  }
  const rem=Array(15).fill(0);
  for(const byte of data){
    const f=byte^rem.shift();rem.push(0);
    for(let j=0;j<15;j++) rem[j]^=mul(f,poly[j+1]);
  }
  for(const byte of rem) write(byte,8);
  const N=29,m=Array.from({length:N},()=>Array(N).fill(null));
  for(let i=0;i<N;i++) m[i][6]=m[6][i]=1-i%2;
  for(const [x,y] of [[3,3],[25,3],[3,25],[22,22]]){
    const r=x===22?2:4;
    for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
      const d=Math.max(Math.abs(i),Math.abs(j));
      if(m[y+i] && x+j>=0 && x+j<N) m[y+i][x+j]=+(r===2?d!==1:d!==2&&d!==4);
    }
  }
  for(let i=0;i<15;i++){
    const b=0x77c4>>i&1;
    if(i<8)m[i<6?i:i+1][8]=b;
    else m[8][i===8?7:14-i]=b;
    if(i<8)m[8][28-i]=b;
    else m[14+i][8]=b;
  }
  m[21][8]=1;
  let pos=0,up=true;
  for(let right=28;right>0;right-=2){
    if(right===6)right--;
    for(let j=0;j<N;j++)for(let x=right;x>=right-1;x--){
      const y=up?28-j:j;
      if(m[y][x]===null) m[y][x]=(bits[pos++]||0)^+((x+y)%2===0);
    }
    up=!up;
  }
  return m;
}
if(typeof module!=='undefined') module.exports=qr;
