import {segmentDamage} from './guardian';
import { scaled, type Fighter } from './rules';

export type Status = '독' | '맹독' | '화상' | '마비' | '잠듦' | '얼음';
type Draw = (limit: number) => number;


const immune: Record<Status, string[]> = {
  독: ['독', '강철'], 맹독: ['독', '강철'], 화상: ['불꽃'],
  마비: ['전기'], 얼음: ['얼음'], 잠듦: [],
};

export function inflict(actor: Fighter, status: Status, chance: number, draw: Draw) {
  if (!actor.hp || actor.status || immune[status].includes(actor.type) || immune[status].includes(actor.extraType ?? '')) return false;
  if (chance < 100 && draw(100) >= chance) return false;
  actor.status = status;
  actor.counter = status === '잠듦' ? (draw(3) === 0 ? 2 : 3) : status === '얼음' ? 3 : 0;
  return true;
}

export function canAct(actor: Fighter, draw: Draw) {
  if (actor.status === '마비') return draw(8) !== 0;
  if (actor.status === '잠듦' || actor.status === '얼음') {
    actor.counter--;
    if (actor.counter > 0 && !(actor.status === '얼음' && draw(4) === 0)) return false;
    actor.status = null;
    actor.counter = 0;
  }
  return true;
}

export function residual(actor: Fighter) {
  const units = actor.status === '화상' ? 1 : actor.status === '독' ? 2
    : actor.status === '맹독' ? ++actor.counter : 0;
  if (!units) return 0;
  const loss = Math.min(actor.hp, segmentDamage(actor,Math.max(1, Math.floor(actor.maxHp * units / 16))));
  actor.hp -= loss;
  return loss;
}

export function speed(actor: Fighter) {
  const effective = scaled(actor.speed, actor.speedStage) * (actor.team.tailwind ? 2 : 1);
  return Math.floor(actor.status === '마비' ? effective / 2 : effective);
}
