import {segmentDamage} from './guardian';
import {enterTrait} from './traits';
import { effectiveness, move } from '../content/catalog';
import type { Battle } from './turn';
import { type Fighter } from './rules';
import { boost, change, grounded, neutral, stages } from './stages';
import { calculate, currentMove, has, reserve, type Draw } from './power';
import { inflict, residual, type Status } from './status';

const ailments = new Map<number, Status>();
function register(status:Status, ids:number[]) {
  for (const id of ids) ailments.set(id,status);
}
register('독',[40,41,77,123,124,139,188,342,398,440,441,482,672,801,839,866,898]);
register('맹독',[92,305,919]);
register('마비',[9,34,78,84,85,86,87,122,137,192,209,225,340,344,395,422,435,550,553,609,730,734,847,899]);
register('잠듦',[47,79,95,142,147,320,464,547,897]);
register('화상',[7,52,53,126,172,221,257,261,299,394,424,436,503,517,545,551,554,592,735,780,815,844,848,896,902]);
register('얼음',[8,58,59,181,423,821]);

export const frostCure = [172,221,257,315,394,503,592,682,780,815,902];
export const weather:Record<number,string> = {201:'모래바람',240:'비',241:'쾌청',258:'싸라기눈',881:'눈',883:'눈'};
export const terrain:Record<number,string> = {580:'풀',581:'안개',604:'전기',678:'정신'};
export const walls:Record<number,string> = {54:'mist',113:'screen',115:'reflect',219:'safe',366:'tailwind',381:'lucky',694:'veil',736:'screen',737:'reflect'};
export const traps:Record<number,string> = {191:'spikes',390:'toxic',446:'rock',564:'web',830:'rock',845:'spikes'};

export function heal(a:Fighter, hp:number) {
  if (a.hp && !a.effects.healBlock) a.hp=Math.min(a.maxHp,a.hp+Math.max(1,Math.floor(hp)));
}
export function lose(a:Fighter, hp:number) {
  const amount=Math.min(a.hp,segmentDamage(a,Math.max(1,Math.floor(hp))));
  a.hp-=amount;
  return amount;
}
export function cure(a:Fighter) {
  a.status=null;
  a.counter=0;
}
export function condition(s:Battle,b:Fighter,status:Status,draw:Draw) {
  if (!b.hp || b.team.safe || status==='얼음' && s.weather==='쾌청' ||
      status==='잠듦' && b.effects.awake || grounded(b,s.field) &&
      (s.terrain==='안개' || s.terrain==='전기' && status==='잠듦')) return false;
  return inflict(b,status,100,draw);
}
export function confuse(s:Battle,b:Fighter,draw:Draw) {
  if (!b.effects.confusion && !b.team.safe && !(s.terrain==='안개' && grounded(b,s.field)))
    b.effects.confusion=2+draw(4);
}
function blocksSecondary(b:Fighter,id:number){
  return b.plugins?.includes('방진망토') && move(id).category!=='변화';
}

export function secondary(s:Battle,a:Fighter,b:Fighter,id:number,draw:Draw) {
  const chance=move(id).chance;
  const roll=(percent=chance)=>percent<0 || percent>=100 || draw(100)<percent;
  if ([503,592,815,902].includes(id) && b.status==='얼음') cure(b);
  if (blocksSecondary(b,id)) return true;
  const ailment=ailments.get(id);
  if (ailment && roll() && !condition(s,b,ailment,draw) && move(id).category==='변화' && id!==672) return false;
  if ((id===161 || id===827) && roll()) {
    const options:Status[]=id===161 ? ['화상','얼음','마비'] : ['독','마비','잠듦'];
    condition(s,b,options[draw(3)]!,draw);
  }
  if (id===290 && roll(30)) {
    if (s.terrain==='정신') change(b,'speedStage',-1,true);
    else if (s.terrain==='안개') change(b,'spAttackStage',-1,true);
    else if (!s.terrain) { if (!b.effects.acted) b.effects.flinch=1; }
    else condition(s,b,s.terrain==='풀' ? '잠듦':'마비',draw);
  }
  if (has(id,'Confuse') && roll() || id===914 && b.effects.raised) confuse(s,b,draw);
  if (has(id,'Flinch') && !b.effects.acted && roll(id===843 ? 30 : chance)) b.effects.flinch=1;
  if (id===807 && b.effects.raised) condition(s,b,'화상',draw);
  if (has(id,'Trap') && !b.effects.bind) b.effects.bind=4+draw(2);
  return true;
}

export function removeWalls(f:Fighter) {
  for (const key of ['reflect','screen','veil']) delete f.team[key];
}
function clearTraps(f:Fighter) {
  for (const key of ['rock','spikes','toxic','web']) delete f.team[key];
}
const boosts={'힘의열매':'attackStage','지혜열매':'spAttackStage','방패열매':'defenseStage','수호열매':'spDefenseStage','질풍열매':'speedStage'} as const;
const berry=(f:Fighter)=>f.plugins?.find(k=>k.endsWith('열매'));
export const hasBerry=(f:Fighter)=>f.item==='열매'||!!berry(f);
function discardBerry(f:Fighter,key=berry(f)){
  if(key)f.plugins=f.plugins?.filter(k=>k!==key);
  else if(f.item==='열매')delete f.item;
}
export function eat(owner:Fighter,f=owner,key=berry(owner)){
  if(!key&&owner.item!=='열매')return;
  discardBerry(owner,key);
  f.effects.ate=-1;
  if(key&&Object.hasOwn(boosts,key))change(f,boosts[key as keyof typeof boosts],1);
  else if(key==='정화열매')cure(f);
  else if(key==='충전열매'){
    const slot=f.slots.find(t=>!t.pp&&t.id!==165)??f.slots.find(t=>t.pp<move(t.id).pp);
    if(slot)slot.pp=Math.min(slot.pp+10,move(slot.id).pp);
  }else heal(f,f.maxHp/4);
}
export function triggerItems(f:Fighter){
  if(!f.hp||!f.plugins?.length)return;
  if(f.hp*3<=f.maxHp&&!f.effects.suppress){
    for(const [key,stat] of Object.entries(boosts))if(f.plugins.includes(key)&&f[stat]<6)eat(f,f,key);
  }
  if(f.status&&f.plugins.includes('정화열매'))eat(f,f,'정화열매');
  if(f.plugins.includes('복원허브')&&stages.some(k=>f[k]<0)){
    for(const k of stages)if(f[k]<0)f[k]=0;
    f.plugins=f.plugins.filter(k=>k!=='복원허브');
  }
  if(f.hp*2<=f.maxHp&&!f.effects.healBlock&&f.plugins.includes('회복열매'))eat(f,f,'회복열매');
  if(f.plugins.includes('충전열매')&&f.slots.some(t=>!t.pp&&t.id!==165))eat(f,f,'충전열매');
}
export function after(s:Battle,a:Fighter,b:Fighter,id:number,draw:Draw) {
  const blocked=blocksSecondary(b,id);
  const x=a.effects,y=b.effects,team=a.team;
  const bench=reserve(s,a);
  if (weather[id]) { s.weather=weather[id]!; s.field.weather=5; }
  if (terrain[id]) { s.terrain=terrain[id]!; s.field.terrain=5; }
  if (walls[id]) team[walls[id]!]=id===366 ? 4 : 5;
  if (traps[id]) {
    const key=traps[id]!;
    b.team[key]=Math.min(key==='spikes' ? 3 : key==='toxic' ? 2 : 1,(b.team[key] ?? 0)+1);
  }
  if ([6,603,606,874].includes(id) && a===s.player) s.bonus=Math.max(s.bonus,id===603 ? .3 : .2);
  if ([105,135,208,303,355,456].includes(id)) heal(a,a.maxHp/2);
  if ([234,235,236].includes(id)) heal(a,a.maxHp*(s.weather==='쾌청' ? 2/3 : s.weather ? .25 : .5));
  if ([215,312,740].includes(id)) for (const f of [a,...bench]) cure(f);
  if ([791,816,849].includes(id)) { heal(a,a.maxHp/4); if (id!==791) cure(a); }
  if ([229,866,882,432].includes(id)) clearTraps(a);
  if ([229,866].includes(id)) { delete x.seed; delete x.bind; }
  if ([882,432].includes(id)) clearTraps(b);
  if ([432,798,861].includes(id)) { delete s.field.terrain; s.terrain=''; }
  if (!blocked && [169,212,335,615,662,677,753,746].includes(id) && b.type!=='고스트') y.trapped=-1;
  if (!blocked && [180,826].includes(id)) {
    const slot=b.slots.find(t=>t.id===b.last);
    if (slot) slot.pp=Math.max(0,slot.pp-(id===180 ? 4 : 3));
  }
  if ([254,255,256].includes(id)) {
    if (id===256 && a.stock) heal(a,a.maxHp*[0,.25,.5,1][a.stock]!);
    for (const stat of ['defenseStage','spDefenseStage'] as const) change(a,stat,id===254 ? 1 : -a.stock);
    a.stock=id===254 ? Math.min(3,a.stock+1) : 0;
  }
  switch (id) {
    case 50: y.disabled=4; y.sealed=b.last; break;
    case 73: case 738: if (!blocked && b.type!=='풀') y.seed=-1; break;
    case 99: x.rage=-1; break;
    case 102: case 166: {
      if (b.last && ![102,166,165,144].includes(b.last) && !a.slots.some(t=>t.id===b.last)) {
        const slot=a.slots.find(t=>t.id===id);
        if (slot) {
          if (id===102) a.originalSlots ??= structuredClone(a.slots);
          slot.id=b.last; slot.pp=id===102 ? 5 : move(b.last).pp;
        }
      }
      break;
    }
    case 107: x.small=-1; break;
    case 111: x.curl=-1; break;
    case 116: x.focus=-1; break;
    case 144:
      a.originalSlots ??= structuredClone(a.slots);
      for (const stat of ['attack','defense','spAttack','spDefense','speed','type',...stages] as const)
        Object.assign(a,{[stat]:b[stat]});
      a.slots=b.slots.map(t=>({id:t.id,pp:5})); break;
    case 156: a.hp=a.maxHp; a.status='잠듦'; a.counter=3; break;
    case 160: if (a.slots[0]) a.type=move(a.slots[0].id).type; break;
    case 164: case 880:
      a.substitute=Math.max(1,Math.floor(a.maxHp/4)); lose(a,a.maxHp/(id===164 ? 4 : 2)); break;
    case 168: case 343:
      if((b.item||hasBerry(b))&&!a.item&&!hasBerry(a)&&draw(100)<30){
        if(b.item){a.item=b.item;delete b.item;}
        else{(a.plugins??=[]).push(berry(b)!);discardBerry(b);}
      }
      break;
    case 170: case 199: x.lock=2; break;
    case 171: if (b.status==='잠듦') y.nightmare=-1; break;
    case 174:
      if (a.type==='고스트') { lose(a,a.maxHp/2); y.curse=-1; }
      else { change(a,'attackStage',1); change(a,'defenseStage',1); change(a,'speedStage',-1); }
      break;
    case 176: if (b.last) {
      const types=['노말','불꽃','물','전기','풀','얼음','격투','독','땅','비행','에스퍼','벌레','바위','고스트','드래곤','악','강철','페어리']
        .filter(t=>t!==a.type && effectiveness(b.lastType || move(b.last).type,t)<1);
      if (types.length) a.type=types[draw(types.length)]!;
    } break;
    case 187: lose(a,a.maxHp/2); change(a,'attackStage',12); break;
    case 193: case 316: y.exposed=-1; break;
    case 194: x.bond=-1; break;
    case 195: if (!a.boss) x.perish ??=4; if (!b.boss) y.perish ??=4; break;
    case 213: y.attract ??=2; break;
    case 220: {
      const avg=Math.floor((a.hp+b.hp)/2);
      a.hp=Math.min(avg,a.maxHp); b.hp=Math.min(avg,b.maxHp); break;
    }
    case 227: y.encore=3; y.encored=b.last; break;
    case 259: y.torment=-1; break;
    case 262: case 515: a.hp=0; break;
    case 265: if (b.status==='마비') cure(b); break;
    case 268: x.charge=2; break;
    case 269: y.taunt=4; break;
    case 273: team.wish=2; team.wishHp=Math.floor(a.maxHp/2); break;
    case 275: x.root=-1; break;
    case 277: x.coat=1; break;
    case 281: if (!b.status) y.drowsy ??=2; break;
    case 282: if(b.item)delete b.item;else discardBerry(b); break;
    case 286: x.imprison=-1; break;
    case 287: case 850: if (a.status!=='얼음' && (id===850 || a.status!=='잠듦')) cure(a); break;
    case 288: x.grudge=-1; break;
    case 293: a.type=s.biomeType; break;
    case 300: s.field.mudSport=5; break;
    case 346: s.field.waterSport=5; break;
    case 355: x.roost=1; break;
    case 356: s.field.gravity=5; break;
    case 357: y.eye=-1; break;
    case 358: if (b.status==='잠듦') cure(b); break;
    case 361: case 461: a.hp=0; break;
    case 365: case 450: eat(b,a); break;
    case 375: if (a.status && condition(s,b,a.status,draw)) cure(a); break;
    case 377: y.healBlock=5; break;
    case 379: case 829: [a.attack,a.defense]=[a.defense,a.attack]; break;
    case 380: y.suppress=3; break;
    case 388: if (b.status==='잠듦') cure(b); y.awake=3; break;
    case 392: x.ring=-1; break;
    case 393: x.float=5; break;
    case 432: removeWalls(b); delete b.team.mist; delete b.team.safe; break;
    case 433: s.field.trickRoom=s.field.trickRoom ? 0 : 5; break;
    case 470: case 471: for (const stat of (id===470 ? ['defense','spDefense'] : ['attack','spAttack']) as (keyof Pick<Fighter,'attack'|'defense'|'spAttack'|'spDefense'>)[])
      a[stat]=b[stat]=Math.floor((a[stat]+b[stat])/2); break;
    case 477: y.telekinesis=y.float=3; break;
    case 479: case 614: if(blocked) break; y.grounded=-1; if ([19,340,507].includes(b.charge)) b.charge=0; break;
    case 487: delete b.extraType; b.type='물'; break;
    case 493: y.simple=3; break;
    case 505: heal(a,a.maxHp/2); break;
    case 510: discardBerry(b); break;
    case 513: a.type=b.type; a.extraType=b.extraType; break;
    case 565: if (!b.hp) change(a,'attackStage',3); break;
    case 567: b.extraType='고스트'; break;
    case 569: case 721: s.field.ion=1; break;
    case 571: b.extraType='풀'; break;
    case 582: y.electrify=1; break;
    case 587: s.field.lock=2; break;
    case 600: y.powder=1; break;
    case 659: heal(a,a.maxHp*(s.weather==='모래바람' ? 2/3 : .5)); break;
    case 664: if (b.status==='화상') cure(b); break;
    case 666: heal(a,a.maxHp*(s.terrain==='풀' ? 2/3 : .5)); break;
    case 673: x.laser=2; break;
    case 675: if(!blocked) y.silent=2; break;
    case 682: case 892: a.type=''; break;
    case 683: [a.speed,b.speed]=[b.speed,a.speed]; break;
    case 685: if (b.status) { cure(b); heal(a,a.maxHp/2); } break;
    case 687: if (y.acted) y.suppress=3; break;
    case 746: x.trapped=-1; break;
    case 747: eat(a); break;
    case 748: x.trapped=x.resolved=-1; break;
    case 749: y.tar=-1; break;
    case 750: delete b.extraType; b.type='에스퍼'; break;
    case 752: eat(a); eat(b); break;
    case 753: if (b.type!=='고스트') y.octo=-1; break;
    case 756: for (const key of [...Object.values(walls), ...Object.values(traps)]) {
      const old=a.team[key] ?? 0;
      a.team[key]=b.team[key] ?? 0; b.team[key]=old;
    } break;
    case 775: case 868: lose(a,a.maxHp/(id===775 ? 3 : 2)); break;
    case 862: x.exposedHit=-1; break;
    case 863: {
      const f=bench.find(f=>!f.hp);
      if (f) f.hp=Math.max(1,Math.floor(f.maxHp/2)); break;
    }
    case 864: if(!blocked) y.salt=-1; break;
    case 882: a.substitute=b.substitute=0; break;
    case 903: if(!blocked) y.slow=3; break;
    case 917: if(!blocked) y.healBlock=2; break;
  }
  boost(id,a,b,s,draw,blocked);
}

const values = new Set(['sealed','encored','fainted','wishHp','taken','guard','turns','stored','remaining','confusion','rock','spikes','web','toxic']);
function tick(map:Record<string,number>) {
  for (const [key,value] of Object.entries(map)) {
    if (values.has(key)) continue;
    if (value>0 && --map[key]! === 0) delete map[key];
  }
}
export function endTurn(s:Battle,draw:Draw) {
  for (const f of [s.player,s.enemy]) {
    if (s.weather==='모래바람' && !['강철','바위','땅'].includes(f.type) ||
        s.weather==='싸라기눈' && f.type!=='얼음') lose(f,f.maxHp/16);
  }
  for (const side of ['player','enemy'] as const) {
    const f=s[side], pending=s.pending[side];
    if (pending && pending.due<=s.turn) {
      const {actor,id}=pending;
      const m=currentMove(s,actor,f,id);
      const amount=calculate(s,actor,f,m,draw,85+draw(16),!f.team.lucky && draw(24)===0);
      if (amount>0) lose(f,amount);
      delete s.pending[side];
    }
    if (f.team.wish===1) heal(f,f.team.wishHp!);
    if (f.hp && f.item==='열매' && f.hp*2<=f.maxHp) eat(f);
  }
  for (const f of [s.player,s.enemy]) if (f.hp) residual(f);
  for (const f of [s.player,s.enemy]) {
    const other=f===s.player ? s.enemy:s.player;
    const x=f.effects;
    if (x.drowsy===1) condition(s,f,'잠듦',draw);
    if (x.seed && f.hp) heal(other,lose(f,f.maxHp/8));
    if (x.curse) lose(f,f.maxHp/4);
    if (x.nightmare && f.status==='잠듦') lose(f,f.maxHp/4);
    else delete x.nightmare;
    if (x.bind) lose(f,f.maxHp/8);
    if (x.salt) lose(f,f.maxHp/(['물','강철'].includes(f.type) ? 4 : 8));
    if (x.perish===1) f.hp=0;
    if (x.slow) change(f,'speedStage',-1,true);
    if (x.octo) { change(f,'defenseStage',-1,true); change(f,'spDefenseStage',-1,true); }
    if (x.root) heal(f,f.maxHp/16);
    if (x.ring) heal(f,f.maxHp/16);
    if (s.terrain==='풀' && grounded(f,s.field)) heal(f,f.maxHp/16);
    delete x.guard; delete x.taken;
    tick(x); tick(f.team);
  }
  tick(s.field);
  if (!s.field.weather) s.weather='';
  if (!s.field.terrain) s.terrain='';
}

export function swap(s:Battle, f:Fighter, id:number, draw:Draw, selected?:number) {
  const bench=reserve(s,f);
  const candidates=bench.filter(g=>g.hp);
  if (!candidates.length) return;
  const next=selected===undefined ? candidates[[18,46,509,525].includes(id) ? draw(candidates.length) : 0]! : bench[selected]!;
  if (!next?.hp) throw new Error('교체할 수 없는 개체');
  bench.splice(bench.indexOf(next),1,f);
  next.team=f.team;
  f.team={};
  if (id===226) {
    for (const k of stages) next[k]=f[k];
    for (const k of ['focus','ring','root','confusion','seed','curse']) if (f.effects[k]) next.effects[k]=f.effects[k]!;
  }
  if (id===880 || id===226) next.substitute=f.substitute;
  if (id===361 || id===461) {
    cure(next); next.hp=next.maxHp;
    if (id===461) for (const slot of next.slots) slot.pp=move(slot.id).pp;
  }
  delete f.extraType; delete f.lastType;
  if (f.originalSlots) { f.slots=f.originalSlots; delete f.originalSlots; }
  if (f.status==='맹독') f.counter=0;
  const opponent=f===s.player ? s.enemy:s.player;
  for (const k of ['bind','trapped','octo','attract']) delete opponent.effects[k];
  Object.assign(f,neutral,f.initial,{type:f.nativeType,effects:{},used:[],last:0,forced:0,charge:0,
    stock:0,substitute:0,protections:0,repeat:0,failed:false});
  if (s.player===f) s.player=next;
  else s.enemy=next;
  if (next.team.rock) lose(next,next.maxHp*effectiveness('바위',next.type)/8);
  if (grounded(next,s.field)) {
    if (next.team.spikes) lose(next,next.maxHp/[1,8,6,4][next.team.spikes]!);
    if (next.team.web) change(next,'speedStage',-1,true);
    if (next.type==='독') delete next.team.toxic;
    else if (next.team.toxic) condition(s,next,next.team.toxic===2 ? '맹독' : '독',draw);
  }
  enterTrait(next,opponent);
}
