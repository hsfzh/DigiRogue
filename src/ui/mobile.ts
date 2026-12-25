function mobile(){
  return matchMedia('(pointer: coarse)').matches || matchMedia('(hover: none) and (any-pointer: coarse)').matches;
}

function installed(){
  return matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches ||
    (navigator as Navigator & {standalone?:boolean}).standalone===true;
}

// 게임 안에서는 같은 주소에 한 단계만 두고, 실제 이동은 현재 화면이 결정한다.
export function installGameBack(signal:AbortSignal,back:()=>void){
  if(!installed()&&!mobile())return ()=>{};
  let active=false;
  const marked=()=>history.state?.digilogBack===true;
  function arm(){
    if(!active||marked())return;
    try{history.pushState({...history.state,digilogBack:true},'');}
    catch{/* 방문 기록을 지원하지 않는 환경에서는 화면 버튼을 사용한다. */}
  }
  window.addEventListener('popstate',()=>{
    if(!active||marked())return;
    back();
    arm();
  },{signal});
  return (inside:boolean)=>{
    active=inside;
    if(active)arm();
    else if(marked())history.back();
  };
}

async function landscape(){
  const orientation=screen.orientation as (ScreenOrientation & {lock?:(mode:'landscape')=>Promise<void>})|undefined;
  try{await orientation?.lock?.('landscape');}
  catch{/* 방향 잠금이 지원되지 않으면 세로 화면용 CSS를 유지한다. */}
}

// 사용자 입력 직후 호출한다. 인증이나 저장소 조회가 끝날 때까지 기다리지 않는다.
export async function enterMobileGame(){
  if(!mobile())return;
  await landscape();
}

export function installDisplay(signal:AbortSignal){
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
