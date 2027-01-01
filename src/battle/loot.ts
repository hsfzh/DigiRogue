import {traitFor} from './traits';
import type { Run } from './tower';
import type { Fighter } from './rules';
import { move,species } from '../content/catalog';
import { fighter } from './turn';

export const scanners=['기본 스캐너','정밀 스캐너','고성능 스캐너'] as const;
export type Scanner=typeof scanners[number];
export const grade=['일반','고급','희귀','영웅','전설'];
const money=[60,120,200,350,600];
export const partyXpBonuses:Record<string,number>={
  '경험치 부적':20,'경험치 증폭기':30,'고급 경험치 부적':60,'황금 경험치 부적':100
};
export const gearXpBonuses:Record<string,number>={'학습 플러그인':50,'황금 학습 플러그인':150};
export const cooperationXp=20, balanceXp=40;
const partyXpText=(key:string)=>'파티 전원 경험치 +'+partyXpBonuses[key]+'%';
const gearXpText=(key:string)=>'장착한 동료 경험치 +'+gearXpBonuses[key]+'%';
export const upgrades:Record<string,[number,number,string]>={
  '분석 렌즈':[1,3,'스캔 성공률 +5%p'],'데이터 압축':[1,2,'전투 보수 +15%'],'자동 복구':[1,2,'전투 후 회복 +4%p'],
  '할인 프로그램':[1,2,'상점 가격 −10%'],'재검색':[1,2,'첫 재추첨 비용 −25%'],'경험치 부적':[1,99,partyXpText('경험치 부적')],
  '경험치 증폭기':[2,5,partyXpText('경험치 증폭기')],'협동 학습':[2,5,'레벨 상한 초과 경험치의 '+cooperationXp+'%를 성장 가능한 생존 동료에게 균등 분배'],'균형 모듈':[2,4,'생존 파티 평균 레벨 미만인 동료 경험치 +'+balanceXp+'%'],
  '데이터 분석기':[2,1,'전투마다 첫 스캔 실패 시 스캐너 반환'],'동기화':[2,1,'대기 동료 생존 시 피해 +15%'],
  '진화 가속':[3,1,'추가 진화 후보를 매 레벨 공개'],'고급 경험치 부적':[3,30,partyXpText('고급 경험치 부적')],'행운의 디지타마':[3,2,'보상 등급 상승 확률 +10%p'],
  '황금 경험치 부적':[4,10,partyXpText('황금 경험치 부적')],'추가 보급 슬롯':[4,2,'30층과 60층 클리어 시 보상 후보 +1장'],'백업 시스템':[4,1,'첫 전멸 시 출전자 HP 50% 복구']
};
const stats={파워:'attack',마인드:'spAttack',터보:'speed',아머:'defense',배리어:'spDefense',생명:'maxHp'} as const;
export const gear:Record<string,[number,string]>={
  '힘의열매':[0,'HP가 ⅓ 이하일 때 공격 1단계 상승 · 발동 시 소모'],
  '방패열매':[0,'HP가 ⅓ 이하일 때 방어 1단계 상승 · 발동 시 소모'],
  '지혜열매':[0,'HP가 ⅓ 이하일 때 특수공격 1단계 상승 · 발동 시 소모'],
  '수호열매':[0,'HP가 ⅓ 이하일 때 특수방어 1단계 상승 · 발동 시 소모'],
  '질풍열매':[0,'HP가 ⅓ 이하일 때 스피드 1단계 상승 · 발동 시 소모'],
  '회복열매':[1,'HP가 절반 이하일 때 최대 HP의 ¼ 회복 · 발동 시 소모'],
  '정화열매':[0,'상태 이상에 걸리면 즉시 치료 · 발동 시 소모'],
  '신비열매':[1,'약점을 찔리면 최대 HP의 ¼ 회복 · 발동 시 소모'],
  '충전열매':[0,'PP가 소진된 기술 하나의 PP 10 회복 · 발동 시 소모'],
  '복원허브':[1,'하락한 능력 단계를 모두 초기화 · 발동 시 소모'],
  '광각렌즈':[1,'일격기를 제외한 기술의 기본 명중률 +5%p'],
  '급소렌즈':[2,'급소 확률 1단계 상승'],
  '가시갑옷':[2,'접촉 공격을 받으면 상대 최대 HP의 ⅛ 피해'],
  '달인띠':[2,'약점을 찌르면 피해 +15%'],
  '연격밴드':[1,'같은 기술을 연속으로 명중시키면 두 번째부터 피해 +10%'],
  '방탄조끼':[2,'특수 공격으로 받는 피해 −10%'],
  '반격장갑':[1,'상대가 먼저 행동하면 피해 +10%'],
  '방진망토':[2,'상대 공격 기술의 상태 이상·혼란·풀죽음·능력 하락 등 부가 효과 차단'],
  '돌격부츠':[1,'출전 첫 행동의 피해 +12%'],
  '결전장치':[3,'마지막 생존자라면 주는 피해 +20%'],
  '수호방패':[1,'HP가 절반 이하일 때 받는 피해 −10%'],
  '강타벨트':[1,'기본 위력 80 이상인 기술의 피해 +10%'],
  '연쇄 회로':[2,'다단 공격 두 번째 타격부터 피해 +40%'],'약점 추적':[2,'상태 이상 상대에게 피해 +30%'],
  마무리:[1,'상대 HP ⅓ 이하에서 피해 +25%'],속공:[2,'먼저 행동하면 피해 +10%'],
  '정밀 조준':[1,'급소 피해 +50%'],'가속 변환':[2,'스피드 단계가 양수면 피해 +20%'],
  완충재:[2,'HP가 가득 찼을 때 받는 피해 −20%'],흡수:[3,'직접 준 피해의 ⅛ 회복'],
  '긴급 전송':[3,'전투당 1회 직접 교체 시 상대 행동 차단'],'예비 전원':[2,'대기 중 매 턴 HP 8% 회복'],
  '충격파':[3,'첫 타격 후 상대 스피드 1단계 하락'],
  파워:[1,'공격 +10%'],마인드:[1,'특수공격 +10%'],터보:[1,'스피드 +10%'],아머:[1,'방어 +10%'],배리어:[1,'특수방어 +10%'],생명:[1,'최대 HP +10%'],
  관통:[2,'대상 방어 10% 무시'],버서크:[2,'HP 30% 이하 피해 +25%'],'학습 플러그인':[2,gearXpText('학습 플러그인')],
  재생:[3,'매 턴 HP 5% 회복'],불굴:[3,'전투당 1회 기절할 공격을 HP 1로 버팀'],'황금 학습 플러그인':[4,gearXpText('황금 학습 플러그인')]
};
const patches=[
  {name:'기본 패치',min:1,price:50,stock:4,heal:20},
  {name:'좋은 패치',min:21,price:80,stock:3,heal:50},
  {name:'고급 패치',min:51,price:100,stock:2,heal:200},
];
const patchFor=(floor:number)=>patches.filter(p=>p.min<=floor).at(-1)!;
export const crests=[
  {base:'agumon',form:'agumon-bond-of-bravery',name:'용기의 문장',icon:'courage'},
  {base:'gabumon',form:'gabumon-bond-of-friendship',name:'우정의 문장',icon:'friendship'}
];
const supplies:Record<string,string>={
  '기본 스캐너':'체력이 낮을수록 스캔 성공률 상승','정밀 스캐너':'성공률 +15%p','고성능 스캐너':'성공률 +30%p',
  ...Object.fromEntries(patches.map(p=>[p.name,'HP '+p.heal+' 회복'])),'복구 키트':'기절한 동료 HP 40% 복구','PP 회복 셀':'기술 하나의 PP +10',
  '만병통치약':'기절하지 않은 동료 한 명의 상태이상 해제',
  '완전 복구 디스크':'기절 포함 HP 전부 회복 · 상태 해제','레벨업 데이터':'생존한 동료 레벨 +1',
  'X항체':'X진화 시 1개 소모 · 완전체 Lv.32, 초궁극체 Lv.75','버스트 코어':'Lv.75 이상 버스트 진화',
  '용기의 문장':'Lv.75 이상 아구몬의 유대 진화 시 1개 소모','우정의 문장':'Lv.75 이상 파피몬의 유대 진화 시 1개 소모','진화 코어':'일반 진화에 사용하는 자원','조그레스 칩':'파트너 대신 1개를 소모해 조그레스','비트':'상점과 재추첨에 사용'
};
export type Card={name:string;rank:number;qty:number};
export type Market={cards:Card[];rolls:number;stock:Record<string,number>};
export const count=(r:Run,key:string)=>r.inventory?.[key] ?? 0;
export const amount=(r:Run,k:string)=>k===scanners[0]?r.scans:k==='기본 패치'?r.patches:k==='진화 코어'?r.cores:k==='조그레스 칩'?r.chips:k==='버스트 코어'?(r.burstCores??0):k==='X항체'?(r.xAntibodies??0):count(r,k);
export const isGear=(k:string)=>!!gear[k]||k.endsWith(' 코어')&&k!=='진화 코어'&&k!=='버스트 코어';
export const describe=(k:string)=>supplies[k]??upgrades[k]?.[2]??gear[k]?.[1]??k.split(' ')[0]+' 기술 위력 +20%';
export const partyLimit=6;
export const team=(r:Run)=>[r.battle.player,...r.battle.playerBench];
export const isScanner=(k:string):k is Scanner=>scanners.some(name=>name===k);
// 사용 후에도 수량 0인 키를 남겨 기존 저장에서도 도전별 획득 여부를 구분한다.
const acquiredCrest=(r:Run,name:string)=>r.inventory?.[name]!==undefined;
export function grant(r:Run,k:string,n:number) {
  if(n>0&&crests.some(c=>c.name===k)&&(n!==1||acquiredCrest(r,k)))throw new Error('문장은 도전당 한 번만 획득 가능');
  if(k==='비트') r.bits+=n;
  else if(k===scanners[0]) r.scans+=n;
  else if(k==='기본 패치') r.patches+=n;
  else if(k==='진화 코어') r.cores+=n;
  else if(k==='X항체') r.xAntibodies=(r.xAntibodies??0)+n;
  else if(k==='버스트 코어') r.burstCores=(r.burstCores??0)+n;
  else if(k==='조그레스 칩') r.chips+=n;
  else (r.inventory??={})[k]=count(r,k)+n;
}
const recoveryPrice=160;
export function goods(r:Run) {
  const patch=patchFor(r.floor);
  return [
    ['기본 스캐너',60,3,1],['정밀 스캐너',120,2,11],['고성능 스캐너',220,1,31],
    [patch.name,patch.price,patch.stock,patch.min],['복구 키트',recoveryPrice,1,1],['만병통치약',recoveryPrice,1,1],['PP 회복 셀',40,2,1]
  ].map(([name,price,stock,min])=>({name:String(name),price:Math.ceil(Number(price)*(10-count(r,'할인 프로그램'))/10),stock:Number(stock),min:Number(min)}))
}
export const info=describe;
export const held=amount;

// 구버전의 층별 패치 이름과 이미 공개된 보상을 새 등급에 맞춘다.
export function migrateItems(r:Run) {
  // 경험치 강화는 획득 순서대로 내림 처리하므로 키 순서를 유지한다.
  if(r.inventory && '경험치 공유' in r.inventory){
    r.inventory=Object.fromEntries(Object.entries(r.inventory).map(([key,n])=>
      [key==='경험치 공유'?'경험치 증폭기':key,n]));
  }
  const replaced=new Map([['기상증폭기','수호방패'],['대타분쇄기','강타벨트']]);
  if(r.summary){
    r.summary=r.summary.replaceAll('경험치 공유','경험치 증폭기');
    for(const [old,key] of replaced)r.summary=r.summary.replaceAll(old,key);
  }
  const rename=(k:string)=>k==='경험치 공유'?'경험치 증폭기':k==='회복 패치'?'기본 패치':k.startsWith('회복 패치 ')?'좋은 패치':
    k.startsWith('대형 패치')?'고급 패치':replaced.get(k)??k;
  for(const [k,n] of Object.entries(r.inventory??{})){
    if(rename(k)===k)continue;
    grant(r,rename(k),n);
    delete r.inventory![k];
  }
  for(const f of [...team(r),r.candidate])if(f?.plugins)f.plugins=f.plugins.map(rename);
  if(r.claimedItem)r.claimedItem=rename(r.claimedItem);
  if(r.special)r.special=r.special.map(rename);
  if(r.lab){
    r.lab.key=rename(r.lab.key);
    r.lab.choices=r.lab.choices.map(rename);
  }
  if(!r.market)return;
  const {stock,cards}=r.market;
  stock['만병통치약']??=1;
  for(const c of cards)c.name=rename(c.name);
  const patch=patchFor(r.floor);
  for(const k of Object.keys(stock)){
    if(rename(k)===k)continue;
    if(k.startsWith('회복 패치'))stock[patch.name]??=Math.min(patch.stock,stock[k]!);
    else if(replaced.has(k))stock[rename(k)]??=stock[k]!;
    delete stock[k];
  }
}
const fits=(r:Run,c:Card)=>held(r,c.name)+c.qty<=(upgrades[c.name]?.[1]??(isGear(c.name)||['비트','진화 코어','조그레스 칩','버스트 코어','X항체'].includes(c.name)?Infinity:9));
const cash=(rank:number)=>({rank,name:'비트',qty:money[rank]!});
export const cost=(r:Run)=>(20+10*Math.ceil(r.floor/10))*2**r.market!.rolls;
export const rerollPrice=(r:Run)=>Math.ceil(cost(r)*(r.market!.rolls?1:1-count(r,'재검색')*.25));
export function gearPool(r:Run,rank:number){
  const pool=Object.keys(gear).filter(k=>gear[k]![0]===rank);
  if(rank===2)for(const f of team(r))for(const t of f.slots){
    const m=move(t.id),key=m.type+' 코어';
    if(m.category!=='변화'&&!pool.includes(key))pool.push(key);
  }
  return pool;
}
function eligibleCrests(r:Run){
  return crests.filter(c=>!r.rookie&&!acquiredCrest(r,c.name)&&team(r).some(f=>f.speciesId===c.base));
}
// A party change during maintenance must also invalidate an already rolled crest.
export function refreshCrests(r:Run){
  const eligible=eligibleCrests(r);
  if(r.market)r.market.cards=r.market.cards.map(c=>
    crests.some(x=>x.name===c.name&&!eligible.includes(x))?cash(c.rank):c);
}
export function drawCards(r:Run,random:()=>number,rolls=0) {
  const eligible=eligibleCrests(r);
  // PokéRogue init-modifier-pools.ts: RARE_FORM_CHANGE_ITEM shares one
  // Rogue slot. Use Classic's full ordinary pool without access bracelets.
  const weight=6*Math.min(4,Math.ceil((r.floor+10*(r.loop??0))/50));
  const crestChance=2*weight/(68+Math.max(3-rolls,0)+weight);
  const cards:Card[]=[];
  const types=[...new Set(team(r).flatMap(f=>f.slots.map(t=>move(t.id))).filter(m=>m.category!=='변화').map(m=>m.type))];
  const pool:Card[]=[];
  function add(rank:number,name:string,qty=1){pool.push({rank,name,qty});}
  for(const name of ['기본 스캐너','기본 패치','PP 회복 셀']) add(0,name,2);
  if(r.floor>=11) add(1,'정밀 스캐너',2);
  add(1,'고급 패치'); add(1,'복구 키트');
  if(r.floor>=31){add(2,'고성능 스캐너');add(3,'고성능 스캐너',2);}
  if(r.floor>=31&&!r.rookie)add(2,'X항체');
  if(r.floor>=60&&!r.rookie)add(2,'버스트 코어');
  add(2,'진화 코어');add(2,'레벨업 데이터');
  if(!r.rookie)add(3,'조그레스 칩');
  add(3,'완전 복구 디스크');
  for(const [k,[rank]] of Object.entries({...gear,...upgrades})) {
    if(k==='추가 보급 슬롯'||(r.loop&&k==='협동 학습')||(r.rookie&&k==='진화 가속'))continue;
    add(rank,k);
  }
  if(types.length) add(2,'타입 코어');
  pool.push(...money.map((_,i)=>cash(i)));
  const pick=<T>(items:T[])=>items[Math.floor(random()*items.length)]!;
  const weights=r.floor%10===0?[0,30,70,95,100]:r.elite?[35,70,90,98,100]:[60,85,95,99,100];
  for(let i=0;i<3+count(r,'추가 보급 슬롯');i++){
    const roll=random()*100;
    let rank=weights.findIndex(n=>roll<n);
    if(count(r,'행운의 디지타마') && random()<count(r,'행운의 디지타마')*.1) rank=Math.min(4,rank+1);
    if(rank<4&&team(r).some(f=>f.rare)&&random()<.08)rank++;
    if(! (r.floor%10) && i===2+count(r,'추가 보급 슬롯') && !cards.some(c=>c.rank>=2)) rank=Math.max(2,rank);
    if(rank===3&&eligible.length){
      const available=eligible.filter(x=>!cards.some(c=>c.name===x.name));
      if(available.length&&random()<crestChance){
        cards.push({rank,name:pick(available).name,qty:1});
        continue;
      }
    }
    const choices=pool.filter(c=>c.rank===rank&&fits(r,c)&&!cards.some(d=>d.name===c.name||c.name==='타입 코어'&&d.name.endsWith(' 코어')&&isGear(d.name)));
    const card=choices.length?pick(choices):cash(rank);
    cards.push(card.name==='타입 코어'?{...card,name:pick(types)+' 코어'}:card);
  }
  return cards;
}
export function market(r:Run,random:()=>number):Market {
  return {cards:drawCards(r,random),rolls:0,stock:Object.fromEntries(goods(r).filter(g=>g.min<=r.floor).map(g=>[g.name,g.stock]))};
}
export function evolutionRewards(r:Run){
  return ['조그레스 칩','버스트 코어','X항체',...eligibleCrests(r).map(c=>c.name)];
}
export function claimEvolutionReward(r:Run,index:number){
  const name=evolutionRewards(r)[index];
  if(!name||r.rookie||!r.evolutionReward||r.floor!==80||r.phase!=='정비'||!r.market)throw new Error('진화 보상 선택 불가');
  grant(r,name,1);
  if(crests.some(c=>c.name===name))refreshCrests(r);
  delete r.evolutionReward;
  r.summary=(r.summary??'')+' · '+name+' +1';
}
function check(r:Run) {
  if(!r.market||r.evolutionReward||r.phase!=='정비') throw new Error('보상 선택 불가');
  return r.market;
}
export function buy(r:Run,k:string) {
  const m=r.phase==='거점'&&r.market?r.market:check(r), g=goods(r).find(g=>g.name===k);
  if(!g||g.min>r.floor||!m.stock[k]||r.bits<g.price||held(r,k)>=9) throw new Error('구매 불가');
  r.bits-=g.price; m.stock[k]!--; grant(r,k,1);
  m.cards=m.cards.map(c=>fits(r,c)?c:cash(c.rank));
}
export function reroll(r:Run,random:()=>number) {
  const m=check(r),price=rerollPrice(r);
  if(r.bits<price) throw new Error('잔액 부족');
  r.bits-=price;m.rolls++;m.cards=drawCards(r,random,m.rolls);
}
export function claim(r:Run,index:number) {
  refreshCrests(r);
  const c=check(r).cards[index];
  if(!c||!fits(r,c)) throw new Error('선택 불가');
  grant(r,c.name,c.qty);
  r.claimedItem=c.name;
  delete r.market;
}
export function learnedMoves(f:Fighter){
  const bank=new Map((f.learned??[]).map(t=>[t.id,{...t}]));
  for(const t of species(f.speciesId).learn){
    if(t.level<=f.level&&!bank.has(t.id))bank.set(t.id,{id:t.id,pp:move(t.id).pp});
  }
  for(const t of f.originalSlots??f.slots)bank.set(t.id,{...t});
  return [...bank.values()];
}
// 스캔과 진화에서 같은 기준으로 주력 자속기를 추천한다.
export function preferredAttack(f:Fighter,exclude?:ReadonlySet<number>){
  const row=species(f.speciesId);
  const diff=row.base.attack-row.base.spAttack;
  const eligible=(id:number)=>{
    const m=move(id);
    return m.type===row.type && m.power>0 && id!==165 &&
      (m.category==='물리'?diff>=0:m.category==='특수'&&diff<=0);
  };
  if(f.slots.some(t=>eligible(t.id)))return;
  return learnedMoves(f).filter(t=>eligible(t.id)&&t.pp>0&&!exclude?.has(t.id))
    .sort((a,b)=>move(b.id).power-move(a.id).power)[0];
}

export function rebuild(f:Fighter,level=f.level) {
  const unit=fighter(f.speciesId,level,f.iv);
  unit.boss=false;
  if(f.trait){
    unit.latent=!!f.latent;
    unit.trait=traitFor(f.speciesId,unit.latent);
  }
  unit.rare=f.rare;
  unit.plugins=f.plugins??[];
  for(const k of unit.plugins){
    const stat=stats[k as keyof typeof stats];
    if(!stat) continue;
    unit[stat]=Math.floor(unit[stat]*1.1);
    if(stat!=='maxHp') unit.initial[stat]=unit[stat];
  }
  unit.history=f.history??[f.speciesId];
  if(f.routes)unit.routes=f.routes;
  unit.instance=f.instance;unit.experience=f.experience;
  unit.hp=Math.ceil(f.hp*unit.maxHp/f.maxHp);
  unit.status=f.status;unit.counter=f.counter;
  unit.slots=structuredClone(f.originalSlots??f.slots);
  unit.learned=learnedMoves({...f,level});
  for(const t of unit.learned) {
    if(unit.slots.length<4 && !unit.slots.some(x=>x.id===t.id)) unit.slots.push({...t});
  }
  return unit;
}
export function equip(r:Run,k:string,index:number) {
  const f=team(r)[index];
  if(!['거점','정비'].includes(r.phase)||!f||!isGear(k)) throw new Error('장착 불가');
  const list=f.plugins??=[];
  if(list.includes(k)){list.splice(list.indexOf(k),1);grant(r,k,1);}
  else if(count(r,k)){list.push(k);grant(r,k,-1);}
  else throw new Error('장착 불가');
  const oldMax=f.maxHp,oldHP=f.hp;
  const next=rebuild(f);
  if(next.maxHp<oldMax&&oldHP)next.hp=Math.max(1,Math.floor(oldHP*next.maxHp/oldMax));
  Object.assign(f,next);
}
export function items(r:Run) {
  return ['기본 패치',...Object.keys(r.inventory??{})].filter(k=>amount(r,k)>0&&supplies[k]&&!crests.some(c=>c.name===k)&&!isScanner(k)&&k!=='비트');
}
export function usable(r:Run,k:string,f:Fighter,slot?:number) {
  if(!amount(r,k)||!['정비','준비','거점'].includes(r.phase)) return false;
  switch(k){
    case '기본 패치':case '좋은 패치':case '고급 패치':return f.hp>0&&f.hp<f.maxHp;
    case '만병통치약':return f.hp>0&&!!f.status;
    case '복구 키트':return !f.hp;
    case '완전 복구 디스크':return f.hp<f.maxHp||!!f.status;
    case '레벨업 데이터':return f.hp>0&&(!!r.loop||f.level<(r.floor>=91?100:99));
    case 'PP 회복 셀':return !!f.hp&&f.slots.some((t,i)=>(slot===undefined||slot===i)&&t.pp<move(t.id).pp);
    default:return false;
  }
}
export function use(r:Run,k:string,index:number,slot?:number) {
  const f=team(r)[index];
  if(!f||!usable(r,k,f,slot)||k==='PP 회복 셀'&&slot===undefined)throw new Error('사용 불가');
  switch(k){
    case 'PP 회복 셀':{
      const t=f.slots[slot!]!;
      t.pp=Math.min(move(t.id).pp,t.pp+10);break;
    }
    case '레벨업 데이터':{
      const progress=r.loop?Math.max(0,f.experience-f.level**3):0;
      Object.assign(f,rebuild(f,f.level+1));
      f.experience=f.level**3+progress;
      break;
    }
    case '완전 복구 디스크':f.hp=f.maxHp;f.status=null;f.counter=0;break;
    case '만병통치약':f.status=null;f.counter=0;break;
    case '복구 키트':f.hp=Math.ceil(f.maxHp*.4);break;
    default:f.hp=Math.min(f.maxHp,f.hp+patches.find(p=>p.name===k)!.heal);
  }
  grant(r,k,-1);
}
