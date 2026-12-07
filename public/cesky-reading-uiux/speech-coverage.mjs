// Tentative recognition can change; only finalized word positions survive repetitions.
const words=t=>String(t??'').normalize('NFC').toLocaleLowerCase('cs-CZ').match(/[\p{L}\p{N}]+/gu)??[];
export function matchPositions(a,heard){
 const b=words(heard);const d=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0));
 for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)d[i][j]=a[i]===b[j]?1+d[i+1][j+1]:Math.max(d[i+1][j],d[i][j+1]);
 const hits=[];let i=0,j=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){hits.push(i++);j++}else if(d[i+1][j]>=d[i][j+1])i++;else j++}return hits;
}
export function createSpeechCoverage(expected){
 const a=words(expected),confirmed=new Set(),seen=new Set();let attempts=0;
 const state=(p=[])=>({confirmed:[...confirmed].sort((a,b)=>a-b),visible:[...new Set([...confirmed,...p])].sort((a,b)=>a-b),total:a.length,attempts,complete:a.length>0&&confirmed.size===a.length});
 return {partial(t){return state(matchPositions(a,t))},final(t,id){if(id&&seen.has(id))return state();if(id)seen.add(id);for(const i of matchPositions(a,t))confirmed.add(i);if(words(t).length>=Math.max(1,Math.ceil(a.length*.7)))attempts++;return state()},snapshot(){return state()}};
}
