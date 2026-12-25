import {balancedSpecies} from './rarity';
import data from '../../data/game.json';

export type Species = typeof data.species[number];
export type Move = typeof data.moves[number];
export type Stats = Species['base'];

function index<K, T>(rows: T[], key: (row: T) => K) {
  const map = new Map(rows.map(row => [key(row), row]));
  if (map.size !== rows.length) throw new Error('중복 ID');
  return (id: K): T => {
    const row = map.get(id);
    if (!row) throw new Error('등록되지 않은 ID ' + id);
    return row;
  };
}

export const species = index(data.species.map(balancedSpecies), row => row.id);
export const move = index(data.moves, row => row.id);
export const finalBoss = species(data.finalBoss);
const chart: Record<string, Record<string, number>> = data.chart;

export function effectiveness(attack: string, defense: string) {
  if (!Object.hasOwn(chart, attack) || !Object.hasOwn(chart, defense)) {
    throw new Error('알 수 없는 기술 타입');
  }
  return chart[attack]?.[defense] ?? 1;
}

if (!finalBoss.boss || finalBoss.links.length || data.species.length !== 595 ||
    data.moves.length !== 824 || Object.keys(chart).length !== 18) {
  throw new Error('게임 데이터 구성 오류');
}
for (const skill of data.moves) {
  effectiveness(skill.type, skill.type);
  if (skill.pp <= 0) throw new Error(skill.name + ' PP 오류');
}
for (const row of data.species) {
  effectiveness(row.type, row.type);
  for (const link of row.links) {
    if (species(link.id).boss) throw new Error('최종 보스 진화 금지');
    if (link.partner) species(link.partner);
  }
  let previous = 1;
  for (const entry of row.learn) {
    move(entry.id);
    if (entry.level < previous || entry.level > 100) throw new Error(row.name + ' 습득 순서 오류');
    previous = entry.level;
  }
}

export function statsAt(base: Stats, iv: Stats, level: number): Stats {
  if (!Number.isInteger(level) || level < 1 || level > 100) throw new Error('레벨 범위 오류');
  const result = { ...base };
  for (const key of Object.keys(base) as (keyof Stats)[]) {
    if (!Number.isInteger(iv[key]) || iv[key] < 0 || iv[key] > 31) throw new Error('개체치 범위 오류');
    result[key] = Math.floor((2 * base[key] + iv[key]) * level / 100)
      + (key === 'hp' ? level + 10 : 5);
  }
  return result;
}
