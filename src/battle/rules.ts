import { effectiveness, type Move } from '../content/catalog';

export interface Fighter {
  name: string;
  level: number;
  attribute: string;
  type: string;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  spAttack: number;
  spDefense: number;
  speed: number;
  attackStage: number;
  defenseStage: number;
  status: import('./status').Status | null;
  counter: number;
  slots: { id: number; pp: number }[];
}

const strongAgainst: Record<string, string> = { 백신: '바이러스', 바이러스: '데이터', 데이터: '백신' };

export function stage(value: number) {
  return Math.max(-6, Math.min(6, value));
}

function scaled(base: number, steps: number) {
  const s = stage(steps);
  return base * (2 + Math.max(s, 0)) / (2 + Math.max(-s, 0));
}

export function multiplier(a: Fighter, b: Fighter, skill: Move) {
  if (skill.category === '변화') return null;
  const type = skill.id === 165 ? 1 : effectiveness(skill.type, b.type);
  const attribute = strongAgainst[a.attribute] === b.attribute ? 2
    : strongAgainst[b.attribute] === a.attribute ? 0.5 : 1;
  const stab = skill.id !== 165 && skill.type === a.type ? 1.5 : 1;
  return attribute * type * stab;
}

export function damage(a: Fighter, b: Fighter, skill: Move, roll: number, critical = false) {
  const factor = multiplier(a, b, skill);
  if (!factor) return 0;
  if (skill.power <= 0) throw new Error('전용 위력 계산 필요');
  const physical = skill.category === '물리';
  const attack = physical
    ? scaled(a.attack, critical ? Math.max(0, a.attackStage) : a.attackStage) : a.spAttack;
  const defense = physical
    ? scaled(b.defense, critical ? Math.min(0, b.defenseStage) : b.defenseStage) : b.spDefense;
  const base = (2 * a.level / 5 + 2) * skill.power * attack / defense / 50 + 2;
  const burn = physical && a.status === '화상' ? 0.5 : 1;
  return Math.max(1, Math.floor(base * factor * (critical ? 1.5 : 1) * roll / 100 * burn));
}

export function hits(accuracy: number, roll: number) {
  return accuracy < 0 || roll < accuracy;
}

export function firstSide(player: Move, enemy: Move, speed: number, enemySpeed: number,
                          tie: () => number, reversed = false): 'player' | 'enemy' {
  const difference = player.priority - enemy.priority ||
    (speed - enemySpeed) * (reversed ? -1 : 1);
  if (difference === 0) return tie() === 0 ? 'player' : 'enemy';
  return difference > 0 ? 'player' : 'enemy';
}



