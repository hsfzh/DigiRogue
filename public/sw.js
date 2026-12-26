// build는 Vite 빌드 시 삽입한다. 로그인 콜백과 서버 API는 캐시하지 않는다.
const root=self.registration.scope;
const prefix='digirogue:'+root;
const name=prefix+build.version;
const url=file=>new URL(file,root).href;
const shell=new Set(build.shell.map(url));
let images;

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(name);
    await cache.addAll([...build.shell,build.sprites].map(file=>new Request(url(file),{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==name)await caches.delete(key);
    await self.clients.claim();
  })());
});

async function serve(request,file){
  const cache=await caches.open(name);
  if(request.mode==='navigate'){
    try{
      const response=await fetch(request,{cache:'no-cache',signal:AbortSignal.timeout(6000)});
      if(response.ok)return response;
    }catch{/* 설치한 버전으로 이어간다. */}
    return await cache.match(root)??Response.error();
  }
  if(shell.has(request.url))return await cache.match(request,{ignoreVary:true})??fetch(request);
  images??=cache.match(url(build.sprites)).then(response=>response?.json());
  const encoded=(await images)?.[file];
  if(!encoded)return fetch(request);
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  return new Response(bytes,{headers:{'Content-Type':'image/png'}});
}

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||!request.url.startsWith(root))return;
  const address=new URL(request.url);
  const file=address.pathname.slice(new URL(root).pathname.length);
  if(request.mode==='navigate'){
    if(file&&file!=='index.html'||[...address.searchParams.keys()].some(key=>key!=='v'))return;
  }else if(address.search||!shell.has(request.url)&&!/^assets\/(digimon|reference\/pokerogue-assets\/images)\/.*\.png$/.test(file))return;
  event.respondWith(serve(request,file));
});
