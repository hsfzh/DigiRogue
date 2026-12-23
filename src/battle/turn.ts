import { effectiveness, move, species, statsAt, type Stats } from '../content/catalog';
import { damage, firstSide, hits, stage, type Fighter } from './rules';

import { ailments, canAct, inflict, residual, speed } from './status';

export interface Action {
  side: 'player' | 'enemy';
  hit: boolean;
}

export interface Battle {
  player: Fighter;
  enemy: Fighter;
  seed: number;
  turn: number;
  result: '진행' | '승리' | '패배';
}

export function fighter(id: string, level: number, iv: Stats): Fighter {
  const row = species(id);
  const stats = statsAt(row.base, iv, level);
  const slots = row.learn.filter(skill => skill.level <= level).slice(-4)
    .map(({ id }) => ({ id, pp: move(id).pp }));
  return { ...stats, maxHp: stats.hp, name: row.name, attribute: row.attribute,
    type: row.type, level, slots, attackStage: 0, defenseStage: 0, status: null, counter: 0 };
}

export function training(): Battle {
  const iv = { hp: 20, attack: 20, defense: 20, spAttack: 20, spDefense: 20, speed: 20 };
  return { player: fighter('agumon', 5, iv), enemy: fighter('bokomon', 5, iv),
    turn: 1, seed: 2029, result: '진행' };
}

export function choices(actor: Fighter) {
  const ids = actor.slots.filter(slot => slot.id !== 165 && slot.pp > 0).map(slot => slot.id);
  return ids.length ? ids : [165];
}

// 연습전에서 구현한 기술만 허용한다. 미구현 효과를 일반 피해로 처리하지 않는다.
const supported = new Set([10, 14, 33, 39, 43, 45, 52, 53, 55, 58, 77, 85, 86, 92, 95, 98, 126, 129, 165, 336]);

export function chooseEnemy({ player, enemy }: Battle) {
  const ids = choices(enemy);
  function score(id: number) {
    const skill = move(id);
    if (skill.category === '변화') return 0;
    const range = damage(enemy, player, skill, 85) + damage(enemy, player, skill, 100);
    return range ? range / 2 * (skill.accuracy < 0 ? 1 : skill.accuracy / 100) : -1;
  }
  return ids.reduce((best, id) => score(id) > score(best) ? id : best);
}

export function resolveTurn(state: Battle, playerId: number, enemyId = chooseEnemy(state)) {
  if (state.result !== '진행') throw new Error('이미 종료된 전투');
  for (const [actor, id] of [[state.player, playerId], [state.enemy, enemyId]] as const) {
    if (!supported.has(id) || !choices(actor).includes(id)) throw new Error('사용할 수 없는 기술');
  }
  const next = structuredClone(state);
  const log: string[] = [];
  const actions: Action[] = [];
  // 시드도 다음 상태에 포함한다. 입력과 이전 상태가 같으면 결과가 같다.
  function draw(limit: number) {
    next.seed = (Math.imul(next.seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(next.seed / 4294967296 * limit);
  }
  const { player, enemy } = next;
  const first = firstSide(move(playerId), move(enemyId), speed(player), speed(enemy), () => draw(2));

  function act(a: Fighter, b: Fighter, id: number) {
    if (!a.hp || !b.hp) return;
    const skill = move(id);
    const previous = a.status;
    if (!canAct(a, draw)) {
      log.push(a.name + ' · ' + a.status + '으로 행동 불가');
      return;
    }
    if (previous && !a.status) log.push(a.name + ' · ' + previous + ' 해제');
    const action: Action = { side: a === player ? 'player' : 'enemy', hit: false };
    actions.push(action);
    const slot = a.slots.find(s => s.id === id);
    if (id !== 165) {
      if (!slot?.pp) return;
      slot.pp--;
    }
    const label = a.name + ' · ' + skill.name + '  ';
    if (!(id === 92 && a.type === '독') && skill.accuracy >= 0 && !hits(skill.accuracy, draw(100))) {
      log.push(label + '빗나감');
      return;
    }
    if (id === 336 || id === 14) {
      a.attackStage = stage(a.attackStage + (id === 14 ? 2 : 1));
      log.push(label + '자신의 공격 단계 ' + a.attackStage);
      return;
    }
    if (id === 43 || id === 39) {
      b.defenseStage = stage(b.defenseStage - 1);
      log.push(label + '상대 방어 ' + b.defenseStage);
      return;
    }
    if (id === 45) {
      b.attackStage = stage(b.attackStage - 1);
      log.push(label + '상대 공격 단계 ' + b.attackStage);
      return;
    }
    const status = ailments[id];
    if (status && skill.category === '변화') {
      const blocked = id === 86 && effectiveness(skill.type, b.type) === 0;
      log.push(label + (!blocked && inflict(b, status, 100, draw) ? b.name + ' ' + status : '효과 없음'));
      return;
    }
    if (!damage(a, b, skill, 100)) {
      log.push(label + '효과 없음');
      return;
    }
    const critical = draw(24) === 0;
    const dealt = Math.min(b.hp, damage(a, b, skill, 85 + draw(16), critical));
    b.hp -= dealt;
    log.push(label + (critical ? '급소! ' : '') + dealt + ' 피해');
    action.hit = true;
    if (skill.type === '불꽃' && b.status === '얼음') {
      b.status = null;
      b.counter = 0;
      log.push(b.name + ' 얼음 해제');
    }
    if (status && inflict(b, status, skill.chance, draw)) log.push(b.name + ' ' + status);
    if (id === 165) {
      const recoil = Math.min(a.hp, Math.max(1, Math.floor(a.maxHp / 4)));
      a.hp -= recoil;
      log.push(a.name + ' 반동 ' + recoil + ' 피해');
    }
  }

  if (first === 'player') {
    act(player, enemy, playerId);
    act(enemy, player, enemyId);
  } else {
    act(enemy, player, enemyId);
    act(player, enemy, playerId);
  }
  if (player.hp && enemy.hp) {
    for (const actor of [player, enemy]) {
      const loss = residual(actor);
      if (loss) log.push(actor.name + ' ' + actor.status + ' ' + loss + ' 피해');
    }
  }
  next.result = !player.hp ? '패배' : !enemy.hp ? '승리' : '진행';
  if (next.result === '진행') next.turn++;
  return { next, log, actions };
}


