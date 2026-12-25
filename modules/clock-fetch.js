// Bounded JSON read incl. response parsing. Parent aborts (exam or page exit)
// stop both the request and its consumer, even if a response stalls.
export async function readClockJSON(url,{signal,timeoutMs=8000,fetcher=fetch,cache}={}){
 const controller=new AbortController();
 let timer, listener;
 try{
  const deadline=new Promise((_,reject)=>{
   listener=()=>{controller.abort();reject(Error('clock request cancelled'));};
   if(signal?.aborted){listener();return;}
   signal?.addEventListener('abort',listener,{once:true});
   timer=setTimeout(()=>{controller.abort();reject(Error('clock request timed out'));},timeoutMs);
  });
  const data=Promise.resolve().then(async()=>{
   if(controller.signal.aborted)throw Error('clock request cancelled');
   const response=await fetcher(url,{credentials:'same-origin',redirect:'error',signal:controller.signal,...(cache?{cache}:{})});
   if(!response.ok)throw Error('could not load clock content');
   return response.json();
  });
  return await Promise.race([deadline,data]);
 }finally{
  clearTimeout(timer);signal?.removeEventListener('abort',listener);
 }
}
