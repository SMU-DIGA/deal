// INSTALL_FILES and BUILD_ID come from the actual Pages artifact.
const prefix='deal:'+self.registration.scope+':'
const version=prefix+BUILD_ID
const root=new URL(self.registration.scope)
const files=INSTALL_FILES.map(name=>new URL(name,root).href)
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(version).then(cache=>
    cache.addAll(files.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting()))
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()){
      if(key.startsWith(prefix)&&key!==version)await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  const request=event.request
  if(request.method!=='GET')return
  const url=new URL(request.url)
  if(url.origin!==root.origin)return
  // All HTML routes share the shell. Never put event URLs into Cache Storage.
  const file=url.pathname===root.pathname?new URL('index.html',root).href:url.origin+url.pathname
  if(!files.includes(file))return
  event.respondWith(caches.open(version).then(async cache=>
    (await cache.match(file))||fetch(request)))
})
