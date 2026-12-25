import { effectiveness, type Move } from '../content/catalog';

export interface Fighter {
  trait?:import('./traits').Trait;
  latent?:boolean;
  rare?:boolean;
  traitUses?:number;
  shockUsed?:boolean;
  transferUsed?:boolean;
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
  guardianBar?: {count:number;phase:number};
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

const advantage:Readonly<Record<string,string>>={
  백신:'바이러스', 바이러스:'데이터', 데이터:'백신'
};

export function multiplier(a: Fighter, b: Fighter, skill: Move) {
  if(skill.category==='변화')return null;
  if(skill.id===165)return 1;
  const type=affinity(b,skill);
  if(advantage[a.attribute]===b.attribute)return type*1.25;
  if(advantage[b.attribute]===a.attribute)return type*.8;
  return type;
}

export function hasStab(a:Fighter,skill:Move) {
  return skill.id!==165 && skill.category!=='변화' && (skill.type===a.type||skill.type===a.extraType);
}

// 본가 9세대 반올림은 정확히 절반일 때 버린다.
export const pokeRound=(n:number)=>Math.ceil(n-.5);

export function effectivePower(a:Fighter,skill:Move,modifier=1) {
  if(skill.power<=0 || skill.category==='변화')return skill.power;
  if(a.trait==='불씨' && skill.type==='불꽃' && a.hp*3<=a.maxHp)modifier*=1.2;
  return Math.max(1,pokeRound(skill.power*modifier));
}

export function baseDamage(level:number,power:number,attack:number,defense:number) {
  const step=Math.floor(2*level/5)+2;
  return Math.floor(Math.floor(step*power*Math.max(1,Math.floor(attack))/Math.max(1,Math.floor(defense)))/50)+2;
}

export function damage(a:Fighter,b:Fighter,skill:Move,roll:number,critical=false,
                       modifier=1,weather=1,powerModifier=1) {
  const factor=multiplier(a,b,skill);
  if(!factor)return 0;
  if(skill.power<=0)throw new Error('전용 위력 계산 필요');
  const physical=skill.category==='물리';
  const atkStage=physical?a.attackStage:a.spAttackStage;
  const defStage=physical?b.defenseStage:b.spDefenseStage;
  const attack=scaled(physical?a.attack:a.spAttack,critical?Math.max(0,atkStage):atkStage);
  const defense=scaled(physical?b.defense:b.spDefense,critical?Math.min(0,defStage):defStage);
  let value=baseDamage(a.level,effectivePower(a,skill,powerModifier),attack,defense);
  value=pokeRound(value*weather);
  if(critical)value=Math.floor(value*1.5);
  value=Math.floor(value*roll/100);
  if(hasStab(a,skill))value=Math.floor(value*1.5);
  value=Math.floor(value*factor);
  if(physical && skill.id!==263 && a.status==='화상')value=Math.floor(value/2);
  return Math.max(1,pokeRound(value*modifier));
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



