import {afterEach,expect,it,vi} from 'vitest';
import {enterMobileGame} from '../src/ui/mobile';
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
