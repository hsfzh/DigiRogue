import {afterEach,expect,it,vi} from 'vitest';
import {enterMobileGame,installGameBack} from '../src/ui/mobile';
import {readFileSync} from 'node:fs';

afterEach(()=>vi.unstubAllGlobals());

it('설치 앱은 기본 시스템 바를 유지하는 독립 창에서 가로로 시작한다',()=>{
  const manifest=JSON.parse(readFileSync('public/manifest.webmanifest','utf8'));
  expect(manifest.display).toBe('standalone');
  expect(manifest.orientation).toBe('landscape');
});

it('모바일 시작 시 전체 화면 전환 없이 가로 방향만 요청한다',async()=>{
  const requestFullscreen=vi.fn(),lock=vi.fn();
  vi.stubGlobal('matchMedia',(query:string)=>({matches:query==='(pointer: coarse)'}));
  vi.stubGlobal('document',{documentElement:{requestFullscreen}});
  vi.stubGlobal('screen',{orientation:{lock}});
  await enterMobileGame();
  expect(requestFullscreen).not.toHaveBeenCalled();
  expect(lock).toHaveBeenCalledWith('landscape');
});

it('설치 앱에서 뒤로가기를 한 단계씩 처리하고 시작 화면에서는 시스템에 맡긴다',()=>{
  vi.stubGlobal('matchMedia',(query:string)=>({matches:query.includes('display-mode: standalone')}));
  const target=new EventTarget();
  vi.stubGlobal('window',target);
  vi.stubGlobal('CloseWatcher',undefined);
  const listeners=vi.spyOn(target,'addEventListener');
  const tap=()=> (listeners.mock.calls.find(([name])=>name==='click')![1] as EventListener)({isTrusted:true} as Event);
  const entries=[{session:1}];
  const back=vi.fn(()=>{
    if(entries.length>1)entries.pop();
    window.dispatchEvent(new Event('popstate'));
  });
  vi.stubGlobal('history',{
    get state(){return entries.at(-1);},
    pushState:(state:{session:number})=>entries.push(state),back
  });
  const controller=new AbortController();
  const cancel=vi.fn();
  const track=installGameBack(controller.signal,cancel);
  track(false);
  expect(entries).toHaveLength(1);
  track(true);track(true);
  expect(entries).toHaveLength(2);
  cancel.mockImplementationOnce(()=>track(true));
  back();
  expect(entries).toHaveLength(1);
  window.dispatchEvent(new Event('click'));
  expect(entries).toHaveLength(1);
  tap();tap();
  expect(entries).toHaveLength(2);
  back();
  expect(cancel).toHaveBeenCalledTimes(2);
  tap();
  expect(entries).toHaveLength(2);
  expect(history.state.session).toBe(1);
  track(false);
  expect(entries).toHaveLength(1);
  expect(cancel).toHaveBeenCalledTimes(2);
  track(true);
  cancel.mockImplementationOnce(()=>track(false));
  back();
  expect(entries).toHaveLength(1);
  controller.abort();
  back();
  expect(cancel).toHaveBeenCalledTimes(3);
});

it('설치 앱의 시스템 닫기 요청은 매번 한 번씩만 처리하고 시작 화면에서는 해제한다',()=>{
  vi.stubGlobal('matchMedia',()=>({matches:true}));
  vi.stubGlobal('window',new EventTarget());
  vi.stubGlobal('history',{state:null,pushState:vi.fn(),back:vi.fn()});
  const watchers:Watcher[]=[];
  class Watcher {
    onclose?:()=>void;
    destroy=vi.fn();
    constructor(){watchers.push(this);}
  }
  vi.stubGlobal('CloseWatcher',Watcher);
  const back=vi.fn();
  const track=installGameBack(new AbortController().signal,back);
  track(true);
  for(let i=0;i<5;i++){
    track(true);
    expect(watchers).toHaveLength(i+1);
    watchers[i]!.onclose!();
    expect(back).toHaveBeenCalledTimes(i+1);
  }
  track(false);
  expect(watchers[5]!.destroy).toHaveBeenCalledOnce();
});
