function mobile(){
  return matchMedia('(pointer: coarse)').matches || matchMedia('(hover: none) and (any-pointer: coarse)').matches;
}

function installed(){
  return matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches ||
    (navigator as Navigator & {standalone?:boolean}).standalone===true;
}

async function landscape(){
  const orientation=screen.orientation as (ScreenOrientation & {lock?:(mode:'landscape')=>Promise<void>})|undefined;
  try{await orientation?.lock?.('landscape');}
  catch{/* 방향 잠금이 지원되지 않으면 세로 화면용 CSS를 유지한다. */}
}

// 사용자 입력 직후 호출한다. 인증이나 저장소 조회가 끝날 때까지 기다리지 않는다.
export async function enterMobileGame(){
  if(!mobile())return;
  if(!document.fullscreenElement&&!matchMedia('(display-mode: fullscreen)').matches){
    try{await document.documentElement.requestFullscreen?.({navigationUI:'hide'});}
    catch{/* 일부 브라우저는 설치 앱에서도 전체 화면 전환을 거부한다. */}
  }
  await landscape();
}

// 일부 전체 화면 브라우저는 카메라 영역을 뺀 너비만 웹 페이지에 제공한다.
// 한쪽이 잘린 가로 전체 화면에서만 기기 중심과 뷰포트 중심의 차이를 보정한다.
export function horizontalShift(width:number,height:number,screenWidth:number,screenHeight:number,angle:number){
  const gap=screenWidth-width;
  if(width<=height||Math.abs(screenHeight-height)>2||gap<=2||gap>screenWidth*.1)return 0;
  if(angle===90)return -gap/2;
  if(angle===270||angle===-90)return gap/2;
  return 0;
}

function alignDisplay(signal:AbortSignal){
  const root=document.documentElement;
  function align(){
    const full=mobile()&&(installed()||!!document.fullscreenElement);
    const shift=full?horizontalShift(innerWidth,innerHeight,screen.width,screen.height,
      screen.orientation?.angle??window.orientation):0;
    root.style.setProperty('--screen-shift',shift+'px');
  }
  align();
  window.addEventListener('resize',align,{signal});
  window.addEventListener('pageshow',align,{signal});
  window.visualViewport?.addEventListener('resize',align,{signal});
  screen.orientation?.addEventListener('change',align,{signal});
  document.addEventListener('fullscreenchange',align,{signal});
  document.addEventListener('visibilitychange',align,{signal});
  signal.addEventListener('abort',()=>root.style.removeProperty('--screen-shift'),{once:true});
}

export function installDisplay(signal:AbortSignal){
  alignDisplay(signal);
  if(import.meta.env.PROD&&'serviceWorker' in navigator){
    const root=new URL(import.meta.env.BASE_URL,location.href);
    void navigator.serviceWorker.register(new URL('sw.js',root),{scope:root.href})
      .catch(()=>{/* 일반 브라우저로 계속 실행한다. */});
  }
  function resume(){
    if(!document.hidden&&mobile()&&installed())void landscape();
  }
  resume();
  document.addEventListener('visibilitychange',resume,{signal});
}

// 전투 중에는 페이지를 새로고침하지 않는다. 시작 화면에서 새 빌드가 있으면 선택할 수 있다.
export function gameUpdate(signal:AbortSignal){
  const button=document.createElement('button');
  button.id='game-update';
  button.textContent='새 버전 적용';
  button.hidden=true;
  const entry=document.querySelector<HTMLScriptElement>('script[type="module"][src]');
  if(!import.meta.env.PROD||!entry)return button;
  const root=new URL(import.meta.env.BASE_URL,location.href);
  let lastCheck=0;
  async function check(){
    if(!button.isConnected||document.hidden||Date.now()-lastCheck<60000)return;
    lastCheck=Date.now();
    try{
      const response=await fetch(new URL('version.json',root),{cache:'no-store',signal});
      if(!response.ok)return;
      const {file}=await response.json();
      if(typeof file!=='string'||!/^assets\/index-[\w-]+\.js$/.test(file))return;
      button.hidden=new URL(file,root).href===entry!.src;
      button.onclick=()=>{
        const next=new URL(root);
        next.searchParams.set('v',file.slice(13,-3));
        location.replace(next.href);
      };
    }catch{/* 연결이 불안정해도 이미 열린 게임을 계속한다. */}
  }
  document.addEventListener('visibilitychange',check,{signal});
  window.addEventListener('pageshow',check,{signal});
  const poll=window.setInterval(check,60000);
  signal.addEventListener('abort',()=>window.clearInterval(poll),{once:true});
  queueMicrotask(check);
  return button;
}
