import {chooseRanked,statusBenefit} from './enemyAi';
import {segmentDamage} from './guardian';
import {endTrait,guardFactor} from './traits';
import { move, species, statsAt, type Stats } from '../content/catalog';
import { baseDamage, firstSide, hits, scaled, type Fighter } from './rules';
import { canAct, speed } from './status';
import { change, grounded, neutral, stages } from './stages';
import { accuracy, calculate, currentMove, fixedDamage, has, hitCount, previewFactor, priority, reserve } from './power';
import { triggerItems, hasBerry, eat, after, condition, confuse, cure, endTurn, frostCure, heal, lose, removeWalls, secondary, swap } from './effects';
import data from '../../data/game.json';

export interface Action {
  side: 'player' | 'enemy';
  hit: boolean;
  moveId: number;
  command: number;
  missed: boolean;
  accuracyMiss?: boolean;
  critical?:boolean;
  strikes?:{hp:number;damage:number;critical:boolean;shield?:boolean}[];
  charging?: boolean;
  player: Fighter;
  enemy: Fighter;
}

export interface Battle {
  region?:number;
  player: Fighter;
  enemy: Fighter;
  manualReplacement?: boolean;
  pivot?:{moveId:number;enemyMove?:number};
  playerBench: Fighter[];
  enemyBench: Fighter[];
  seed: number;
  turn: number;
  weather: string;
  terrain: string;
  field: Record<string,number>;
  biomeType: string;
  levelCap: number;
  pending: Partial<Record<'player'|'enemy',{actor:Fighter; id:number; due:number}>>;
  last: number;
  bonus: number;
  result: '진행' | '승리' | '패배';
}

export function fighter(id: string, level: number, iv: Stats): Fighter {
  const row = species(id);
  const stats = statsAt(row.base, iv, level);
  const slots = row.learn.filter(skill => skill.level <= level).slice(-4)
    .map(({ id }) => ({ id, pp: move(id).pp }));
  const bits=[iv.hp,iv.attack,iv.defense,iv.speed,iv.spAttack,iv.spDefense]
    .reduce((sum,n,i)=>sum+(n%2)*2**i,0);
  const hiddenType='격투 비행 독 땅 바위 벌레 고스트 강철 불꽃 물 풀 전기 에스퍼 얼음 드래곤 악'.split(' ')[Math.floor(bits*15/63)]!;
  const {hp,...initial}=stats;
  return { ...stats, speciesId:id, instance:0, iv:{...iv}, experience:level===1 ? 0 : level**3, initial, maxHp: hp, name: row.name, attribute: row.attribute,
    type: row.type, nativeType:row.type, baseDefense:row.base.defense, baseAttack:row.base.attack,
    boss:row.boss, hiddenType, level, slots, ...neutral, status:null, counter:0, effects:{}, team:{},
    used:[],last:0,strikes:0,repeat:0,forced:0,charge:0,stock:0,substitute:0,protections:0,failed:false };
}

export function training(): Battle {
  const iv = { hp: 20, attack: 20, defense: 20, spAttack: 20, spDefense: 20, speed: 20 };
  return { player: fighter('agumon', 5, iv), enemy: fighter('bokomon', 5, iv),
    playerBench:[],enemyBench:[],field:{},pending:{},weather:'',terrain:'',biomeType:'풀',levelCap:100,last:0,bonus:0,
    turn: 1, seed: 2032, result: '진행' };
}

const callers=[118,119,214,267,274,383,689];
const noCall=[...callers,6,102,144,165,166,194,361,461,603,606,863,874];
const preparation=[13,19,76,91,130,143,291,340,467,507,553,554,566,601,669,800,905];
const rampage=[37,80,200,833];
const guard=[469,501,561,578];
const selfSwitch=[100,226,361,461,880,881];
const firstOnly=[252,561,660];

function allowed(a:Fighter,id:number,s?:Battle) {
  const x=a.effects;
  if (x.disabled && x.sealed===id || x.taunt && move(id).category==='변화' ||
      x.silent && has(id,'소리') || x.healBlock && has(id,'회복기') ||
      (x.torment || [893,901].includes(id)) && a.last===id || x.encore && x.encored!==id ||
      firstOnly.includes(id) && x.turns || id===747 && !hasBerry(a) || id===562 && !x.ate) return false;
  if (!s) return true;
  const b=a===s.player ? s.enemy : s.player;
  if (b.boss && has(id,'OneHitKO')) return false;
  if (s.field.gravity && has(id,'중력 제한') || b.effects.imprison && b.slots.some(t=>t.id===id)) return false;
  if (selfSwitch.includes(id) && (!reserve(s,a).some(f=>f.hp) ||
      (id!==361 && id!==461 && (s.field.lock || x.root || (x.trapped || x.bind) && a.type!=='고스트')))) return false;
  if ([18,46].includes(id) && !reserve(s,b).some(f=>f.hp)) return false;
  if (id===809 && !b.item && !hasBerry(b) || id===863 && !reserve(s,a).some(f=>!f.hp) ||
      id===274 && !reserve(s,a).length) return false;
  return true;
}

// 반동 턴은 공격 판정 없이 blocked에서 종료한다. 150은 비공격 행동의 기본값이다.
export function fixedAction(actor:Fighter){
  return actor.effects.recharge ? 150 : actor.charge || actor.forced;
}

export function automaticAttack(battle: Battle) {
  const {player, enemy, pivot, result} = battle;
  if (result !== '진행' || pivot || !player.hp || !enemy.hp) return;
  if (player.charge && has(player.charge, 'SemiInvulnerable') && fixedAction(player) === player.charge)
    return player.charge;
}

export function choices(actor:Fighter,s?:Battle) {
  const fixed=fixedAction(actor);
  if(fixed)return [fixed];
  const ids=actor.slots.filter(t=>t.id!==165 && t.pp>0 && allowed(actor,t.id,s)).map(t=>t.id);
  return ids.length ? ids : [165];
}

export function chooseEnemy(s:Battle,smart=s.enemy.boss||s.enemyBench.length>0) {
  const {enemy:a,player:b}=s;
  const ids=choices(a,s);
  if(ids.length===1)return ids[0]!;
  function score(id:number) {
    const m=currentMove(s,a,b,id);
    const acc=accuracy(s,a,b,m);
    const chance=acc<0 ? 1 : Math.min(1,acc/100);
    if (m.category==='변화')return chance*statusBenefit(s,id,isTargeted(id));
    if (m.priority>0 && s.terrain==='정신' && grounded(b,s.field) ||
        id===798 && !s.terrain || id===138 && b.status!=='잠듦' ||
        id===173 && a.status!=='잠듦' || id===682 && a.type!=='불꽃' || id===892 && a.type!=='전기' ||
        id===918 && !choices(b,s).some(i=>priority(s,b,i)>0 && move(i).category!=='변화')) return -1;
    const fixed=(n:number)=>Math.floor(n/2);
    const range=calculate(s,a,b,m,fixed,85)+calculate(s,a,b,m,fixed,100);
    const party=1+reserve(s,a).filter(f=>f.hp).length;
    const count=hitCount(id,fixed,party);
    let expectation=0;
    for (let i=1;i<=count;i++) expectation+=(has(id,'타격별 명중 판정') ? chance**i : chance)*
      ([167,813].includes(id) ? i : 1);
    if (has(id,'MultiHit') && hitCount(id,()=>0,party)!==hitCount(id,n=>n-1,party))
      expectation=chance*3;
    const damage=range/2*expectation;
    if(!damage)return 0;
    const charge=preparation.includes(id)&&!a.charge&&
      !([76,669].includes(id)&&s.weather==='쾌청'||id===905&&s.weather==='비');
    if(!charge&&range/2>=b.hp&&!b.substitute)return (150+10*Math.max(0,m.priority))*chance;
    return Math.min(100,100*damage/b.hp)*(charge ? .55 : 1);
  }
  return chooseRanked(ids.map(id=>({id,value:score(id)})),s,smart);
}

function isTargeted(id:number) {
  return ['인접한 한 마리','인접한 적 전체','무작위 인접 적','인접한 모두','공격자','인접한 적'].includes(move(id).target);
}

function unreachable(a:Fighter,b:Fighter,id:number) {
  if (a.effects.lock || !has(b.charge,'SemiInvulnerable')) return false;
  if (b.charge===91) return ![89,90,222].includes(id);
  if (b.charge===291) return ![57,250].includes(id);
  if ([19,340,507].includes(b.charge)) return ![16,87,239,327,479,542,614].includes(id);
  return true;
}

export function canSwitch(s:Battle, index:number) {
  const f=s.player, x=f.effects;
  if (s.result!=='진행' || !s.playerBench[index]?.hp) return false;
  return !!s.pivot || !f.hp || !(f.charge || f.forced || x.recharge || x.root || s.field.lock ||
    (x.trapped || x.bind || x.octo) && f.type!=='고스트');
}

export function replaceFainted(s:Battle,index:number) {
  if (s.player.hp || !canSwitch(s,index)) throw new Error('출전할 수 없는 개체');
  swap(s,s.player,0,()=>0,index);
  if (!s.player.hp && !s.playerBench.some(f=>f.hp)) s.result='패배';
}

export type Command = number | { switchTo: number } | { scanFailed:true };

export function resolveTurn(state:Battle,command:Command,enemyId=state.pivot?.enemyMove??chooseEnemy(state)) {
  const pivot=state.pivot;
  if(pivot&&(typeof command==='number'||!('switchTo' in command)))throw new Error('교대 대상 선택 필요');
  const isMove=typeof command==='number';
  const playerId=isMove ? command : 150;
  if (!state.player.hp) throw new Error('다음 출전자를 선택해야 한다');
  if (!isMove && 'switchTo' in command && !canSwitch(state,command.switchTo)) throw new Error('교체 불가');
  if (state.result!=='진행') throw new Error('이미 종료된 전투');
  for (const [actor,id] of [[state.player,playerId],[state.enemy,enemyId]] as const) {
    if (!pivot && (isMove || actor===state.enemy) && !choices(actor,state).includes(id)) throw new Error('사용할 수 없는 기술');
  }
  const s=structuredClone(state);
  const actions:Action[]=[];
  const log:string[]=[];
  function draw(limit:number) {
    let x=s.seed || 1;
    x^=x<<13; x^=x>>>17; x^=x<<5;
    s.seed=x>>>0;
    return Math.floor(s.seed/4294967296*limit);
  }
  const player=s.player, enemy=s.enemy;
  const first=!isMove ? 'enemy' : firstSide(currentMove(s,player,enemy,playerId),currentMove(s,enemy,player,enemyId),
    speed(player),speed(enemy),()=>draw(2),!!s.field.trickRoom);
  const planned=(f:Fighter)=>f===player ? playerId : enemyId;
  function blocked(a:Fighter,id:number,noPP:boolean) {
    const x=a.effects;
    if (x.recharge) { delete x.recharge; return true; }
    if (a.status==='얼음' && (frostCure.includes(id) || s.weather==='쾌청')) cure(a);
    const asleep=a.status==='잠듦';
    if (a.status!=='마비' && !canAct(a,draw) && !(asleep && [173,214].includes(id))) return true;
    if (noPP || x.flinch || id===264 && x.taken || id!==165 && !allowed(a,id,s)) return true;
    if (x.confusion && --x.confusion>0 && draw(3)===0) {
      const self=baseDamage(a.level,40,scaled(a.attack,a.attackStage),scaled(a.defense,a.defenseStage));
      lose(a,Math.max(1,Math.floor(self*(85+draw(16))/100)));
      return true;
    }
    if (a.status==='마비' && !canAct(a,draw)) return true;
    return !!x.attract && draw(4)===0;
  }

  function call(a:Fighter,b:Fighter,id:number) {
    let ids:number[]=[];
    if (id===118) ids=data.moves.map(m=>m.id);
    if (id===119 && b.last && isTargeted(b.last)) ids=[b.last];
    if (id===214) ids=a.slots.map(t=>t.id);
    if (id===274) ids=reserve(s,a).flatMap(f=>f.slots.map(t=>t.id));
    if (id===383) ids=[s.last];
    if (id===689 && !b.charge && !b.forced) ids=[b.last];
    if (id===267) ids=[({풀:412,안개:605,전기:85,정신:94} as Record<string,number>)[s.terrain] ?? 161];
    const possible=ids.filter(i=>i && !noCall.includes(i) && allowed(id===689 ? b : a,i,s) &&
      !(id===214 && preparation.includes(i)) && !(id===689 && (preparation.includes(i) || has(i,'Recharge'))));
    return possible.length ? possible[possible.length===1 ? 0 : draw(possible.length)] : undefined;
  }

  function execute(a:Fighter,b:Fighter,id:number,action:Action,continuation:boolean):boolean {
    const m=currentMove(s,a,b,id);
    const x=a.effects,y=b.effects;
    a.lastType=m.type;
    const attack=m.category!=='변화';
    const targeted=isTargeted(id);
    const contact=has(id,'접촉') || m.category==='물리' && !has(id,'비접촉');
    const foe=planned(b);
    const hasBench=reserve(s,a).some(f=>f.hp);
    if ((id===272 || id===867) && !stages.some(k=>b[k]>Math.max(0,a[k])) ||
        id===494 && !stages.some(k=>a[k]<Math.min(0,b[k])) ||
        [102,166].includes(id) && (!b.last || [102,166,165,144].includes(b.last) || a.slots.some(t=>t.id===b.last)) ||
        id===180 && !b.slots.find(t=>t.id===b.last)?.pp ||
        id===477 && (s.field.gravity || y.root || y.grounded) ||
        id===393 && (s.field.gravity || x.root || x.grounded) ||
        [18,46].includes(id) && (b.boss || y.root) ||
        id===599 && b.status!=='독' && b.status!=='맹독' ||
        id===668 && b.attackStage<=-6 || id===213 && y.attract ||
        id===73 && (b.type==='풀' || y.seed) || id===171 && b.status!=='잠듦' ||
        id===281 && (b.status || y.drowsy) || id===685 && !b.status ||
        id===375 && (!a.status || b.status) ||
        id===287 && !['마비','독','맹독','화상'].includes(a.status ?? '') ||
        id===194 && b.boss || id===507 && b.substitute || id===255 && !a.stock || id===256 && !a.stock ||
        id===254 && a.stock>=3 || id===138 && b.status!=='잠듦' || [173,214].includes(id) && a.status!=='잠듦' ||
        id===682 && a.type!=='불꽃' || id===892 && a.type!=='전기' ||
        id===798 && !s.terrain || id===485 && ![a.type,a.extraType].some(t=>t && (t===b.type || t===b.extraType)) || id===704 && !x.physical ||
        id===694 && !['눈','싸라기눈'].includes(s.weather) || id===387 && (!a.slots.some(t=>t.id!==id) ||
          a.slots.some(t=>t.id!==id && !a.used.includes(t.id))) ||
        [389,909,918].includes(id) && (y.acted || move(foe).category==='변화' || id===918 && priority(s,b,foe)<=0) ||
        [187,868,880].includes(id) && a.hp<=Math.max(1,Math.floor(a.maxHp/2)) ||
        id===775 && a.hp<=Math.max(1,Math.floor(a.maxHp/3)) ||
        [164,880].includes(id) && (a.substitute || a.hp<=Math.max(1,Math.floor(a.maxHp/4))) ||
        [602,674].includes(id) && !reserve(s,a).some(f=>f.hp && f.type===a.type) ||
        id===748 && x.resolved || id===220 && b.boss || id===194 && a.last===194 ||
        [50,227].includes(id) && (!b.last || b.last===165) || id===156 && (a.hp===a.maxHp || x.awake ||
          grounded(a,s.field) && ['전기','안개'].includes(s.terrain))) return false;
    if (preparation.includes(id) && !continuation) {
      if (id===130) change(a,'defenseStage',1);
      if ([800,905].includes(id)) change(a,'spAttackStage',1);
      if (!([76,669].includes(id) && s.weather==='쾌청' || id===905 && s.weather==='비')) {
        a.charge=id;
        action.charging=true;
        return true;
      }
    }
    if (has(id,'Protect') || guard.includes(id)) {
      if (y.acted || has(id,'Protect') && a.protections && draw(3**Math.min(15,a.protections))!==0) {
        a.protections=0;
        return false;
      }
      if (has(id,'Protect')) a.protections++;
      x.guard=id;
      return true;
    }
    if (x.powder && m.type==='불꽃') { lose(a,a.maxHp/4); return false; }
    if (targeted && m.priority>0 && s.terrain==='정신' && grounded(b,s.field)) return false;
    if (targeted && has(id,'가루') && b.type==='풀') return false;
    const shield=y.guard;
    if (id===364) delete y.guard;
    if (targeted && shield && shield!==203 && id!==364 && !has(id,'방어 관통')) {
      const blocks=shield===501 ? m.priority>0 : shield===469 ? ['인접한 모두','인접한 적 전체'].includes(m.target)
        : shield===578 ? !attack : [561,588,792,908].includes(shield) ? attack : true;
      if (blocks) {
        if (contact) {
          if (shield===596) lose(a,a.maxHp/8);
          if (shield===588) change(a,'attackStage',-1,true);
          if (shield===792) change(a,'defenseStage',-2,true);
          if (shield===852) change(a,'speedStage',-1,true);
          if ([661,908].includes(shield)) condition(s,a,shield===661 ? '독':'화상',draw);
        }
        return false;
      }
    }
    if (targeted && unreachable(a,b,id)) return false;
    if (id===86 && (b.type==='땅' || b.extraType==='땅')) return false;
    const acc=accuracy(s,a,b,m);
    if (acc>=0 && !hits(acc,draw(100))) { action.accuracyMiss=true; return false; }
    if (x.lock && attack) delete x.lock;
    const bypass=has(id,'소리') || has(id,'분신 무시');
    if (!attack) {
      if (targeted && b.substitute && !bypass) return false;
      if (has(id,'반사 가능') && y.coat) [a,b]=[b,a];
      if (!secondary(s,a,b,id,draw)) return false;
      after(s,a,b,id,draw);
      if (id===18 || id===46) swap(s,b,id,draw);
      if (selfSwitch.includes(id) || id===575 && hasBench) swap(s,a,id,draw);
      return true;
    }

    if ([248,353].includes(id)) {
      const side = b===s.player ? 'player' : 'enemy';
      if (s.pending[side]) return false;
      s.pending[side]={actor:structuredClone(a),id,due:s.turn+2};
      return true;
    }
    if (previewFactor(s,a,b,m)===0) return false;
    if ([280,706,873].includes(id)) removeWalls(b);
    if (id===712) for (const k of stages) if (b[k]>0) { change(a,k,b[k]); b[k]=0; }
    const count=hitCount(id,draw,1+reserve(s,a).filter(f=>f.hp).length);
    const critStep=Number(has(id,'HighCrit'))+(x.focus ? 2 : 0)+Number(!!a.plugins?.includes('급소렌즈'));
    let total=0, actual=0;
    const reduction=fixedDamage(id)?1:guardFactor(b);
    for (let i=0;i<count && b.hp && a.hp;i++) {
      if (i && has(id,'타격별 명중 판정') && acc>=0 && !hits(acc,draw(100))) { action.accuracyMiss=true; break; }
      const critical=!fixedDamage(id) && !b.team.lucky && (!!x.laser || has(id,'CritOnly') || critStep>=3 || draw([24,8,2][critStep]!)===0);
      const value=calculate(s,a,b,m,draw,fixedDamage(id) ? 100 : 85+draw(16),critical,i,b.substitute&&!bypass?1:reduction);
      if (!value) {
        if (id===217 && b.type!=='고스트') { heal(b,b.maxHp/4); return true; }
        return false;
      }
      action.hit=true;
      if (b.substitute && !bypass) {
        const absorbed=Math.min(b.substitute,value);
        b.substitute-=absorbed;
        if(count>1)(action.strikes??=[]).push({hp:b.hp,damage:absorbed,critical,shield:true});
        total+=absorbed;
        continue;
      }
      const adjusted=segmentDamage(b,value);
      let minimum=shield===203 || [206,610].includes(id) ? 1 : 0;
      if(!minimum && adjusted>=b.hp && !b.survived && b.plugins?.includes('불굴')){
        minimum=1;b.survived=true;
      }
      const dealt=Math.min(adjusted,Math.max(0,b.hp-minimum));
      b.hp-=dealt;
      if(count>1)(action.strikes??=[]).push({hp:b.hp,damage:dealt,critical});
      if(critical)action.critical=true;
      total+=dealt; actual+=dealt;
      b.strikes++;
      y.taken=actual;
      if (m.category==='물리') y.physical=1;
      else y.special=1;
      log.push(m.name+' · '+(critical ? '급소 ' : '')+dealt+' 피해');
      if (y.rage) change(b,'attackStage',1);
      if (contact && foe===690 && !y.acted) condition(s,a,'화상',draw);
      if (b.status==='얼음' && m.type==='불꽃') cure(b);
      if (b.hp) secondary(s,a,b,id,draw);
      if (!b.hp) {
        if (y.bond) a.hp=0;
        if (y.grudge) {
          const slot=a.slots.find(t=>t.id===id);
          if (slot) slot.pp=0;
        }
      }
    }
    if(actual&&a.hp){
      if(a.plugins?.includes('흡수'))heal(a,Math.max(1,Math.floor(actual/8)));
      if(a.plugins?.includes('충격파')&&!a.shockUsed&&b.hp){change(b,'speedStage',-1,true);a.shockUsed=true;}
      if(a.trait==='디지털 해저드'&&!a.traitUses){change(a,'attackStage',1);change(a,'defenseStage',-1);a.traitUses=1;}
      if(a.trait==='응급'&&!a.traitUses&&a.hp*2<=a.maxHp){heal(a,a.maxHp/4);a.traitUses=1;}
    }
    if(actual && reduction<1)b.traitUses=1;
    if(actual&&contact&&b.plugins?.includes('가시갑옷'))lose(a,a.maxHp/8);
    if(actual&&b.hp&&!b.effects.healBlock&&b.plugins?.includes('신비열매')&&(previewFactor(s,a,b,m)??0)>1){
      eat(b,b,'신비열매');
    }
    if(actual && b.hp && b.trait==='축전' && m.type==='전기')change(b,'speedStage',1);
    if (actual || !total) after(s,a,b,id,draw);
    if (has(id,'HitHeal') && total) heal(a,total*(id===733 ? 1 : [577,613].includes(id) ? .75 : .5));
    if (id===165) lose(a,a.maxHp/4);
    else if ([720,796,835].includes(id)) lose(a,a.maxHp/2);
    else if (has(id,'Recoil') && total) lose(a,total/([36,66,528,543].includes(id) ? 4 : [457,617].includes(id) ? 2 : 3));
    if (m.type==='전기') delete x.charge;
    if (has(id,'Recharge')) x.recharge=2;
    if (rampage.includes(id)) {
      if (!continuation) x.remaining=2+draw(2);
      if (--x.remaining!>0) a.forced=id;
      else confuse(s,a,draw);
    }
    if ([205,301].includes(id) && (!continuation || a.repeat<4)) a.forced=id;
    if ([369,521,812].includes(id) && hasBench && a.hp) {
      if(a!==s.player||!s.manualReplacement)swap(s,a,id,draw);
      else if(b.hp||s.enemyBench.some(f=>f.hp))s.pivot={moveId:id};
    }
    if ([509,525].includes(id) && !b.boss && !y.root && b.hp && actual) swap(s,b,id,draw);
    return true;
  }

  function act(a:Fighter,b:Fighter,id:number) {
    if (!a.hp || !b.hp || ![s.player,s.enemy].includes(a)) return;
    const x=a.effects;
    const side=a===s.player ? 'player':'enemy';
    const continuation=!!(a.charge || a.forced);
    a.charge=a.forced=0;
    delete x.bond; delete x.grudge; delete x.exposedHit;
    const slot=a.slots.find(t=>t.id===id);
    if (blocked(a,id,!continuation && id!==165 && !slot?.pp)) {
      log.push(a.name+' · 행동 불가');
      a.protections=0;
      x.acted=1; x.turns=(x.turns ?? 0)+1;
      return;
    }
    if (slot && id!==165 && !continuation) slot.pp--;
    if (!has(id,'Protect')) a.protections=0;
    if (id!==99) delete x.rage;
    const called=callers.includes(id);
    const selected=called && (id!==214 || a.status==='잠듦') ? call(a,b,id) : called ? undefined : id;
    const action:Action={side,command:id,hit:false,missed:false,moveId:selected ?? id,player:s.player,enemy:s.enemy};
    if (id===689 && selected) action.side=side==='player' ? 'enemy':'player';
    const success=!!selected && (id===689 ? execute(b,a,selected,action,false) : execute(a,b,selected,action,continuation));
    if (selected && [120,153,802].includes(selected)) a.hp=0;
    if (!success) {
      action.missed=true;
      if (selected && has(selected,'MissEffect')) lose(a,a.maxHp/2);
      log.push(move(id).name+' · 실패 또는 빗나감');
    }
    if ([s.player,s.enemy].includes(a)) {
      a.failed=!success;
      a.repeat=success ? a.last===id ? a.repeat+1 : 1 : 0;
      a.last=id;
      if (!a.used.includes(id)) a.used.push(id);
      x.turns=(x.turns ?? 0)+1;
      x.acted=1;
    }
    triggerItems(a);triggerItems(b);
    s.last=selected ?? id;
    actions.push(structuredClone(action));
  }

  if (pivot && !isMove && 'switchTo' in command) {
    delete s.pivot;
    swap(s,player,pivot.moveId,draw,command.switchTo);
    if(pivot.enemyMove!==undefined)act(enemy,s.player,pivot.enemyMove);
  } else if (!isMove) {
    const free='switchTo' in command && player.plugins?.includes('긴급 전송')&&!player.transferUsed;
    if(free)player.transferUsed=true;
    if ('switchTo' in command) swap(s,player,0,draw,command.switchTo);
    s.player.effects.acted=1;
    if(!free)act(enemy,s.player,enemyId);
  } else if (first==='player') {
    act(player,s.enemy,playerId);
    if(s.pivot){
      if(enemy.hp)s.pivot.enemyMove=enemyId;
      return {next:s,log,actions};
    }
    act(enemy,s.player,enemyId);
  } else {
    act(enemy,s.player,enemyId);
    act(player,s.enemy,playerId);
  }
  if(s.pivot)return {next:s,log,actions};
  if (s.player.hp && s.enemy.hp) {
    endTurn(s,draw);
    triggerItems(s.player);triggerItems(s.enemy);
    for(const f of s.playerBench)if(f.hp&&f.plugins?.includes('예비 전원'))heal(f,f.maxHp*.08);
    endTrait(s.player);endTrait(s.enemy);
    if(s.player.hp && s.player.plugins?.includes('재생')) heal(s.player,s.player.maxHp*.05);
  }
  for (const side of ['player','enemy'] as const) {
    while (!s[side].hp && reserve(s,s[side]).some(f=>f.hp)) {
      const team=s[side].team;
      team.fainted=(team.fainted ?? 0)+1;
      team.revenge=1;
      if (side==='player' && s.manualReplacement) break;
      swap(s,s[side],0,draw);
    }
  }
  s.result=!s.player.hp && !s.playerBench.some(f=>f.hp) ? '패배' : !s.enemy.hp ? '승리':'진행';
  if (s.result==='진행') s.turn++;
  if (s.result==='패배') s.bonus=0;
  return {next:s,log,actions};
}
