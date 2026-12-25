import {expect,it} from 'vitest';
import {segmentDamage,phaseLimits} from '../src/battle/guardian';
import {training,resolveTurn} from '../src/battle/turn';

it.each([
  [2,200,99,99,1],[2,200,100,100,2],[2,200,299,100,2],[2,200,300,200,2],
  [3,300,299,100,2],[3,300,300,200,3],[3,300,499,200,3],[3,300,500,300,3],
  [3,220,219,20,2],[3,220,220,120,3],[3,220,420,220,3]
])('%i구간 HP %i에서 피해 %i의 관통 판정',(count,hp,raw,expected,phase)=>{
  const enemy={...training().enemy,hp,maxHp:100*count,guardianBar:{count,phase:1}};
  expect(segmentDamage(enemy,raw)).toBe(expected);
  expect(enemy.guardianBar.phase).toBe(phase);
});

it('구간 경계는 반올림하고 구간을 깬 후의 HP를 되돌리지 않는다',()=>{
  expect(phaseLimits(100,101)).toEqual([67,34]);
  const enemy={...training().enemy,hp:101,maxHp:101,guardianBar:{count:2,phase:1}};
  enemy.hp-=segmentDamage(enemy,80);
  expect(enemy.hp).toBe(51);
  enemy.hp-=segmentDamage(enemy,12);
  expect(enemy.hp).toBe(39);
});

it('연타는 첫 타로 구간을 깨고 다음 타가 남은 HP를 깎는다',()=>{
  const b=training();
  Object.assign(b.enemy,{type:'노말',boss:true,maxHp:300,hp:151,guardianBar:{count:2,phase:1},slots:[{id:150,pp:1}]});
  b.player.effects.lock=1;
  b.player.slots=[{id:24,pp:2}];
  const {actions,next}=resolveTurn(b,24,150);
  const hits=actions.find(a=>a.side==='player')!.strikes!;
  expect(hits[0]).toMatchObject({damage:1,hp:150});
  expect(hits[1]!.hp).toBeLessThan(150);
  expect(next.enemy.hp).toBe(hits.at(-1)!.hp);
});
