// Retire only the exact historical Whisper OPFS directory. Never clear origin storage.
export async function removeRetiredWhisper({storage=globalThis.navigator?.storage,preferences=globalThis.localStorage}={}){
 if(!storage?.getDirectory)return {removed:false,unsupported:true};
 try{
  const root=await storage.getDirectory();let removed=false;
  try{await root.removeEntry('ahoj-whisper-models-v1',{recursive:true});removed=true}catch(e){if(e.name!=='NotFoundError')throw e}
  try{preferences?.removeItem('ahoj-whisper-choice')}catch{}
  return {removed};
 }catch(e){return {removed:false,error:String(e?.message||e)}}
}
