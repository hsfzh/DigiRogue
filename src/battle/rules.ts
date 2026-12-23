import { effectiveness, type Move } from '../content/catalog';

export interface Fighter {
  trait?:import('./traits').Trait;
  latent?:boolean;
  traitUses?:number;
  name: string;
  speciesId: string;
  instance: number;
  iv: import('../content/catalog').Stats;
  experience: number;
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
  initial: Pick<Fighter, 'attack'|'defense'|'speed'|'spAttack'|'spDefense'>;
  baseDefense: number;
  baseAttack: number;
  nativeType: string;
  hiddenType: string;
  boss: boolean;
  spAttackStage: number;
  spDefenseStage: number;
  speedStage: number;
  accuracyStage: number;
  evasionStage: number;
  effects: Record<string, number>;
  team: Record<string, number>;
  last: number;
  used: number[];
  strikes: number;
  repeat: number;
  forced: number;
  charge: number;
  stock: number;
  substitute: number;
  protections: number;
  failed: boolean;
  plugins?: string[];
  history?:string[];
  learned?:{id:number;pp:number}[];
  routes?:Record<string,{order:string[];core:boolean}>;
  survived?: boolean;
  sync?: boolean;
  item?: string;
  formType?: string;
  stellar?: boolean;
  commander?: 'attackStage'|'defenseStage'|'speedStage';
  lastType?: string;
  extraType?: string;
  originalSlots?: Fighter['slots'];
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

export function scaled(base: number, steps: number) {
  const s = stage(steps);
  return base * (2 + Math.max(s, 0)) / (2 + Math.max(-s, 0));
}

export function affinity(b: Fighter, skill: Move): number {
  if (skill.id === 165) return 1;
  if (b.extraType && b.extraType!==b.type) {
    const single={...b,extraType:undefined};
    return affinity(single,skill)*affinity({...single,type:b.extraType},skill);
  }
  const type = b.type;
  if (!type) return 1;
  if (skill.id === 573 && type === '물') return 2;
  if (skill.id === 920 && type === '페어리' && skill.type === '드래곤') return 1;
  if (type === '고스트' && b.effects.exposed && ['노말','격투'].includes(skill.type)) return 1;
  if (type === '악' && b.effects.eye && skill.type === '에스퍼') return 1;
  if (type === '비행' && skill.type === '땅' && (b.effects.grounded || b.effects.root || skill.id === 614)) return 1;
  return effectiveness(skill.type,type) * (skill.id === 560 ? effectiveness('비행',type) : 1);
}

export function multiplier(a: Fighter, b: Fighter, skill: Move) {
  if (skill.category === '변화') return null;
  const type = affinity(b,skill);
  const attribute = strongAgainst[a.attribute] === b.attribute ? 1.5
    : strongAgainst[b.attribute] === a.attribute ? 0.75 : 1;
  return attribute * type;
}

export function effectivePower(a:Fighter,skill:Move) {
  const stab=skill.id!==165 && skill.category!=='변화' && (skill.type===a.type||skill.type===a.extraType);
  const base=stab && skill.power>0 ? skill.power*1.25 : skill.power;
  return a.trait==='불씨' && skill.type==='불꽃' && skill.category!=='변화' && a.hp*3<=a.maxHp
    ? base*6/5 : base;
}

export function damage(a: Fighter, b: Fighter, skill: Move, roll: number, critical = false, modifier = 1) {
  const factor = multiplier(a, b, skill);
  if (!factor) return 0;
  if (skill.power <= 0) throw new Error('전용 위력 계산 필요');
  const physical = skill.category === '물리';
  const attack = physical
    ? scaled(a.attack, critical ? Math.max(0, a.attackStage) : a.attackStage) : scaled(a.spAttack, critical ? Math.max(0,a.spAttackStage) : a.spAttackStage);
  const defense = physical
    ? scaled(b.defense, critical ? Math.min(0, b.defenseStage) : b.defenseStage) : scaled(b.spDefense, critical ? Math.min(0,b.spDefenseStage) : b.spDefenseStage);
  const base = (2 * a.level / 5 + 2) * effectivePower(a,skill) * attack / defense / 50 + 2;
  const burn = physical && skill.id !== 263 && a.status === '화상' ? 0.5 : 1;
  return Math.max(1, Math.floor(base * (critical ? 1.5 : 1) * roll / 100 * burn * modifier * factor));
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



