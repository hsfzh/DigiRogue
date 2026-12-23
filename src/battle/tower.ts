import {firstAgumon,recordScan} from './individual';
import type {Stats} from '../content/catalog';
import {incubate} from './eggs';
import {enterTrait,traitFor} from './traits';
import {cap,foeLevel,guardian,wild,zone} from './encounters';
import {prepareRoutes} from './evolution';
import { gearPool,amount,count,grant,market,rebuild,scanners,use,reroll,type Scanner,type Market } from './loot';
import data from '../../data/game.json';
import { move, species } from '../content/catalog';
import { calculate } from '../battle/power';
import { chooseEnemy, fighter, replaceFainted, resolveTurn, training, type Battle, type Action } from '../battle/turn';
import type { Fighter } from '../battle/rules';

export const starters = data.species.filter(f=>f.starter);
const forestWild = data.species.filter(f=>f.stage===0 && !f.boss);
export const lastFloor = 100;
export type Room='일반전'|'엘리트'|'특별 상점'|'사건'|'보물'|'침식된 방'|'안전 거점';
export interface Run {
  battle: Battle;
  phase: '준비'|'전투'|'영입'|'정비'|'패배'|'선택'|'거점'|'클리어';
  starter?:string;
  guardians?:Record<number,string>;
  schedule?:boolean;
  elite?:boolean;
  room?:Room;
  special?:string[];
  rested?:boolean;
  event?:number;
  exchanged?:boolean;
  lab?:{key:string;choices:string[]};
  jogress?:{instance:number;partner:number;from:string;to:string;mate:string}[];
  rate?:1|2;
  floor:number;
  bits:number;
  scans:number;
  failures:number;
  patches:number;
  cores:number;
  chips:number;
  active:number[];
  candidate?: Fighter;
  reward:number;
  claimedItem?:string;
  scanned:boolean;
  scanReport?:{before?:Stats};
  escaped?:boolean;
  market?:Market;
  inventory?:Record<string,number>;
  summary?:string;
  backupUsed?:boolean;
}
export interface Save {
  version:1;
  unlocked:string[];
  owned?:string[];
  clears?:{starter:string;party:string[];bits:number}[];
  eggs?:{id:string;wins:number;study?:boolean}[];
  tickets?:number;
  starterTicketsGranted?:boolean;
  starterIV?:Record<string,Stats>;
  fragments?:number;
  research?:Record<string,number>;
  duplicates?:Record<number,number>;
  hatches?:string[];
  run?:Run;
}
export const members=(s:Battle)=>[s.player,...s.playerBench];

export function roll(s:Battle,limit=1) {
  let x=s.seed || 1;
  x^=x<<13; x^=x>>>17; x^=x<<5;
  s.seed=x>>>0;
  return s.seed/4294967296*limit;
}

function create(s:Battle,id:string,level:number,instance:number,registered?:Stats) {
  const iv=()=>Math.floor(roll(s,32));
  const unit=fighter(id,level,registered??{hp:iv(),attack:iv(),defense:iv(),spAttack:iv(),spDefense:iv(),speed:iv()});
  unit.instance=instance;
  return unit;
}

export function begin(id:string,unlocked:string[],seed:number,latent=false,registered?:Stats):Run {
  if (!unlocked.includes(id) || !species(id).starter) throw new Error('잠긴 파트너');
  const battle=training();
  battle.manualReplacement=true;
  battle.seed=seed || 1;
  battle.player=create(battle,id,5,0,registered??(id==='agumon'?firstAgumon:undefined));
  battle.player.boss=false;
  battle.player.latent=latent;
  battle.player.trait=traitFor(id,latent);
  battle.levelCap=12;
  return {battle,starter:id,schedule:roll(battle)<.5,guardians:{10:guardian(10,()=>roll(battle))},phase:'준비',floor:1,bits:100,scans:3,failures:0,patches:2,cores:1,chips:0,
    active:[],reward:0,scanned:false};
}

export function lead(run:Run,index:number) {
  if (!['준비','정비','거점'].includes(run.phase)) throw new Error('정비 중에만 선발을 정할 수 있다');
  const b=run.battle;
  const next=b.playerBench[index];
  if (!next?.hp) throw new Error('선발 불가');
  b.playerBench[index]=b.player;
  b.player=next;
}

export function advance(run:Run) {
  if(run.phase!=='정비'||run.market) throw new Error('진행할 수 없는 상태');
  if(run.floor===lastFloor) return;
  if(!run.battle.player.hp) lead(run,run.battle.playerBench.findIndex(f=>f.hp>0));
  delete run.claimedItem;
  const next=run.floor+1;
  if([3,5,7,9].includes(next%10)){
    run.floor=next;
    run.phase='선택';
    run.room=undefined;
    run.elite=false;
    run.rested=false;run.exchanged=false;delete run.lab;
    if(next%10===9)run.room='안전 거점';
    return;
  }
  enter(run);
}

export function prepare(run:Run){
  prepareRoutes(run,()=>roll(run.battle));
}

export function enter(run:Run) {
  if(run.market) throw new Error('먼저 보상을 선택해 주세요');
  run.escaped=false;
  for(const f of members(run.battle)) f.sync=!!count(run,'동기화');
  if (run.phase==='정비' && run.floor<lastFloor) run.floor++;
  else if (run.phase!=='준비'&&run.phase!=='선택') throw new Error('입장할 수 없는 층');
  const b=run.battle;
  if (!b.player.hp) throw new Error('선발을 선택해 주세요');
  const floor=run.floor;
  const random=()=>roll(b);
  const boss=floor%10===0;
  run.elite=run.phase==='선택'&&(run.room==='엘리트'||run.room==='침식된 방');
  if(run.phase!=='선택')delete run.room;
  b.levelCap=cap(floor);
  const end=zone(floor)*10;
  (run.guardians??={})[end]??=guardian(end,random);
  const level=foeLevel(floor,random,run.elite);
  Object.assign(b,{field:{},pending:{},terrain:'',weather:'',bonus:0,last:0,turn:1,result:'진행'});
  const owned=new Set(members(b).map(f=>f.speciesId));
  let history:string[];
  if (floor===1) {
    const pool=forestWild.filter(row=>{
      if (owned.has(row.id)) return false;
      const target=fighter(row.id,level,b.player.iv);
      return b.player.slots.some(({id,pp})=>{
        const m=move(id);
        if (!pp || id===165 || m.category==='변화' || [138,173,255,264,387,389,562,704,798,809,909,918].includes(id)) return false;
        if (id===682 && b.player.type!=='불꽃' || id===892 && b.player.type!=='전기' ||
            id===485 && b.player.type!==target.type) return false;
        return calculate(b,b.player,target,m,()=>0,85)>0;
      });
    });
    if(!pool.length)throw new Error('첫 조우에 유효한 공격 기술이 없습니다.');
    history=[pool[Math.floor(roll(b,pool.length))]!.id];
  } else if(boss)history=[run.guardians[end]!];
  else history=wild(floor,new Set(members(b).map(f=>f.history?.[0]??f.speciesId)),random,run.elite);
  const enemy=create(b,history.at(-1)!,level,floor);
  enemy.history=history;
  enemy.boss=boss;
  if(boss){
    // 첫 수호자는 기본 능력치, 중간 수호자는 HP만 강화한다.
    const hpBonus=floor===10?100:floor===lastFloor?125:110;
    enemy.hp=enemy.maxHp=Math.floor(enemy.maxHp*hpBonus/100);
  }else if(run.elite){
    enemy.hp=enemy.maxHp=Math.floor(enemy.maxHp*140/100);
  }
  if(run.elite||floor===lastFloor){
    for(const key of ['attack','spAttack','defense','spDefense','speed'] as const){
      if(boss||key==='attack'||key==='spAttack')enemy.initial[key]=enemy[key]=Math.floor(enemy[key]*110/100);
    }
  }
  b.enemy=enemy;
  if(b.player.trait){
    enemy.trait=traitFor(enemy.speciesId);
    enterTrait(b.player,enemy);
    enterTrait(enemy,b.player);
  }
  run.active=[b.player.instance];
  run.failures=0;
  run.scanned=false;
  delete run.scanReport;
  run.phase='전투';
}

export function canScan(run:Run) {
  const {player,enemy}=run.battle;
  return run.phase==='전투' && scanners.some(k=>amount(run,k)>0) && enemy.hp>0 && !enemy.boss &&
    species(enemy.speciesId).stage<4 && player.hp>0 && !player.charge && !player.forced && !player.effects.recharge;
}

export function scanChance(run:Run,key:Scanner='기본 스캐너') {
  const f=run.battle.enemy;
  return Math.max(5,Math.min(95,Math.floor(30+15*scanners.indexOf(key)+5*count(run,'분석 렌즈')-10*species(f.speciesId).stage+60*(1-f.hp/f.maxHp)+(f.status ? 10 : 0)+Math.min(15,run.failures*5))));
}

const partyXpBonuses:Record<string,number>={
  '경험치 공유':20,'경험치 부적':25,'고급 경험치 부적':60,'황금 경험치 부적':100
};

function settle(save:Save) {
  const run=save.run!;
  const s=run.battle;
  const eligible=members(s).filter(f=>f.hp&&f.level<s.levelCap);
  const cooperation=run.active.length>1?count(run,'협동 학습'):0;
  const base=run.floor===100?450:[65,150,230,300][species(s.enemy.speciesId).stage]!;
  const source=base*s.enemy.level/5+1;
  const shares=eligible.map(f=>{
    const bonus=run.active.includes(f.instance)?cooperation:0;
    let xp=source*(100+20*bonus)/100;
    for(const k of f.plugins??[]) {
      if(k==='학습 플러그인') xp=Math.floor(xp*140/100);
      if(k==='황금 학습 플러그인') xp=Math.floor(xp*2);
    }
    return Math.floor(xp);
  });
  const avg=eligible.reduce((sum,f)=>sum+f.level,0)/eligible.length;
  const split=Math.floor(shares.reduce((a,b)=>a+b,0)/Math.max(1,eligible.filter(f=>f.level<=avg).length));
  const report:string[]=[];
  function finish(f:Fighter) {
    let xp=shares[eligible.indexOf(f)]??0;
    if(eligible.includes(f))xp+=((f.level<=avg?split:0)-xp)*.2*count(run,'균형 모듈');
    for(const [key,num] of Object.entries(run.inventory??{})){
      const bonus=partyXpBonuses[key];
      if(bonus)xp=Math.floor(xp*(100+bonus*num)/100);
    }
    const exp=Math.max(f.experience,Math.min(s.levelCap**3,f.experience+Math.floor(xp)));
    let level=f.level;
    while(level<s.levelCap && (level+1)**3<=exp) level++;
    if(exp>f.experience)report.push(f.name+' +'+(exp-f.experience)+(level!==f.level?' Lv.'+level:''));
    const unit=rebuild(f,level);
    unit.experience=exp;
    if(f.status==='맹독')unit.counter=0;
    if(s.enemy.boss){
      unit.hp=unit.maxHp;unit.status=null;unit.counter=0;
      for(const t of [...unit.slots,...unit.learned??[]])t.pp=move(t.id).pp;
    }else if(f.hp)unit.hp=Math.min(unit.maxHp,unit.hp+Math.max(1,Math.floor(unit.maxHp*(10+4*count(run,'자동 복구'))/100)));
    return unit;
  }
  s.player=finish(s.player);
  s.playerBench=s.playerBench.map(finish);
  const z=zone(run.floor);
  const fixed=s.enemy.boss?100+15*z:run.elite?50+10*z:25+5*z;
  run.reward=Math.floor(fixed*(100+15*count(run,'데이터 압축'))/100)+Math.floor(fixed*s.bonus);
  if([8,25].includes(run.floor)&&count(run,'경험치 공유')<5){grant(run,'경험치 공유',1);report.push('경험치 공유 +1');}
  run.bits+=run.reward;
  incubate(save,report);
  if(s.enemy.boss){
    save.tickets=(save.tickets??0)+1;
    report.push('뽑기권 +1');
    if(run.floor<100){
      const advanced=run.schedule?[20,50,80]:[30,60,90];
      const key=advanced.includes(run.floor)?'고급 경험치 부적':'경험치 부적';
      const qty=run.floor===10?2:1;
      grant(run,key,qty);report.push(key+' +'+qty);
    }
    if([50,80].includes(run.floor)){run.chips++;report.push('조그레스 칩 +1');}
  }
  if(run.room==='침식된 방'){
    const pool=gearPool(run,2),key=pool[Math.floor(roll(s,pool.length))]!;
    grant(run,key,1);report.push(key);
  }
  run.summary=report.join(' · ');
  if(run.floor===lastFloor){
    run.phase='클리어';
    (save.clears??=[]).push({starter:run.starter??s.player.history?.[0]??s.player.speciesId,party:members(s).map(f=>f.speciesId),bits:run.bits});
    return;
  }
  prepare(run);
  if(!run.candidate) run.market=market(run,()=>roll(s));
  run.phase=run.candidate ? '영입':'정비';
  if (run.candidate && members(s).length<4) recruit(run,members(s).length);
}

export function recruit(run:Run,slot:number|null) {
  if (run.phase!=='영입' || !run.candidate) throw new Error('영입 후보 없음');
  const b=run.battle;
  if (slot!==null) {
    if (!Number.isInteger(slot) || slot<0 || slot>3 || slot>members(b).length) throw new Error('잘못된 자리');
    for(const key of members(b)[slot]?.plugins??[]) grant(run,key,1);
    if (slot===0) b.player=run.candidate;
    else b.playerBench[slot-1]=run.candidate;
  }
  delete run.candidate;
  prepare(run);
  run.market=market(run,()=>roll(b));
  run.phase='정비';
}

export function refresh(run:Run){reroll(run,()=>roll(run.battle));}
export function canEscape(run:Run){
  const {player:p,enemy,field}=run.battle;
  const x=p.effects;
  return run.phase==='전투'&&!enemy.boss&&!!p.hp&&!p.forced&&!p.charge&&!x.recharge&&!x.root&&!field.lock&&
    (!(x.trapped||x.bind||x.octo)||p.type==='고스트');
}
export function escapeBattle(run:Run){
  if(!canEscape(run))throw new Error('도망 불가');
  const b=run.battle;
  b.player=rebuild(b.player);b.playerBench=b.playerBench.map(f=>rebuild(f));
  run.reward=0;run.escaped=true;run.phase='정비';
}

export type Input = number | 'scan' | {scanner:Scanner} | {item:string;index:number;slot?:number} | {switchTo:number};
export function takeTurn(save:Save,input:Input):Action[] {
  const run=save.run!;
  const b=run.battle;
  if (run.phase!=='전투') throw new Error('전투 중이 아닙니다');
  if (!b.player.hp) {
    if (typeof input!=='object'||!('switchTo' in input)) throw new Error('출전자 선택 필요');
    replaceFainted(b,input.switchTo);
    if (b.result==='패배') run.phase='패배';
    if (!run.active.includes(b.player.instance)) run.active.push(b.player.instance);
    return [];
  }
  const scanner=input==='scan'?scanners[0]:typeof input==='object'&&'scanner' in input?input.scanner:null;
  if (scanner && (!canScan(run)||!scanners.includes(scanner)||!amount(run,scanner))) throw new Error('스캔 불가');
  if (typeof input==='object'&&'item' in input) use(run,input.item,input.index,input.slot);
  const enemy=chooseEnemy(b);
  if (scanner) {
    grant(run,scanner,-1);
    if (Math.floor(roll(b,100))<scanChance(run,scanner)) {
      const f=b.enemy;
      const candidate=fighter(f.speciesId,f.level,f.iv);
      candidate.instance=f.instance;
      if(b.player.trait)candidate.trait=traitFor(f.speciesId);
      candidate.history=f.history;
      candidate.hp=Math.ceil(candidate.maxHp/2);
      run.candidate=candidate;
      run.scanned=true;
      run.scanReport={before:recordScan(save,f.speciesId,f.iv)};
      if (!save.unlocked.includes(f.speciesId)) save.unlocked.push(f.speciesId);
      b.result='승리';
      settle(save);
      return [];
    }
    run.failures++;
  }
  if (typeof input==='object'&&'switchTo' in input) {
    const arriving=b.playerBench[input.switchTo]!;
    if (!run.active.includes(arriving.instance)) run.active.push(arriving.instance);
  }
  const {next,actions}=resolveTurn(b,typeof input==='number'||typeof input==='object'&&'switchTo' in input ? input:{scanFailed:true},enemy);
  if(next.result==='패배'&&count(run,'백업 시스템')&&!run.backupUsed){
    run.backupUsed=true;
    next.player.hp=Math.ceil(next.player.maxHp/2);
    next.result=next.enemy.hp?'진행':'승리';
    if(next.enemy.hp)next.turn++;
  }
  run.battle=next;
  if (!run.active.includes(next.player.instance)) run.active.push(next.player.instance);
  if (next.result==='승리') settle(save);
  if (next.result==='패배') run.phase='패배';
  return actions;
}
