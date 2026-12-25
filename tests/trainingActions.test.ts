import { describe, expect, it } from 'vitest';
import { resolveTurn, training } from '../src/battle/turn';

describe('연습전 행동별 연출', () => {
  it('선공과 반격의 상태를 각각 보존한다', () => {
    const battle = training();
    const { actions, next } = resolveTurn(battle, 52, 98);
    expect(actions.map(a => [a.side, a.moveId])).toEqual([['enemy', 98], ['player', 52]]);
    expect(actions[0]!.enemy.hp).toBe(battle.enemy.hp);
    expect(actions[0]!.player.hp).toBeLessThan(battle.player.hp);
    expect(actions[1]!.enemy.hp).toBeLessThan(battle.enemy.hp);
    expect(actions[1]!.enemy.hp).toBe(next.enemy.hp);
  });

  it('변화 기술은 피격이나 빗나감으로 표시하지 않는다', () => {
    const { actions } = resolveTurn(training(), 43, 336);
    expect(actions).toHaveLength(2);
    expect(actions.every(a => !a.missed && !a.hit)).toBe(true);
    expect(actions[1]!.enemy.attackStage).toBe(1);
    expect(actions[1]!.enemy.defenseStage).toBe(-1);
  });

  it('쓰러진 상대의 반격은 재생하지 않는다', () => {
    const battle = training();
    battle.enemy.hp = 1;
    battle.player.speed = battle.enemy.speed + 1;
    expect(resolveTurn(battle, 52, 129).actions.map(a => a.moveId)).toEqual([52]);
  });
});
