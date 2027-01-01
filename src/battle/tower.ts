import {cure} from './effects';
import {planRival,rivalFloors,rivalOf,rivalTeam,type RivalPlan} from './rivals';
import {guardianBonus,segmentCount} from './guardian';
import {firstAgumon,recordScan} from './individual';
import type {Stats} from '../content/catalog';
import {incubate} from './eggs';
import {neutral,stages} from './stages';
import {enterTrait,traitFor} from './traits';
import {cap,foeLevel,drawEndlessBoss,guardian,wild,zone,regionOptions} from './encounters';
import {prepareRoutes,setMove} from './evolution';
import { partyLimit,partyXpBonuses,gearXpBonuses,cooperationXp,balanceXp,learnedMoves,preferredAttack,gearPool,amount,count,grant,market,rebuild,scanners,reroll,type Scanner,type Market } from './loot';
import data from '../../data/game.json';
import { move, species } from '../content/catalog';
import { calculate } from '../battle/power';
import { chooseEnemy, fighter, replaceFainted, resolveTurn, training, type Battle, type Action } from '../battle/turn';
import type { Fighter } from '../battle/rules';

export const starters = data.species.filter(f=>f.starter).map(f=>species(f.id));
const forestWild = data.species.filter(f=>f.stage===0 && !f.boss);
export const lastFloor = 100;
export type Room='일반전'|'엘리트'|'특별 상점'|'사건'|'보물'|'침식된 방'|'안전 거점';
export interface Run {
  leadStages?:{instance:number;values:typeof neutral};
  battle: Battle;
  phase: '준비'|'전투'|'영입'|'정비'|'패배'|'선택'|'거점'|'클리어';
  starter?:string;
  guardians?:Record<number,string>;
  region?:number;
  guaranteedRare?:boolean;
  schedule?:boolean;
  elite?:boolean;
  room?:Room;
  special?:string[];
  rested?:boolean;
  event?:number;
  exchanged?:boolean;
  lab?:{key:string;choices:string[]};
  jogress?:{instance:number;partner?:number;from:string;to:string;mate:string}[];
  rate?:1|2|3|4;
  settings?:Preferences;
  newBadges?:string[];
  rookie?:boolean;
  loop?:number;
  remainingBosses?:string[];
  rival?:string[];
  rivalPlan?:RivalPlan;
  phaseNumber?:number;
  research?:Record<string,number>;
  floor:number;
  bits:number;
  scans:number;
  failures:number;
  patches:number;
  cores:number;
  chips:number;
  legendaryCores?:number;
  knownRoutes?:string[];
  burstCores?:number;
  xAntibodies?:number;
  evolutionReward?:boolean;
  active:number[];
  candidate?: Fighter;
  reward:number;
  claimedItem?:string;
  scanned:boolean;
  growth?:{rows:LevelGain[];pending:{instance:number;id:number}[];reviewed?:boolean};
  scanReport?:{before?:Stats};
  escaped?:boolean;
  market?:Market;
  inventory?:Record<string,number>;
  summary?:string;
  backupUsed?:boolean;
}
interface LevelGain {
  instance:number;
  from:number;
  before:Stats;
  added:number[];
}
export function levelStats(f:Fighter):Stats {
  return {hp:f.maxHp,...f.initial};
}

export function recordGrowth(run:Run,previous:Fighter,unit:Fighter){
  const levelUp=unit.level>previous.level;
  if(!levelUp&&unit.speciesId===previous.speciesId)return;
  const known=new Set(learnedMoves(previous).map(t=>t.id));
  const added=learnedMoves(unit).filter(t=>!known.has(t.id)).map(t=>t.id);
  const pending=added.filter(id=>!unit.slots.some(t=>t.id===id));
  if(unit.speciesId!==previous.speciesId){
    const best=preferredAttack(unit,unit.nativeType===previous.nativeType?known:undefined);
    if(best){
      const index=pending.indexOf(best.id);
      if(index>=0)pending.splice(index,1);
      pending.unshift(best.id);
    }
  }
  if(!levelUp&&!pending.length)return;
  const growth:NonNullable<Run['growth']>=run.growth??={rows:[],pending:[]};
  if(levelUp)growth.rows.push({instance:unit.instance,from:previous.level,before:levelStats(previous),added});
  if(run.floor<lastFloor)for(const id of pending)growth.pending.push({instance:unit.instance,id});
  growth.reviewed=!growth.rows.length;
}

export function decideSkill(run:Run,slot?:number){
  const pending=run.growth?.pending;
  const entry=pending?.[0];
  if(!pending||!entry)throw new Error('교체할 기술이 없습니다');
  if(slot!==undefined){
    const index=members(run.battle).findIndex(f=>f.instance===entry.instance);
    setMove(run,index,slot,entry.id);
  }
  pending.shift();
  if(!pending.length)delete run.growth;
}

export interface Preferences {single?:boolean;quick?:boolean;repeat?:boolean;skipBag?:boolean}
export type GameMode='classic'|'endless';
export interface Save {
  activeMode?:GameMode;
  otherRun?:Run;
  settings?:Preferences;
  scannedCount?:Record<string,number>;
  hatched?:Record<string,number>;
  badges?:string[];
  rareScans?:string[];
  routes?:string[];
  best?:number;
  challengeBest?:number;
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
// 구버전은 100층 이후의 반복 횟수로 진행 중인 모드를 구분한다.
export function activeMode(save:Save):GameMode{
  return save.activeMode??(save.run?.loop?'endless':'classic');
}

export function modeRun(save:Save,mode:GameMode){
  return activeMode(save)===mode?save.run:save.otherRun;
}

export function selectMode(save:Save,mode:GameMode){
  if(activeMode(save)!==mode){
    [save.run,save.otherRun]=[save.otherRun,save.run];
  }
  save.activeMode=mode;
  if(save.run)save.run.settings=save.settings;
}

export const members=(s:Battle)=>[s.player,...s.playerBench];

// 이전 버전의 층 진입 저장본에도 새 부속성과 특성을 적용한다. 장착 기술과 PP는 유지한다.
export function syncPartnerData(run:Run){
  const b=run.battle;
  // 기존 파티는 장비 보정까지 다시 계산하고 HP, 기술, PP는 보존한다.
  for(const f of members(b)){
    const row=species(f.speciesId);
    if(row.base.attack===f.baseAttack&&row.base.defense===f.baseDefense)continue;
    const updated=rebuild(f);
    f.baseAttack=updated.baseAttack;
    f.baseDefense=updated.baseDefense;
    f.maxHp=updated.maxHp;
    f.hp=Math.min(f.hp,f.maxHp);
    for(const key of ['attack','spAttack','speed','defense','spDefense'] as const){
      f[key]=f.initial[key]=updated[key];
    }
  }
  for(const f of [...members(b),b.enemy,...b.enemyBench,run.candidate]){
    if(!f)continue;
    const type=species(f.speciesId).type;
    if(f.nativeType===type)continue;
    if(f.type===f.nativeType)f.type=type;
    f.nativeType=type;
    if(f.trait)f.trait=traitFor(f.speciesId,!!f.latent);
  }
}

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

export function scanRecruit(f:Fighter){
  const unit=fighter(f.speciesId,f.level,f.iv);
  unit.instance=f.instance;
  unit.boss=false;
  unit.history=f.history;
  unit.hp=Math.ceil(unit.maxHp/2);
  if(f.rare){
    unit.rare=unit.latent=true;
    equipRareMove(unit);
  }
  const best=preferredAttack(unit);
  if(best)unit.slots[0]=best;
  return unit;
}

function equipRareMove(f:Fighter){
  const skill=species(f.speciesId).learn.at(-1);
  if(skill&&!f.slots.some(t=>t.id===skill.id))f.slots.splice(3,1,{id:skill.id,pp:move(skill.id).pp});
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
  return {battle,starter:id,rivalPlan:planRival(seed),schedule:roll(battle)<.5,guardians:{10:guardian(10,()=>roll(battle))},phase:'준비',floor:1,bits:100,scans:3,failures:0,patches:2,cores:1,chips:0,burstCores:0,
    active:[],reward:0,scanned:false};
}

export function cost(save:Save,id:string){
  const price=species(id).starterCost;
  const n=save.research?.[id]??0;
  return Math.max(1,price-Number(n>=4)-Number(n>=6));
}
export function startingCost(save:Save){
  return save.run?members(save.run.battle).reduce((n,f)=>n+cost(save,f.speciesId),0):0;
}
export const starterBudget=10;
export function starterDraft(save:Save,draft:ReadonlyMap<string,boolean>){
  const current=save.run?members(save.run.battle).map(f=>f.speciesId):[];
  const ids=[...current,...draft.keys()];
  const used=ids.reduce((sum,id)=>sum+cost(save,id),0);
  const remaining=starterBudget-used;
  function blocked(id:string){
    if(current.includes(id))return '편성 중';
    if(draft.has(id))return '';
    if(!save.unlocked.includes(id)||!species(id).starter)return '잠김';
    if(save.run?.rookie&&species(id).stage)return '성장기 전용';
    if(ids.length>=partyLimit)return '인원 초과';
    return cost(save,id)>remaining?'코스트 부족':'';
  }
  return {ids,used,remaining,blocked};
}
export function addStarter(save:Save,id:string,latent=false,seed=1){
  const r=save.run,group=r?members(r.battle):[];
  const n=save.research?.[id]??0;
  if((r&&r.phase!=='준비')||!save.unlocked.includes(id)||!species(id).starter||group.length>=partyLimit||
    group.some(f=>f.speciesId===id)||startingCost(save)+cost(save,id)>starterBudget||latent&&n<3&&!save.rareScans?.includes(id)||r?.rookie&&species(id).stage)throw new Error('편성 불가');
  const iv=save.starterIV?.[id];
  const run=save.run??=begin(id,save.unlocked,seed,latent,iv);
  run.settings=save.settings;
  run.research={...save.research};
  run.knownRoutes=[...save.routes??[]];
  const f=r?create(r.battle,id,5,Math.min(...group.map(p=>p.instance))-1,iv??(id==='agumon'?firstAgumon:undefined)):run.battle.player;
  f.trait=traitFor(id,latent);f.latent=latent;
  f.rare=save.rareScans?.includes(id);
  if(save.badges?.includes(id))f.plugins=['회복열매'];
  if(r)r.battle.playerBench.push(f);
  const bank=f.learned=learnedMoves(f);
  const future=species(id).learn.filter(t=>t.level>5);
  for(const t of [n>=1&&future[0],(n>=5||f.rare)&&future.at(-1)]){
    if(t&&!bank.some(x=>x.id===t.id))bank.push({id:t.id,pp:move(t.id).pp});
  }
}

export function tactic(floor:number){
  if(rivalFloors.includes(floor))return floor<45?'광각렌즈':floor<85?'반격장갑':'급소렌즈';
  if(floor%10||floor<30)return;
  return ['가시갑옷','방진망토','방탄조끼','연격밴드'][(floor/10-3)%4];
}
// Infinity는 저장 시 null로 바뀌므로 전투 상태에는 직렬화 가능한 값을 쓴다.
const unlimited=Number.MAX_SAFE_INTEGER;
export function prepareGuardian(run:Run){
  const end=zone(run.floor)*10;
  const guardians=run.guardians??={};
  const random=()=>roll(run.battle);
  run.battle.levelCap=run.loop?unlimited:cap(run.floor);
  if(!run.loop){
    guardians[end]=guardian(end,random,guardians[end]);
    return;
  }
  // 이전 버전에서 진행 중이던 무한 도전도 다음 예고부터 새 목록을 사용한다.
  if(!run.remainingBosses||!guardians[end]){
    guardians[end]=drawEndlessBoss(run.remainingBosses??=[],undefined,random);
  }
}

export function endless(run:Run){
  if(run.phase!=='클리어')throw new Error('클리어 필요');
  delete run.newBadges;
  const guardians=run.guardians??={};
  guardians[lastFloor]=drawEndlessBoss(run.remainingBosses??=[],guardians[lastFloor],()=>roll(run.battle));
  run.loop=(run.loop??0)+1;run.floor=90;run.phase='정비';advance(run);
}
export function lead(run:Run,index:number) {
  if (!['준비','정비','거점'].includes(run.phase)) throw new Error('정비 중에만 선발을 정할 수 있다');
  const b=run.battle;
  const next=b.playerBench[index];
  if (!next?.hp) throw new Error('선발 불가');
  delete run.leadStages;
  b.playerBench[index]=b.player;
  b.player=next;
}

export function advance(run:Run,region?:number) {
  if(run.phase!=='정비'||run.market||run.evolutionReward) throw new Error('진행할 수 없는 상태');
  if(run.floor===lastFloor) return;
  if(region!==undefined){
    if(run.floor%10||!regionOptions(run.battle.seed,run.region).includes(region))throw new Error('지역 선택 불가');
    run.region=region;
  }
  if(!run.battle.player.hp) lead(run,run.battle.playerBench.findIndex(f=>f.hp>0));
  delete run.claimedItem;
  delete run.growth;
  const next=run.floor+1;
  if(!rivalFloors.includes(next)&&[3,5,7,9].includes(next%10)){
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

// 수호자와 라이벌은 배운 기술 중 안정적으로 쓸 수 있는 공격기를 두 칸까지 확보한다.
function prepareOpponent(f:Fighter){
  const attacks=learnedMoves(f).map(t=>move(t.id)).filter(m=>
    m.category!=='변화'&&m.power>0&&m.power<=130&&
    ![138,173,206,252,255,264,387,389,485,515,562,682,704,798,809,892,909,918].includes(m.id));
  const score=(m:typeof attacks[number])=>m.power*(m.type===f.type?1.5:1)*
    (m.category==='물리'?f.attack:f.spAttack)*(m.accuracy<0?100:m.accuracy);
  attacks.sort((a,b)=>score(b)-score(a));
  const first=attacks[0];
  if(!first)return;
  const second=attacks.find(m=>m.type!==first.type);
  const preferred=[first,...(second?[second]:[])].map(m=>({id:m.id,pp:m.pp}));
  f.slots=[...preferred,...f.slots.filter(t=>!preferred.some(m=>m.id===t.id))].slice(0,4);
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
  b.region=run.region;
  const random=()=>roll(b);
  const boss=floor%10===0;
  run.elite=run.phase==='선택'&&(run.room==='엘리트'||run.room==='침식된 방');
  if(run.phase!=='선택')delete run.room;
  const end=zone(floor)*10;
  prepareGuardian(run);
  // 무한 도전은 10층마다 5레벨씩 상승한다. 일반전은 보스보다 조금 낮게 시작한다.
  const level=run.loop
    ?100+5*run.loop-Math.ceil((lastFloor-floor)/2)+(run.elite?2:0)
    :foeLevel(floor,random,run.elite);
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
  } else if(boss)history=[run.guardians![end]!];
  else history=wild(floor,random,run.elite,run.region);
  run.rivalPlan=rivalOf(run);
  const rivals=rivalTeam(floor,run.rivalPlan);
  run.rival=rivals.length?rivals:undefined;
  run.phaseNumber=1;
  b.enemyBench=[];
  // 성장기 도전은 진화가 제한되므로 기존 난이도를 유지한다.
  const rivalScale=run.rookie?Math.min(.87,.8+Math.max(0,floor-10)*.0015)
    :Math.min(.98,.8+Math.max(0,floor-10)*.005);
  const instance=floor+100*(run.loop??0);
  if(rivals.length){
    history=[rivals[0]!];
    b.enemyBench=rivals.slice(1).map((id,i)=>{
      const unit=create(b,id,Math.max(2,Math.floor(level*rivalScale)),10000+instance*6+i);
      unit.trait=traitFor(id);
      return unit;
    });
  }
  const enemy=create(b,history.at(-1)!,rivals.length?Math.max(2,Math.floor(level*(rivalScale+.05))):level,instance);
  if(floor>1&&!boss&&!rivals.length&&(run.guaranteedRare||random()<(run.elite ? .08 : .02))){
    delete run.guaranteedRare;
    const iv=enemy.iv;
    const keys=Object.keys(iv) as (keyof Stats)[];
    for(let i=0;i<2;i++)iv[keys.splice(Math.floor(random()*keys.length),1)[0]!]=31;
    Object.assign(enemy,fighter(enemy.speciesId,level,iv),{instance,rare:true,latent:true});
    equipRareMove(enemy);
  }
  enemy.history=history;
  enemy.boss=boss;
  if(boss){
    const hpBonus=guardianBonus(floor,run.rookie).hp;
    enemy.hp=enemy.maxHp=Math.floor(enemy.maxHp*hpBonus/100);
  }else if(run.elite){
    enemy.hp=enemy.maxHp=Math.floor(enemy.maxHp*(run.rookie?140:132)/100);
  }
  if(run.elite||floor===lastFloor){
    const statBonus=floor===lastFloor||run.rookie?110:106;
    for(const key of ['attack','spAttack','defense','spDefense','speed'] as const){
      if(boss||key==='attack'||key==='spAttack')enemy.initial[key]=enemy[key]=Math.floor(enemy[key]*statBonus/100);
    }
  }
  if(run.loop)for(const foe of [enemy,...b.enemyBench]){
    // 레벨과 능력치가 동시에 무한히 곱해지지 않도록 추가 보정은 최대 15%.
    const scale=1+Math.min(.15,.015*run.loop);
    foe.hp=foe.maxHp=Math.floor(foe.hp*scale);
    for(const k of ['attack','spAttack','defense','spDefense','speed'] as const)foe.initial[k]=foe[k]=Math.floor(foe[k]*scale);
  }
  if(boss||(!run.rookie&&rivals.length&&floor>=20)){
    for(const foe of [enemy,...b.enemyBench]){
      if((!run.rookie&&floor>=20)||floor===lastFloor)prepareOpponent(foe);
      // 85층부터는 연속으로 상대하는 예비 멤버의 강화 배율을 선봉보다 낮춘다.
      const reserve=!boss&&floor>=85&&foe!==enemy;
      if(!boss&&floor>=45)foe.hp=foe.maxHp=Math.floor(foe.maxHp*(reserve?1.06:floor>=65?1.16:1.08));
      const scale=boss?guardianBonus(floor,run.rookie).offense:reserve?1.04:floor>=65?1.08:floor>=45?1.05:1;
      if(scale!==1)for(const key of ['attack','spAttack','speed'] as const)
        foe.initial[key]=foe[key]=Math.floor(foe[key]*scale);
    }
  }
  if(!run.rookie&&!boss&&!rivals.length&&!enemy.rare&&floor>=51)prepareOpponent(enemy);
  // 성장기 전용 파티는 진화로 얻는 능력치가 없다. 레벨과 경험치는 유지한다.
  if(run.rookie)for(const foe of [enemy,...b.enemyBench]){
    const scale=floor===100 ? .90 : [1,.86,.72,.69,.62][species(foe.speciesId).stage]!;
    if(scale===1)continue;
    foe.hp=foe.maxHp=Math.floor(foe.maxHp*scale);
    for(const key of ['attack','spAttack','defense','spDefense','speed'] as const)
      foe.initial[key]=foe[key]=Math.floor(foe[key]*scale);
  }
  const gear=tactic(floor);
  if(gear)for(const foe of [enemy,...b.enemyBench])foe.plugins=[gear];
  b.enemy=enemy;
  const carry=run.leadStages;
  delete run.leadStages;
  // 선봉 교체만으로는 상태이상이 해제되지 않는다.
  const resetParty=floor%10===1 || rivals.length>0 || floor===lastFloor;
  if(resetParty)for(const member of members(b))cure(member);
  const continuing=carry && carry.instance===b.player.instance && !resetParty;
  for(const key of stages)b.player[key]=continuing?carry.values[key]:0;
  if(b.player.trait){
    enemy.trait=traitFor(enemy.speciesId,enemy.latent);
    if(!continuing)enterTrait(b.player,enemy);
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
  if(enemy.boss && (run.loop || run.floor>=lastFloor))return false;
  // 이전 버전에서 이미 시작한 90층 초궁극체 전투는 마지막 체력 구간에서만 스캔한다.
  const stage=species(enemy.speciesId).stage;
  if(stage===4 && !(run.floor===90 && enemy.boss && run.phaseNumber===segmentCount(run.floor)))return false;
  return run.phase==='전투' && !run.battle.pivot && !run.rival && (!run.rookie||!stage) && scanners.some(k=>amount(run,k)>0) && enemy.hp>0 &&
    player.hp>0 && !player.charge && !player.forced && !player.effects.recharge;
}

export function scanChance(run:Run,key:Scanner='기본 스캐너') {
  const f=run.battle.enemy;
  const base=50-10*species(f.speciesId).stage;
  const damageBonus=Math.floor(50*(f.maxHp-f.hp)/f.maxHp);
  const equipment=15*scanners.indexOf(key)+5*count(run,'분석 렌즈');
  const retry=Math.min(30,run.failures*10);
  return Math.max(5,Math.min(95,base+damageBonus+equipment+retry+(f.status?10:0)));
}

export function scannerProtected(run:Run){
  return run.failures===0 && count(run,'데이터 분석기')>0;
}

// 보상과 레벨업으로 전투 개체를 다시 만들어도 같은 선봉의 능력 단계만 이어진다.
function rememberStages(run:Run){
  delete run.leadStages;
  const f=run.battle.player;
  if(!f.hp||run.floor%10===0)return;
  const values={...neutral};
  for(const key of stages)values[key]=f[key];
  run.leadStages={instance:f.instance,values};
}

// 일반전 5~7회, 라이벌과 보스 각 1회로 약 5레벨 성장하도록 조정한다.
// 여러 종류의 부적은 효과를 유지하되 중첩에 따른 경험치 폭증을 완화한다.
export function endlessExperience(run:Run,level:number,multiplier:number){
  const enemy=run.battle.enemy;
  const fraction=enemy.boss?1.2:run.rival?0.85:run.elite?0.65:0.45;
  const pace=Math.max(.35,Math.min(2,1+(enemy.level-level)*.05));
  const needed=(level+1)**3-level**3;
  return Math.floor(needed*fraction*pace*(1+.07*Math.log2(multiplier)));
}

function settle(save:Save) {
  const run=save.run!;
  rememberStages(run);
  const s=run.battle;
  // 기존 저장본에서 보스전 도중 재개한 경우에도 경험치 제한을 해제한다.
  if(run.loop)s.levelCap=unlimited;
  const reached=run.floor+10*(run.loop??0);
  save.best=Math.max(save.best??0,reached);
  if(run.rookie)save.challengeBest=Math.max(save.challengeBest??0,reached);
  const living=members(s).filter(f=>f.hp);
  const avg=living.reduce((sum,f)=>sum+f.level,0)/Math.max(1,living.length);
  const balance=count(run,'균형 모듈');
  const cooperation=run.loop?0:Math.min(5,count(run,'협동 학습'));
  const base=run.floor===100?450:[65,150,230,300,450][species(s.enemy.speciesId).stage]!;
  const source=(base*s.enemy.level/5+1)*(run.rival?1.5:1)*(run.floor>=10&&run.floor<20?1.25:1);
  const report:string[]=[];
  delete run.growth;
  let overflow=0;
  const awards=members(s).map(f=>{
    let xp=f.hp?source:0;
    for(const k of f.plugins??[]) {
      const rate=gearXpBonuses[k];
      if(rate)xp=Math.floor(xp*(100+rate)/100);
    }
    xp=Math.floor(xp);
    if(f.level<avg)xp=Math.floor(xp*(100+balanceXp*balance)/100);
    for(const [key,num] of Object.entries(run.inventory??{})){
      const bonus=partyXpBonuses[key];
      if(bonus)xp=Math.floor(xp*(100+bonus*num)/100);
    }
    if(run.loop&&xp>0)xp=endlessExperience(run,f.level,xp/source);
    const capacity=f.hp&&f.level<s.levelCap?Math.max(0,s.levelCap**3-f.experience):0;
    const gain=Math.min(capacity,Math.floor(xp));
    overflow+=Math.floor(xp)-gain;
    return {gain,capacity};
  });
  let pool=Math.floor(overflow*cooperation*cooperationXp/100);
  while(pool>0){
    const eligible=awards.filter(a=>a.gain<a.capacity);
    if(!eligible.length)break;
    const share=Math.floor(pool/eligible.length),extra=pool%eligible.length;
    eligible.forEach((a,i)=>{
      const amount=Math.min(a.capacity-a.gain,share+(i<extra?1:0));
      a.gain+=amount;
      pool-=amount;
    });
  }
  function finish(f:Fighter,index:number) {
    const exp=f.experience+awards[index]!.gain;
    let level=f.level;
    while(level<s.levelCap && (level+1)**3<=exp) level++;
    if(exp>f.experience)report.push(f.name+' +'+(exp-f.experience)+(level!==f.level?' Lv.'+level:''));
    const unit=rebuild(f,level);
    unit.experience=exp;
    recordGrowth(run,f,unit);
    if(f.status==='맹독')unit.counter=0;
    if(s.enemy.boss||(run.rival&&(run.rookie||run.floor<25))){
      unit.hp=unit.maxHp;unit.status=null;unit.counter=0;
      for(const t of [...unit.slots,...unit.learned??[]])t.pp=move(t.id).pp;
    }else if(f.hp)unit.hp=Math.min(unit.maxHp,unit.hp+Math.max(1,Math.floor(unit.maxHp*((run.floor<10?15:run.floor<20?22:run.rookie?10:6)+4*count(run,'자동 복구'))/100)));
    return unit;
  }
  s.player=finish(s.player,0);
  s.playerBench=s.playerBench.map((f,i)=>finish(f,i+1));
  const z=zone(run.floor);
  const fixed=s.enemy.boss?100+15*z:run.elite?50+10*z:25+5*z;
  run.reward=Math.floor(fixed*(100+15*count(run,'데이터 압축'))/100)+Math.floor(fixed*s.bonus);
  if([8,25].includes(run.floor)&&count(run,'경험치 증폭기')<5){grant(run,'경험치 증폭기',1);report.push('경험치 증폭기 +1');}
  run.bits+=run.reward;
  // 이전 버전에서 진행 중이던 도전도 다음 승리 때 부족한 슬롯만 채운다.
  const missingSlots=Math.min(2,Math.floor(run.floor/30))-count(run,'추가 보급 슬롯');
  if(missingSlots>0){
    grant(run,'추가 보급 슬롯',missingSlots);
    report.push('추가 보급 슬롯 +'+missingSlots);
  }
  incubate(save,report);
  // 100층까지 라이벌 6장, 일반 수호자 18장, 최종 수호자 6장. 무한 도전은 기존 보상을 유지한다.
  const tickets=s.enemy.boss ? (run.loop?1:run.floor===lastFloor?6:2) : run.rival&&!run.loop?1:0;
  if(tickets){
    save.tickets=(save.tickets??0)+tickets;
    report.push('뽑기권 +'+tickets);
  }
  if(s.enemy.boss){
    if(run.floor<100){
      const advanced=run.schedule?[20,50,80]:[30,60,90];
      const key=advanced.includes(run.floor)?'고급 경험치 부적':'경험치 부적';
      const qty=run.floor===10?2:1;
      grant(run,key,qty);report.push(key+' +'+qty);
    }
    if(run.rookie&&[40,50,70,80].includes(run.floor)){
      const item=run.floor===80?'완전 복구 디스크':'복구 키트';
      grant(run,item,1);
      report.push(item+' +1');
    }else if(run.floor===40||run.floor===70){
      run.legendaryCores=(run.legendaryCores??0)+1;
      report.push('전설 진화 코어 +1');
    }
    else if(run.floor===80)run.evolutionReward=true;
    else if(run.floor===50){run.chips++;report.push('조그레스 칩 +1');}
  }
  if(run.room==='침식된 방'){
    const pool=gearPool(run,2),key=pool[Math.floor(roll(s,pool.length))]!;
    grant(run,key,1);report.push(key);
  }
  run.summary=report.join(' · ');
  if(run.floor===lastFloor){
    run.phase='클리어';
    const badges=save.badges??=[];
    run.newBadges=[];
    for(const id of new Set([run.starter??s.player.speciesId,...members(s).flatMap(f=>[f.history?.[0]??f.speciesId,f.speciesId])])){
      if(!badges.includes(id)){run.newBadges.push(id);badges.push(id);}
    }
    (save.clears??=[]).push({starter:run.starter??s.player.history?.[0]??s.player.speciesId,party:members(s).map(f=>f.speciesId),bits:run.bits});
    if(!run.candidate)return;
  }else{
    prepare(run);
    if(!run.candidate) run.market=market(run,()=>roll(s));
  }
  run.phase=run.candidate ? '영입':'정비';
  if (run.candidate && members(s).length<partyLimit) recruit(run,members(s).length);
}

export function recruit(run:Run,slot:number|null) {
  if (run.phase!=='영입' || !run.candidate) throw new Error('영입 후보 없음');
  const b=run.battle;
  if (slot!==null) {
    if (!Number.isInteger(slot) || slot<0 || slot>=partyLimit || slot>members(b).length) throw new Error('잘못된 자리');
    for(const key of members(b)[slot]?.plugins??[]) grant(run,key,1);
    if (slot===0) {delete run.leadStages;b.player=run.candidate;}
    else b.playerBench[slot-1]=run.candidate;
  }
  if(run.growth){
    const retained=new Set(members(b).map(f=>f.instance));
    run.growth.rows=run.growth.rows.filter(row=>retained.has(row.instance));
    run.growth.pending=run.growth.pending.filter(entry=>retained.has(entry.instance));
    if(!run.growth.rows.length)delete run.growth;
  }
  delete run.candidate;
  if(run.floor===lastFloor){run.phase='클리어';return;}
  prepare(run);
  run.market=market(run,()=>roll(b));
  run.phase='정비';
}

export function refresh(run:Run){reroll(run,()=>roll(run.battle));}
export function canEscape(run:Run){
  const {player:p,enemy,field}=run.battle;
  const x=p.effects;
  return run.phase==='전투'&&!run.battle.pivot&&!run.rival&&!enemy.boss&&!!p.hp&&!p.forced&&!p.charge&&!x.recharge&&!x.root&&!field.lock&&
    (!(x.trapped||x.bind||x.octo)||p.type==='고스트');
}
export function escapeBattle(run:Run){
  if(!canEscape(run))throw new Error('도망 불가');
  rememberStages(run);
  const b=run.battle;
  b.player=rebuild(b.player);b.playerBench=b.playerBench.map(f=>rebuild(f));
  run.reward=0;run.escaped=true;run.phase='정비';
}

export type Input = number | 'scan' | {scanner:Scanner} | {switchTo:number};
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
  if(b.pivot&&(typeof input!=='object'||!('switchTo' in input)||!b.playerBench[input.switchTo]?.hp))
    throw new Error('교대 대상 선택 필요');
  const scanner=input==='scan'?scanners[0]:typeof input==='object'&&'scanner' in input?input.scanner:null;
  if (scanner && (!canScan(run)||!scanners.includes(scanner)||!amount(run,scanner))) throw new Error('스캔 불가');
  if (typeof input==='object'&&'item' in input) throw new Error('전투 중에는 도구를 직접 사용할 수 없습니다');
  const enemy=b.pivot?(b.pivot.enemyMove??150):chooseEnemy(b,b.enemy.boss||!!run.rival?.length);
  if (scanner) {
    grant(run,scanner,-1);
    if (Math.floor(roll(b,100))<scanChance(run,scanner)) {
      const f=b.enemy;
      const candidate=scanRecruit(f);
      if(f.rare){
        const rare=save.rareScans??=[];
        if(!rare.includes(f.speciesId))rare.push(f.speciesId);
      }
      if(b.player.trait)candidate.trait=traitFor(f.speciesId,candidate.latent);
      run.candidate=candidate;
      run.scanned=true;
      const counts=save.scannedCount??={};counts[f.speciesId]=(counts[f.speciesId]??0)+1;
      run.scanReport={before:recordScan(save,f.speciesId,f.iv)};
      if (species(f.speciesId).starter){
        if (!save.unlocked.includes(f.speciesId)) save.unlocked.push(f.speciesId);
      }else{
        const owned=save.owned??=[];
        if(!owned.includes(f.speciesId))owned.push(f.speciesId);
      }
      b.result='승리';
      settle(save);
      return [];
    }
    if(scannerProtected(run))grant(run,scanner,1);
    run.failures++;
  }
  if (typeof input==='object'&&'switchTo' in input) {
    const arriving=b.playerBench[input.switchTo]!;
    if (!run.active.includes(arriving.instance)) run.active.push(arriving.instance);
  }
  const stage=run.phaseNumber??1;
  const countBars=b.enemy.boss?segmentCount(run.floor):1;
  const state=countBars>1?{...b,enemy:{...b.enemy,guardianBar:{count:countBars,phase:stage}}}:b;
  const {next,actions}=resolveTurn(state,typeof input==='number'||typeof input==='object'&&'switchTo' in input ? input:{scanFailed:true},enemy);
  const phase=next.enemy.guardianBar?.phase??stage;
  if(phase>stage&&next.enemy.hp&&next.result!=='패배'){
    run.phaseNumber=phase;
    if(next.player.hp&&!next.player.effects.healBlock)next.player.hp=Math.min(next.player.maxHp,next.player.hp+Math.ceil(next.player.maxHp*.15));
    next.enemy.status=null;next.enemy.counter=0;
    if(phase===3){
      next.enemy.defenseStage=Math.min(-1,next.enemy.defenseStage);
      next.enemy.spDefenseStage=Math.min(-1,next.enemy.spDefenseStage);
    }
  }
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
