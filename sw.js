const CACHE='gastromapa-shell-v26';
const ASSETS=['./','./index.html','./src/style.css','./src/main.js','./manifest.webmanifest','./icons/gastromapa.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  e.respondWith((async()=>{
    const isPage=e.request.mode==='navigate';
    const cached=await caches.match(e.request);
    if(isPage){
      try{return await fetch(e.request,{cache:'no-store'});}
      catch{return cached||caches.match('./index.html');}
    }
    if(cached)return cached;
    try{
      const res=await fetch(e.request);
      if(res.ok && new URL(e.request.url).origin===self.location.origin){const copy=res.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}
      return res;
    }catch{return cached;}
  })());
});