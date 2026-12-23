import { expect, it } from 'vitest';
import { canAct, inflict, residual, speed } from '../src/battle/status';
import { resolveTurn, training } from '../src/battle/turn';

const zero = () => 0;
const one = () => 1;

it('마비 스피드는 내림하고 0에서만 행동을 막는다', () => {
  const { player } = training();
  player.speed = 15;
  inflict(player, '마비', 100, zero);
  expect(speed(player)).toBe(7);
  expect(canAct(player, zero)).toBe(false);
  expect(canAct(player, one)).toBe(true);
});

it('잠듦으로 취소된 행동은 PP를 보존하고 깨어난 턴에 행동한다', () => {
  const state = training();
  inflict(state.player, '잠듦', 100, zero);
  const asleep = resolveTurn(state, 52, 336).next;
  expect(asleep.player.slots).toEqual(state.player.slots);
  const awake = resolveTurn(asleep, 52, 336).next;
  expect(awake.player.status).toBeNull();
  expect(awake.player.slots[0]!.pp).toBe(24);
});

it('얼음은 조기 해동 또는 세 번째 행동에 해제된다', () => {
  const { player } = training();
  inflict(player, '얼음', 100, zero);
  expect(canAct(player, zero)).toBe(true);
  inflict(player, '얼음', 100, zero);
  expect([canAct(player, one), canAct(player, one), canAct(player, one)]).toEqual([false,false,true]);
});

it('주요 상태는 한 칸이며 면역과 확률을 적용한다', () => {
  const { player } = training();
  expect(inflict(player, '화상', 100, zero)).toBe(false);
  expect(inflict(player, '마비', 10, () => 10)).toBe(false);
  expect(inflict(player, '마비', 10, () => 9)).toBe(true);
  expect(inflict(player, '독', 100, zero)).toBe(false);
});

it('맹독은 턴마다 최대 체력의 1/16씩 누적된다', () => {
  const { enemy } = training();
  enemy.hp = enemy.maxHp = 80;
  inflict(enemy, '맹독', 100, zero);
  expect([residual(enemy), residual(enemy), residual(enemy)]).toEqual([5, 10, 15]);
});

it('맹독을 쓰는 독 타입은 명중 검사를 건너뛴다', () => {
  const state = training();
  state.player.type = '독';
  state.player.slots = [{ id: 92, pp: 1 }];
  state.player.speed = 80;
  const { next } = resolveTurn(state, 92, 336);
  expect(next.enemy.status).toBe('맹독');
  expect(next.seed).toBe(state.seed);
});

it('전기 변화기 86번도 땅 타입에 무효다', () => {
  const state = training();
  state.player.slots = [{ id: 86, pp: 1 }];
  state.enemy.type = '땅';
  const { next } = resolveTurn(state, 86, 336);
  expect(next.enemy.status).toBeNull();
  expect(next.player.slots[0]!.pp).toBe(0);
});
