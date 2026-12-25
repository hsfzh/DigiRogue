import {phaseLimits} from '../battle/guardian';
import type { Fighter } from '../battle/rules';
import { badge } from './icons';

// 세 시트의 프레임 순서는 동일하다. 마지막 행은 스텔라 전용이다.
const types = ['무타입', '벌레', '악', '드래곤', '전기', '페어리', '격투', '불꽃',
  '비행', '고스트', '풀', '땅', '얼음', '노말', '독', '에스퍼', '바위', '강철', '물', '스텔라'];
const categories = ['물리', '특수', '변화'];

function frame(names: string[], name: string, cls: string) {
  const index = Math.max(0, names.indexOf(name));
  return `<span role="img" aria-label="${name}" class="${cls}" style="--offset:${100 * index / (names.length - 1)}%"></span>`;
}

export function moveTags(type: string, category: string) {
  return frame(types, type, 'skill-type') + frame(categories, category, 'skill-class');
}

function digits(value: string) {
  return `<span class="digits" aria-label="${value}">${[...value].map(char =>
    `<i style="background-position-x:${char === '/' ? 100 : Number(char) * 10}%"></i>`).join('')}</span>`;
}

export function battlePanel(actor: Fighter, own: boolean, floor=0) {
  const limits=actor.boss&&!own?phaseLimits(floor,actor.maxHp):[];
  const markers=limits.map(hp=>`<i class="phase-mark" aria-hidden="true" style="left:${59+Math.floor(48*hp/actor.maxHp)}em"></i>`).join('');
  const ratio = actor.hp / actor.maxHp;
  const hp = ratio <= .2 ? 100 : ratio <= .5 ? 50 : 0;
  const pixels = actor.hp ? Math.max(1, Math.floor(48 * ratio)) : 0;
  return `<div class="plate">
    <div class="identity">${actor.rare?'✦ ':''}${actor.name}<b aria-label="레벨 ${actor.level}">${digits(String(actor.level))}</b></div>
    <div class="hp-label"></div>
    <div class="meter" role="meter" aria-label="${actor.name} 체력" aria-valuemin="0"
      aria-valuemax="${actor.maxHp}" aria-valuenow="${actor.hp}"
      style="background-position-y:${hp}%;clip-path:inset(0 ${(48-pixels)*100/48}% 0 0)"></div>
    ${markers}
    ${own ? '<div class="numbers">' + digits(actor.hp + '/' + actor.maxHp) + '</div><div class="exp-label"></div>' : ''}
    <div class="insignia">${frame(types, actor.type, 'element')}${badge(actor.attribute)}</div>
  </div>`;
}
