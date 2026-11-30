// Prak CV acoustic weights (MIT, Vaclav Hanzl) + experimental GOP.
// Source: vaclavhanzl/prak f1ced4a8ee09b073dc287913c6c3acb2ecb42bdf, half.pth blob 131c1fcf7a104f4a098a7fc7d66cf25878061744.
// Local only; no remote inference or calibrated pronunciation score.
export const LABELS=Array.from("?AEGHNOZabcdefghjklmnoprstuvyz|áéóúýčďňŘřšťŽž");
const SIL=LABELS.indexOf("|"),M=23,C=13,N=512;
const mel=f=>1127*Math.log1p(f/700);
const lo=mel(20),delta=(mel(8000)-lo)/24;
const bank=Array.from({length:M},(_,m)=>Float64Array.from({length:256},(_,k)=>Math.max(0,1-Math.abs((mel(k*16000/N)-lo)/delta-(m+1)))));
const dct=Array.from({length:C},(_,c)=>Float64Array.from({length:M},(_,m)=>Math.cos(Math.PI*c*(m+.5)/M)*Math.sqrt((c?2:1)/M)*(1+11*Math.sin(Math.PI*c/22))));
const win=Float64Array.from({length:400},(_,i)=>Math.pow(.5-.5*Math.cos(2*Math.PI*i/399),.85));
function fft(re,im){for(let i=1,j=0;i<N;i++){let bit=N>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
 for(let len=2;len<=N;len*=2){const a=-2*Math.PI/len;for(let s=0;s<N;s+=len){for(let j=0;j<len/2;j++){const k=s+j,l=k+len/2,wr=Math.cos(a*j),wi=Math.sin(a*j),r=re[l]*wr-im[l]*wi,v=re[l]*wi+im[l]*wr;re[l]=re[k]-r;im[l]=im[k]-v;re[k]+=r;im[k]+=v}}}}
export function mfcc(pcm){
 if(!(pcm instanceof Float32Array)||pcm.length<3280||pcm.length>240000)throw Error("Аудионы урт тохирохгүй.");
 let sum=0;for(const v of pcm){if(!Number.isFinite(v))throw Error("Invalid PCM");sum+=v*v}if(Math.sqrt(sum/pcm.length)<1e-4)throw Error("Дуу сонсогдсонгүй.");
 const result=[],re=new Float64Array(N),im=new Float64Array(N),power=new Float64Array(256);
 for(let start=0;start+400<=pcm.length;start+=160){
  let mean=0;for(let i=0;i<400;i++)mean+=pcm[start+i];mean/=400;
  re.fill(0);im.fill(0);
  for(let i=0;i<400;i++){const v=pcm[start+i]-mean,prev=pcm[start+Math.max(0,i-1)]-mean;re[i]=(v-.97*prev)*win[i]}
  fft(re,im);for(let k=0;k<256;k++)power[k]=re[k]*re[k]+im[k]*im[k];
  const fb=bank.map(b=>{let e=0;for(let k=0;k<256;k++)e+=b[k]*power[k];return Math.log(Math.max(e,1.1920928955078125e-7))});
  result.push(Float32Array.from(dct,c=>{let v=0;for(let k=0;k<M;k++)v+=c[k]*fb[k];return v}));
 }
 return result;
}
function avg(rows){const v=new Float64Array(C);for(const row of rows)for(let i=0;i<C;i++)v[i]+=row[i]/rows.length;return v}
export function modelFeatures(pcm){
 const frames=mfcc(pcm),n=frames.length;const mean=avg(frames)[0],low=frames.filter(f=>f[0]<mean),high=frames.filter(f=>f[0]>=mean);
 let groups=[];
 if(low.length&&high.length){const lm=avg(low)[0],hm=avg(high)[0];groups=[low.filter(f=>f[0]<lm),low.filter(f=>f[0]>=lm),high.filter(f=>f[0]<hm),high.filter(f=>f[0]>=hm)]}
 const fallback=groups.length!==4||groups.some(g=>!g.length);
 if(fallback){const sorted=[...frames].sort((a,b)=>a[0]-b[0]),q=Math.floor(n/4),r=n%4;let at=0;groups=Array.from({length:4},(_,i)=>{const len=q+(i<r?1:0),g=sorted.slice(at,at+len);at+=len;return g})}
 const sv=groups.map(avg);
 return {fallback,frames:frames.map((_,i)=>{const x=new Float32Array(299);for(let j=0;j<19;j++)x.set(frames[(i+j-9+n)%n],j*13);for(let j=0;j<4;j++)x.set(sv[j],(19+j)*13);return x})};
}
function half(x){const sign=x&32768?-1:1,e=(x>>10)&31,f=x&1023;return e===0?sign*f*2**-24:e===31?(f?NaN:sign*Infinity):sign*(1+f/1024)*2**(e-15)}
export function unpackWeights(buffer){if(buffer.byteLength!==109490)throw Error("Model size mismatch");const d=new DataView(buffer),layers=[];let at=0;for(const [input,output] of [[299,100],[100,100],[100,100],[100,45]]){const take=n=>Float32Array.from({length:n},()=>{const x=half(d.getUint16(at,true));at+=2;return x});layers.push({input,output,w:take(input*output),b:take(output)})}if(at!==buffer.byteLength)throw Error("Invalid weights");return layers}
export function logitsFor(frames,layers){return frames.map(x=>{for(let k=0;k<layers.length;k++){const l=layers[k],z=new Float32Array(l.output);for(let i=0;i<l.output;i++){let sum=l.b[i];for(let j=0;j<l.input;j++)sum+=l.w[i*l.input+j]*x[j];z[i]=k<layers.length-1?Math.max(0,sum):sum}x=z}return x})}
export function logSoftmax(z){const m=Math.max(...z),s=m+Math.log(z.reduce((a,b)=>a+Math.exp(b-m),0));return Float64Array.from(z,v=>v-s)}
export function align(lp,phones){
 const target=Array.from(phones);if(!target.length||target.some(p=>p==="|"||!LABELS.includes(p)))throw Error("Авиа баталгаажаагүй.");
 const states=[SIL,...target.flatMap(p=>[LABELS.indexOf(p),LABELS.indexOf(p)]),SIL],n=states.length,F=lp.length;
 if(F<n)throw Error("Хэт богино бичлэг.");
 let dp=new Float64Array(n).fill(-Infinity);dp[0]=lp[0][SIL];const back=[];
 for(let t=1;t<F;t++){const cur=new Float64Array(n),b=new Uint8Array(n);for(let i=0;i<n;i++){const a=i?dp[i-1]:-Infinity;b[i]=a>dp[i]?1:0;cur[i]=Math.max(a,dp[i])+lp[t][states[i]]}dp=cur;back[t]=b}
 if(!Number.isFinite(dp[n-1]))throw Error("Авиа тулгах боломжгүй.");
 const path=new Int32Array(F);let ix=n-1;for(let t=F-1;t>=0;t--){path[t]=ix;if(t&&back[t][ix])ix--}
 const result=target.map((p,i)=>{const frames=[];for(let t=0;t<F;t++)if(path[t]===1+2*i||path[t]===2+2*i)frames.push(t);const idx=LABELS.indexOf(p),means=LABELS.map((_,j)=>frames.reduce((s,t)=>s+lp[t][j],0)/frames.length);let alt=-1;for(let j=0;j<means.length;j++)if(j!==idx&&(alt<0||means[j]>means[alt]))alt=j;return {phone:p,alternative:LABELS[alt],margin:means[idx]-means[alt],posterior:frames.reduce((s,t)=>s+Math.exp(lp[t][idx]),0)/frames.length,start:frames[0]*.01,duration:frames.length*.01}});
 return {pathMean:dp[n-1]/F,phones:result};
}
export function analyze(pcm,weights,phones){const f=modelFeatures(pcm),lp=logitsFor(f.frames,weights).map(logSoftmax);return {...align(lp,phones),speakerFallback:f.fallback}}
