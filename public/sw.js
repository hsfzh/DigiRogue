// 게임 진입 페이지에만 적용한다. 로그인 콜백, 서버 기록, 애셋은 가로채지 않는다.
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||request.mode!=='navigate')return;
  const url=new URL(request.url);
  if(url.search||url.href!==self.registration.scope)return;
  event.respondWith(fetch(request,{cache:'no-cache'}).catch(()=>new Response(
    '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>디지로그</title><style>body{background:#0b1020;color:white;font:18px system-ui;text-align:center;margin:25vh auto}a{color:#95e7ff}</style>'+
    '<h1>디지로그</h1><p>인터넷 연결을 확인해 줘.</p><a href="./">다시 연결</a></html>',
    {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}
  )));
});
