import {synergy} from './traits';
import {guardFactor} from './traits';
import { move, type Move } from '../content/catalog';
import { affinity, damage, multiplier, scaled, type Fighter } from './rules';
import { speed } from './status';
import { grounded, stages } from './stages';
import type { Battle } from './turn';
import tags from './tags.json';

export type Draw = (limit:number) => number;
export const has = (id:number, tag:keyof typeof tags) => tags[tag].includes(id);
export const terrainType: Record<string,string> = { 풀:'풀', 정신:'에스퍼', 안개:'페어리', 전기:'전기' };
const weatherType: Record<string,string> = { 쾌청:'불꽃', 비:'물', 눈:'얼음', 싸라기눈:'얼음', 모래바람:'바위' };
const positive = (f:Fighter) => stages.reduce((n,k) => n + Math.max(0,f[k]),0);

export function priority(s:Battle, a:Fighter, id:number) {
  return move(id).priority + Number(id === 803 && s.terrain === '풀' && grounded(a,s.field));
}

export function currentMove(s:Battle, a:Fighter, b:Fighter, id:number):Move {
  const m = { ...move(id), priority: priority(s,a,id) };
  if ([449,546,718,783,851,873,904,906].includes(id) && a.formType) m.type=a.formType;
  if (id === 237) m.type = a.hiddenType;
  if (id === 311) m.type = weatherType[s.weather] ?? m.type;
  if (id === 805 && grounded(a,s.field)) m.type = terrainType[s.terrain] ?? m.type;
  if (id === 686) m.type = a.type || a.nativeType;
  if (a.effects.electrify || (m.type === '노말' && s.field.ion)) m.type = '전기';
  const physical = scaled(a.attack,a.attackStage), special = scaled(a.spAttack,a.spAttackStage);
  if ((id===722 || ([851,906].includes(id) && a.formType)) && physical>special) m.category = '물리';
  if (id === 801) m.category = physical / scaled(b.defense,b.defenseStage) >
    special / scaled(b.spDefense,b.spDefenseStage) ? '물리' : '특수';
  return m;
}

export function hitCount(id:number, draw:Draw, party:number) {
  if (!has(id,'MultiHit')) return 1;
  if (id === 251) return Math.min(4,party);
  if (id === 860) return 10;
  if ([167,813,818,865].includes(id)) return 3;
  if ([24,41,155,458,530,544,742,751,814,888,911].includes(id)) return 2;
  return [2,2,2,3,3,3,4,5][draw(8)]!;
}

export function accuracy(s:Battle, a:Fighter, b:Fighter, m:Move) {
  const id = m.id;
  if (has(id,'OneHitKO') && (a.level<b.level || b.boss || id===329 && b.type==='얼음')) return 0;
  if (has(id,'OneHitKO')) return (id === 329 && a.type !== '얼음' ? 20 : 30)+a.level-b.level;
  if (m.accuracy < 0 || a.effects.lock || b.effects.telekinesis || b.effects.exposedHit ||
    id === 92 && a.type === '독' || has(id,'AlwaysHitMinimize') && b.effects.small ||
    id === 59 && ['싸라기눈','눈'].includes(s.weather) ||
    [87,542,846,847,848].includes(id) && s.weather === '비') return -1;
  const base = [87,542].includes(id) && s.weather === '쾌청' ? 50 : m.accuracy;
  const evasion = b.effects.exposed || b.effects.eye ? Math.min(0,b.evasionStage) : b.evasionStage;
  const step = Math.max(-6,Math.min(6,a.accuracyStage-evasion));
  return (base+(a.plugins?.includes('광각렌즈')?5:0)) * (3+Math.max(0,step))/(3+Math.max(0,-step)) * (s.field.gravity ? 5/3 : 1);
}

function power(s:Battle,a:Fighter,b:Fighter,m:Move,draw:Draw,index:number) {
  const id=m.id, hp=a.hp/a.maxHp, ratio=b.hp/b.maxHp;
  const repeated = a.last === id ? a.repeat : 0;
  const threshold = (x:number, values:number[]) => values.filter(n=>x>=n).length;
  switch (id) {
    case 67: case 447: return 20+20*threshold(b.baseDefense,[50,75,100,125,150]);
    case 484: case 535: return 40+20*threshold(a.baseDefense/b.baseDefense,[1,1.25,1.5,2]);
    case 167: case 813: return m.power*(index+1);
    case 175: case 179: return [200,150,100,80,40,20][threshold(48*hp,[2,5,10,17,33])]!;
    case 205: case 301: return m.power*2**Math.min(4,repeated)*(a.effects.curl ? 2 : 1);
    case 210: return m.power*2**Math.min(2,repeated);
    case 216: case 732: case 741: return 40+Math.floor(60*hp);
    case 218: return 40+Math.floor(60*(1-hp));
    case 217: return [40,40,40,40,80,80,80,120,0,0][draw(10)]!;
    case 222: return [10,30,30,50,50,50,50,70,70,70,70,70,70,90,90,90,90,110,110,150][draw(20)]!;
    case 251: return 5+Math.floor(([a,...reserve(s,a).filter(f=>f.hp)][index]?.baseAttack ?? a.baseAttack)/10);
    case 255: return a.stock*100;
    case 284: case 323: case 820: return Math.max(1,Math.floor(150*hp));
    case 360: return Math.min(150,1+Math.floor(25*speed(b)/Math.max(1,speed(a))));
    case 376: return [200,80,60,50][a.slots.find(x=>x.id===id)?.pp ?? 4] ?? 40;
    case 378: case 462: case 912: return Math.max(1,Math.floor((id===912 ? 100 : 120)*ratio));
    case 386: return Math.min(200,60+20*positive(b));
    case 486: return [40,60,80,120,150][threshold(speed(a)/Math.max(1,speed(b)),[1,2,3,4])]!;
    case 497: return m.power*Math.min(5,repeated+1);
    case 500: case 681: return m.power+20*positive(a);
    case 854: return 50*(1+Math.min(100,a.team.fainted ?? 0));
    case 889: return Math.min(350,50*(1+a.strikes));
    default: return m.power;
  }
}

export function reserve(s: Battle, a:Fighter) { return a === s.player ? s.playerBench : s.enemyBench; }

export function fixedDamage(id:number) {
  return has(id,'OneHitKO') || [49,82,69,101,68,243,368,894,149,162,717,877,283,515].includes(id);
}

function currentDefender(s:Battle,b:Fighter) {
  const defender={...b,effects:{...b.effects}};
  if (grounded(b,s.field)) defender.effects.grounded=1;
  if (defender.effects.roost && defender.type==='비행') defender.type='';
  return defender;
}

export function previewFactor(s:Battle,a:Fighter,b:Fighter,m:Move) {
  if (m.category==='변화') return null;
  const defender=currentDefender(s,b);
  if (m.type==='땅' && !grounded(b,s.field) && m.id!==614 || !affinity(defender,m)) return 0;
  if (fixedDamage(m.id)) return 1;
  return multiplier(a,defender,m);
}

export function calculate(s:Battle,a:Fighter,b:Fighter,m:Move,draw:Draw,roll:number,critical=false,index=0,guard=guardFactor(b)) {
  const {id,type}=m;
  const onGround = grounded(a,s.field), targetGround = grounded(b,s.field);
  const defender = currentDefender(s,b);
  if (type === '땅' && !targetGround && id !== 614 || !affinity(defender,m)) return 0;
  const taken = a.effects.taken ?? 0;
  switch (id) {
    case 12: case 32: case 90: case 329: return b.boss || a.level < b.level || id===329 && b.type==='얼음' ? 0 : b.hp;
    case 49: return 20;
    case 82: return 40;
    case 69: case 101: return a.level;
    case 68: return a.effects.physical ? 2*taken : 0;
    case 243: return a.effects.special ? 2*taken : 0;
    case 368: case 894: return Math.floor(1.5*taken);
    case 149: return Math.max(1,Math.floor(a.level*(50+draw(101))/100));
    case 162: case 717: case 877: return Math.max(1,Math.floor(b.hp/2));
    case 283: return b.boss ? 0 : Math.max(0,b.hp-a.hp);
    case 515: return a.hp;
  }
  const attacker = {...a};
  if (id === 492) { attacker.attack=b.attack; attacker.attackStage=b.attackStage; }
  if (id === 776) { attacker.attack=a.defense; attacker.attackStage=a.defenseStage; }
  if (has(id,'IgnoreOpponentStatStages')) defender.defenseStage=defender.spDefenseStage=0;
  if (s.weather==='모래바람' && b.type==='바위') defender.spDefense*=1.5;
  if (s.weather==='눈' && b.type==='얼음') defender.defense*=1.5;
  if ([473,540,548].includes(id)) {
    defender.spDefense=defender.defense;
    defender.spDefenseStage=defender.defenseStage;
  }
  let mult=1,weather=1;
  const sun=s.weather==='쾌청', rain=s.weather==='비';
  if (type==='불꽃'){
    weather = sun ? 1.5 : rain ? .5 : 1;
    if(s.field.waterSport)mult/=3;
  }
  if (type==='물') weather = rain || (sun && id===876) ? 1.5 : sun ? .5 : 1;
  if (type==='전기') mult *= (a.effects.charge ? 2 : 1)*(s.field.mudSport ? 1/3 : 1);
  if (onGround && s.terrain !== '안개' && type===terrainType[s.terrain]) mult*=1.3;
  if (targetGround && (s.terrain==='안개' && type==='드래곤' || s.terrain==='풀' && [89,222,523].includes(id))) mult*=.5;
  if (s.weather && !sun && [76,669].includes(id)) mult*=.5;

  if (b.charge===91 && [89,222].includes(id) ||
      b.charge===291 && [57,250].includes(id) || [19,340,507].includes(b.charge) && [16,239].includes(id)) mult*=2;
  if (id===263 && ['화상','독','맹독','마비'].includes(a.status ?? '') ||
      id===265 && b.status==='마비' || id===358 && b.status==='잠듦' || [279,419].includes(id) && taken ||
      id===311 && s.weather || id===362 && b.hp*2<b.maxHp || id===371 && b.effects.acted ||
      id===372 && b.effects.taken || [474,839].includes(id) && ['독','맹독'].includes(b.status ?? '') ||
      [506,844].includes(id) && b.status || id===514 && a.team.revenge ||
      id===558 && s.last===559 || id===559 && s.last===558 ||
      [707,915].includes(id) && a.failed || [754,755].includes(id) && !b.effects.acted ||
      id===804 && targetGround && s.terrain==='전기' || id===805 && s.terrain && onGround ||
      id===808 && a.effects.lowered || id===907 && draw(100)<30) mult*=2;
  if (id===788 && s.field.gravity || id===282 && (b.item||b.plugins?.some(k=>k.endsWith('열매'))) || onGround &&
      (id===797 && s.terrain==='정신' || id===802 && s.terrain==='안개' || id===875 && s.terrain==='전기')) mult*=1.5;
  if (id===512) mult*=a.item||a.plugins?.some(k=>k.endsWith('열매')) ? 1.8 : 2;
  if (id===744 && b.level>s.levelCap) mult*=Math.min(2,1+20*(b.level-s.levelCap)/s.levelCap);
  const powerMod=mult;
  mult=1;
  if(type==='불꽃'&&b.effects.tar)mult*=2;
  if(b.effects.exposedHit)mult*=2;
  if(b.effects.small && has(id,'AlwaysHitMinimize'))mult*=2;
  if ([878,879].includes(id) && affinity(defender,m)>=2) mult*=4/3;
  if (!critical && (b.team.veil || (m.category==='물리' ? b.team.reflect : b.team.screen))) mult*=.5;
  if(a.plugins?.includes('관통')){defender.defense*=.9;defender.spDefense*=.9;}
  if(a.plugins?.includes('버서크')&&a.hp<=a.maxHp*.3)mult*=1.25;
  if(a.sync&&reserve(s,a).some(f=>f.hp))mult*=1.15;
  if(a.plugins?.includes(type+' 코어'))mult*=1.2;
  if(a.plugins?.includes('달인띠')&&(previewFactor(s,a,b,m)??0)>1)mult*=1.15;
  if(a.plugins?.includes('연격밴드')&&a.last===id&&!a.failed)mult*=1.1;
  if(a.plugins?.includes('반격장갑')&&b.effects.acted)mult*=1.1;
  if(a.plugins?.includes('돌격부츠')&&!a.effects.turns)mult*=1.12;
  if(a.plugins?.includes('결전장치')&&!reserve(s,a).some(f=>f.hp))mult*=1.2;
  if(a.plugins?.includes('기상증폭기')&&s.field.weather)mult*=1.1;
  if(a.plugins?.includes('대타분쇄기')&&b.substitute)mult*=1.5;
  if(b.plugins?.includes('방탄조끼')&&m.category==='특수')mult*=.9;
  if(b.plugins?.includes('방진망토')&&index>0)mult*=.7;
  mult*=synergy(a,b,m,index,critical);
  const value=id===851 && a.stellar ? 100 : power(s,a,b,m,draw,index);
  if (value<=0) return 0;
  return damage(attacker,defender,{...m,power:value},roll,critical,mult*guard,weather,powerMod);
}
