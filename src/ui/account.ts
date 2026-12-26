import {GameSaves,cloudFor} from './cloudSaves';
import {readGuest} from './runStore';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// GitHub Pages와 로컬 실행에 공통으로 쓰는 공개 연결 값이다.
const projectUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || 'https://qlhddevrdinpsjlptpyt.supabase.co';
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  || 'sb_publishable_AZ4PLlTpNYH6yP_pvfg46Q_MAmm3h7s';

let client: SupabaseClient | undefined;

export function mountAccount(signal: AbortSignal,connect:(store:GameSaves,online:boolean,nickname?:string)=>void) {
  const panel=document.createElement('div');
  panel.className='title-account';
  const button=document.createElement('button');
  button.type='button';
  button.textContent='카카오로 로그인';
  button.disabled=true;
  const status=document.createElement('p');
  status.setAttribute('role','status');
  panel.append(button,status);
  const oauthReturn=new URL(location.href).searchParams.has('code');
  const markerKey=(id:string)=>'digirogue.choice.'+id;
  try {
    client ??=createClient(projectUrl,publishableKey,{auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true}});
  } catch {
    status.textContent='로그인 연결 실패 · 기기 저장만 가능';
    setTimeout(()=>connect(new GameSaves(null),false),0);
    return panel;
  }
  const supabase=client;
  const auth=supabase.auth;
  let current:string|null|undefined;
  status.textContent='로그인 상태 확인 중';
  // 만료된 세션의 갱신을 기다리지 않고 기존 계정의 기기 기록만 연다.
  if(!navigator.onLine&&!oauthReturn){
    try{
      const key='sb-'+new URL(projectUrl).hostname.split('.')[0]+'-auth-token';
      const user=JSON.parse(localStorage.getItem(key)??'null')?.user;
      if(user?.id&&localStorage.getItem(markerKey(user.id)+'.profile')){
        const id:string=user.id;
        current=id;
        button.textContent='로그아웃';
        status.textContent='';
        setTimeout(()=>{
          if(!signal.aborted)connect(new GameSaves(cloudFor(supabase,id),readGuest,localStorage,markerKey(id)),true,user.user_metadata?.name);
        },0);
      }
    }catch{/* 세션을 읽을 수 없으면 기본 로그인 확인을 사용한다. */}
  }
  const updateButton=()=>{button.disabled=!navigator.onLine||current===undefined;};
  window.addEventListener('online',updateButton,{signal});
  window.addEventListener('offline',updateButton,{signal});
  const {data:{subscription}}=auth.onAuthStateChange((event,session)=>{
    const id=session?.user.id??null;
    if(current!==undefined){
      if(event==='INITIAL_SESSION'&&!id&&!navigator.onLine)return;
      if(current!==id){
        if(current)try{localStorage.removeItem(markerKey(current));}catch{}
        // 계정이 바뀐 뒤에는 열려 있던 파티와 저장 대상이 섞이지 않게 한다.
        location.reload();
      }
      return;
    }
    if(event!=='INITIAL_SESSION')return;
    current=id;
    updateButton();
    button.textContent=id?'로그아웃':'카카오로 로그인';
    status.textContent='';
    setTimeout(()=>{
      if(signal.aborted)return;
      let marker:Storage|undefined;
      if(id)try{
        marker=localStorage;
        if(oauthReturn)marker.removeItem(markerKey(id));
      }catch{marker=undefined;}
      const meta=session?.user.user_metadata;
      const name=[meta?.full_name,meta?.name,meta?.preferred_username,meta?.nickname,meta?.user_name]
        .find(v=>typeof v==='string'&&v.trim());
      connect(id?new GameSaves(cloudFor(supabase,id),readGuest,marker,markerKey(id)):new GameSaves(null),!!id,name?.trim());
    },0);
  });
  signal.addEventListener('abort',()=>subscription.unsubscribe(),{once:true});
  void auth.initialize().then(({error})=>{
    if(error)status.textContent='카카오 로그인 실패 · 다시 시도해 줘.';
  }).catch(()=>{status.textContent='로그인 상태를 확인하지 못했어.';});
  button.onclick=async()=>{
    button.disabled=true;
    try{
      if(current){
        status.textContent='로그아웃 중';
        const {error}=await auth.signOut({scope:'local'});
        if(error)throw error;
      }else{
        status.textContent='카카오 로그인으로 이동 중';
        const redirectTo=new URL(import.meta.env.BASE_URL,location.href).href;
        const {data,error}=await auth.signInWithOAuth({
          provider:'kakao',
          // scopes는 기본값에 추가된다. 카카오에 보낼 scope를 지정해 이메일 요청을 제외한다.
          options:{redirectTo,skipBrowserRedirect:true,queryParams:{scope:'profile_nickname'}},
        });
        if(error||!data.url)throw error??new Error('카카오 로그인 주소 없음');
        location.assign(data.url);
      }
    }catch{
      status.textContent=current?'로그아웃 실패 · 다시 시도해 줘.':'로그인 실패 · 다시 시도해 줘.';
      button.disabled=false;
    }
  };
  return panel;
}
