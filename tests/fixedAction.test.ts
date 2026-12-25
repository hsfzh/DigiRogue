import {expect,it} from 'vitest';
import {choices,fixedAction,resolveTurn,training} from '../src/battle/turn';

it.each(['charge','forced'] as const)('%s 연속 행동은 남은 PP 없이도 이어진다',key=>{
  const b=training();
  const id=key==='charge'?76:200;
  b.player[key]=id;
  b.player.slots=[{id,pp:0}];
  b.enemy.slots=[{id:150,pp:5}];
  expect(choices(b.player,b)).toEqual([id]);
  const {next}=resolveTurn(b,fixedAction(b.player),150);
  expect(next.player.slots[0]!.pp).toBe(0);
  expect(next.player.last).toBe(id);
});
it('반동으로 한 턴 쉬고 다음 턴에 선택이 풀린다',()=>{
  const b=training();
  b.player.effects.recharge=1;
  b.enemy.slots=[{id:150,pp:5}];
  const {next}=resolveTurn(b,fixedAction(b.player),150);
  expect(next.player.slots).toEqual(b.player.slots);
  expect(next.enemy.slots[0]!.pp).toBe(4);
  expect(fixedAction(next.player)).toBe(0);
  expect(next.turn).toBe(2);
  expect(fixedAction({...next.player,slots:next.player.slots.slice(0,1)})).toBe(0);
});
