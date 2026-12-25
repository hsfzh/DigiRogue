import {expect,it} from 'vitest';
import {invertPalette} from '../src/content/rarePalette';

it('희귀 팔레트는 검은 외곽선과 투명도를 유지하고 나머지 색상만 반전한다',()=>{
  const pixels=new Uint8ClampedArray([0,0,0,255, 12,16,24,255, 255,145,30,255, 33,126,225,127, 180,80,4,0]);
  invertPalette(pixels);
  expect([...pixels]).toEqual([0,0,0,255, 12,16,24,255, 0,110,225,255, 222,129,30,127, 180,80,4,0]);
});
