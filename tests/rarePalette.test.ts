import {expect,it} from 'vitest';
import {applyPalette} from '../src/content/rarePalette';
import colors from '../src/content/rareColors.json';
import data from '../data/game.json';

it('모든 종에 독립된 이로치 색상표가 있다',()=>{
  expect(Object.keys(colors).sort()).toEqual(data.species.map(s=>s.id).sort());
  expect(new Set(Object.values(colors).map(row=>row.join())).size).toBe(data.species.length);
  for(const [metal,...tones] of Object.values(colors)){
    expect(metal).toMatch(/^[a-f0-9]{6}$/);
    for(const tone of tones)expect(tone).toMatch(/^\d{1,3}:[a-f0-9]{6}$/);
  }
});
it('외곽선과 투명도, 하이라이트와 그림자의 순서를 유지한다',()=>{
  const pixels=new Uint8ClampedArray([0,0,0,255,12,16,24,255,180,80,4,0,255,255,255,255,120,90,0,127,255,202,0,255]);
  const other=pixels.slice();
  applyPalette(pixels,'agumon');
  expect(pixels.slice(0,16)).toEqual(other.slice(0,16));
  expect(pixels[19]).toBe(127);
  expect(pixels[18]).toBeLessThan(pixels[22]!);
  expect(pixels[22]).toBeGreaterThan(pixels[20]!);
  applyPalette(other,'guilmon');
  expect(other).not.toEqual(pixels);
});
