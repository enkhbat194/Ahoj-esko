// Review counters are bounded evidence from one exercise attempt, not mastery scores.
export const REVIEW_KEYS=['objective','recognition','recall','pronunciation'];
export function cleanReview(r){
 const out={};for(const k of REVIEW_KEYS){const n=r?.[k];if(Number.isInteger(n)&&n>0)out[k]=Math.min(n,100)}return out;
}
export function reviewEvent(e){const review=cleanReview(e.review);return {id:e.id,status:e.status,...(Object.keys(review).length?{review}:{})}}
export function combineReview(a,b){const out={};for(const k of REVIEW_KEYS){const n=Math.max(a?.[k]||0,b?.[k]||0);if(n)out[k]=n}return out}
const quality=r=>r.events.filter(e=>['correct','recognized','recall-complete'].includes(e.status)).length;
export function mergeReviewProgress(a,b){
 if(!a||a.total!==b.total)return b;
 const best=b.events.length>a.events.length||(b.events.length===a.events.length&&quality(b)>quality(a))?b:a;
 const other=best===a?b:a, lookup=new Map(other.events.map(e=>[e.id,e]));
 let changed=false;const events=best.events.map(e=>{const review=combineReview(e.review,lookup.get(e.id)?.review);if(JSON.stringify(cleanReview(e.review))===JSON.stringify(review))return e;changed=true;return {...e,review}});
 return changed?{...best,events}:best;
}
