import {expect,it} from 'vitest';
import {horizontalShift} from '../src/ui/mobile';

it('가로 화면 한쪽에서 제외된 폭의 절반만큼 반대쪽으로 이동한다',()=>{
  expect(horizontalShift(1229,591,1280,591,90)).toBe(-25.5);
  expect(horizontalShift(1229,591,1280,591,270)).toBe(25.5);
  expect(horizontalShift(1229,591,1280,591,-90)).toBe(25.5);
});
it('전체 폭을 쓰거나 세로 모드, 분할 창, 방향 미확인 상태이면 이동하지 않는다',()=>{
  expect(horizontalShift(1280,591,1280,591,90)).toBe(0);
  expect(horizontalShift(591,1229,591,1280,0)).toBe(0);
  expect(horizontalShift(830,591,1280,591,90)).toBe(0);
  expect(horizontalShift(1229,500,1280,591,90)).toBe(0);
  expect(horizontalShift(1229,591,1280,591,0)).toBe(0);
});
