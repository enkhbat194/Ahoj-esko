// Pure PCM conversion and signal statistics; no speech recognition or score.
export const SAMPLE_RATE = 16000;
export const MAX_SECONDS = 15;
export function toMono16k(channels, rate) {
  if (!Array.isArray(channels) || !channels.length || !Number.isFinite(rate) || rate < 8000 || rate > 192000) throw Error('Invalid audio format');
  const n = channels[0].length;
  if (!n || n > rate * MAX_SECONDS || channels.some(c => !(c instanceof Float32Array) || c.length !== n)) throw Error('Invalid audio length');
  const out = new Float32Array(Math.floor(n * SAMPLE_RATE / rate));
  const ratio = rate / SAMPLE_RATE;
  for (let i=0; i<out.length; i++) {
    // Integrate source sample intervals, including fractional boundaries.
    const a=i*ratio, b=Math.min(n,(i+1)*ratio); let sum=0;
    for (let j=Math.floor(a);j<Math.ceil(b);j++) {
      let v=0; for(const c of channels) {if(!Number.isFinite(c[j]))throw Error('Invalid PCM'); v+=c[j]}
      sum+=Math.max(-1,Math.min(1,v/channels.length))*Math.max(0,Math.min(b,j+1)-Math.max(a,j));
    }
    out[i]=sum/(b-a);
  }
  return out;
}
export function signalStats(pcm) {
  if (!(pcm instanceof Float32Array) || !pcm.length || pcm.length>SAMPLE_RATE*MAX_SECONDS) throw Error('Invalid PCM');
  let sum=0,peak=0;
  for(const v of pcm){if(!Number.isFinite(v))throw Error('Invalid PCM');sum+=v*v;peak=Math.max(peak,Math.abs(v))}
  const rms=Math.sqrt(sum/pcm.length);
  return {seconds:pcm.length/SAMPLE_RATE,peak,rms,dbfs:20*Math.log10(Math.max(rms,1e-8)),silent:peak<1e-5};
}
export function transcriptMatch(expected, observed) {
  const norm=s=>String(s??'').normalize('NFC').toLocaleLowerCase('cs-CZ').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const a=norm(expected),b=norm(observed);
  return {status:!b?'no-transcript':!a?'transcript-only':a===b?'text-match':'text-mismatch',expected:a,observed:b,pronunciation:'unassessed'};
}
