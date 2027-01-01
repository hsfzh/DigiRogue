import { training } from "../src/battle/turn";
import { after,secondary } from "../src/battle/effects";
import { profileToPersist } from '../src/ui/runStore';
import { describe,it,expect } from 'vitest';
import { advance,begin,enter,refresh,escapeBattle,takeTurn,scanChance,type Save } from '../src/battle/tower';
import { upgrades,gear,info,amount,migrateItems,buy,claim,drawCards,equip,goods,grant,market,rerollPrice,use } from '../src/battle/loot';
import { move } from '../src/content/catalog';

function battle(){
  const run=begin('agumon',['agumon'],42);
  enter(run);
  const save:Save={version:1,run,unlocked:['agumon']};
  return {run,save};
}
function clear(){
  const {run,save}=battle();
  run.battle.seed=1;
  takeTurn(save,'scan');
  return run;
}
describe('전투 보상 및 상점',()=>{
  it('무료 보상 확정 전에는 재추첨과 구매를 저장하지 않고 확정 시 함께 저장한다',()=>{
    const entry:Save={version:1,unlocked:['agumon'],run:clear(),tickets:5};
    entry.run!.bits=1000;
    const initial=structuredClone(entry);
    expect(profileToPersist(undefined,initial,entry)).toBe(entry);
    const rolled=structuredClone(entry);
    refresh(rolled.run!);
    refresh(rolled.run!);
    expect(rolled.run!.market!.rolls).toBe(2);
    expect(profileToPersist(entry,entry,rolled)).toBeUndefined();
    const bought=structuredClone(rolled);
    buy(bought.run!,'기본 패치');
    expect(profileToPersist(entry,rolled,bought)).toBeUndefined();
    const draw=structuredClone(bought);
    draw.tickets=4;
    draw.eggs=[{id:'agumon',wins:0,study:true}];
    const restored=profileToPersist(entry,bought,draw)!;
    expect(restored.run).toEqual(initial.run);
    expect(restored.tickets).toBe(4);
    expect(restored.eggs).toEqual(draw.eggs);
    const claimed=structuredClone(draw);
    claim(claimed.run!,0);
    expect(profileToPersist(entry,draw,claimed)).toBe(claimed);
    expect(claimed.run!.market).toBeUndefined();
    expect(entry).toEqual(initial);
  });
  it('데이터 분석기는 첫 실패에만 사용한 스캐너를 반환하고 턴과 실패 보정은 유지한다',()=>{
    const {run,save}=battle();
    grant(run,'데이터 분석기',1);
    grant(run,'정밀 스캐너',1);
    run.battle.enemy.slots=[{id:150,pp:10}];
    run.battle.seed=15000;
    takeTurn(save,{scanner:'정밀 스캐너'});
    expect(amount(run,'정밀 스캐너')).toBe(1);
    expect(run.failures).toBe(1);
    expect(run.battle.turn).toBe(2);
    run.battle.seed=15000;
    takeTurn(save,'scan');
    expect(run.scans).toBe(2);
    expect(run.failures).toBe(2);
  });
  it('분석기가 있어도 첫 성공은 소모되며 실제 개체값을 기록한다',()=>{
    const {run,save}=battle();
    grant(run,'데이터 분석기',1);
    run.battle.seed=1;
    takeTurn(save,'scan');
    expect(run.scans).toBe(2);
    expect(run.scanReport).toBeDefined();
    expect(save.starterIV?.[run.battle.enemy.speciesId]).toEqual(run.battle.enemy.iv);
  });
  it('일반 승리와 스캔에 모두 보상을 지급하고 한 번만 수령한다',()=>{
    const {run,save}=battle();
    run.battle.enemy.hp=1;
    run.battle.enemy.slots=[{id:150,pp:10}];
    run.battle.player.slots=[{id:33,pp:10}];
    run.battle.enemy.type='노말';
    takeTurn(save,33);
    for(const r of [run,clear()]){
      expect(r.bits).toBe(130);
      expect(r.market?.cards.length).toBe(3);
      expect(()=>enter(r)).toThrow();
      claim(r,0);
      expect(()=>claim(r,1)).toThrow();
      expect(()=>buy(r,'기본 패치')).toThrow();
      advance(r);
      expect(r.floor).toBe(2);
    }
  });
  it('선발 기절 시 생존한 동료로 바로 입장하며 마지막 층에서는 멈춘다',()=>{
    const r=clear();
    expect(()=>advance(r)).toThrow();
    r.battle.player.hp=0;
    claim(r,0);advance(r);
    expect(r.phase).toBe('전투');
    expect(r.battle.player.hp).toBeGreaterThan(0);
    const last=clear();
    last.floor=100;claim(last,0);advance(last);
    expect(last.floor).toBe(100);
    expect(last.market).toBeUndefined();
  });
  it('일반전 등급 구간과 후보 중복, 추가 슬롯을 검사한다',()=>{
    const r=clear();
    for(let i=0;i<10;i++){
      const rolls=[.995,i/10];
      expect(drawCards(r,()=>rolls.shift()??0).map(c=>c.name)).not.toContain('추가 보급 슬롯');
    }
    grant(r,'추가 보급 슬롯',2);
    for(const [rank,x] of [.59,.6,.85,.95,.99].entries()){
      const cards=drawCards(r,()=>x);
      expect(cards.length).toBe(5);
      expect(cards.every(c=>c.rank===rank)).toBe(true);
      const keys=cards.filter(c=>c.name!=='비트').map(c=>c.name);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
  it('저장 복원과 재추첨으로 재고가 초기화되지 않고 잔액 부족 시 난수를 유지한다',()=>{
    const r=clear();
    r.floor=51;r.bits=620;
    buy(r,'기본 스캐너');
    const restored=JSON.parse(JSON.stringify(r));
    for(const price of [80,160,320]){
      expect(rerollPrice(r)).toBe(price);
      refresh(r);refresh(restored);
      expect(r).toEqual(restored);
      expect(r.market!.stock['기본 스캐너']).toBe(2);
    }
    expect(r.bits).toBe(0);
    expect(()=>refresh(r)).toThrow();
    expect(()=>buy(r,'기본 스캐너')).toThrow();
    expect(r).toEqual(restored);
  });
  it('묶음 상한 초과 시 비트로 전환하고 품절과 잔액을 검사한다',()=>{
    const r=clear();
    r.scans=7;r.bits=120;
    r.market!.cards[0]={name:'기본 스캐너',qty:2,rank:0};
    buy(r,'기본 스캐너');
    expect(r.market!.cards[0]).toEqual({name:'비트',qty:60,rank:0});
    buy(r,'기본 스캐너');
    expect(r.bits).toBe(0);
    r.bits=1000;
    expect(()=>buy(r,'기본 스캐너')).toThrow();
    r.scans=0;
    buy(r,'기본 스캐너');
    expect(()=>buy(r,'기본 스캐너')).toThrow();
  });
  it('상위 스캐너는 11·31층에 열리며 실제 선택한 종류만 소모한다',()=>{
    const r=clear();
    for(const [f,n] of [[10,1],[11,2],[30,2],[31,3]] as const){
      r.floor=f;r.market=market(r,()=>.1);
      expect(Object.keys(r.market.stock).filter(k=>k.endsWith('스캐너'))).toHaveLength(n);
    }
    const {run,save}=battle();
    expect(()=>takeTurn(save,{scanner:'정밀 스캐너'})).toThrow();
    expect(scanChance(run,'정밀 스캐너')).toBe(65);
    expect(scanChance(run,'고성능 스캐너')).toBe(80);
    grant(run,'정밀 스캐너',1);run.battle.seed=1;
    takeTurn(save,{scanner:'정밀 스캐너'});
    expect(amount(run,'정밀 스캐너')).toBe(0);
    expect(run.scans).toBe(3);
  });
  it('구버전 상점의 잔여 재고와 보상, 구매한 패치를 유지한다',()=>{
    const r=clear();
    r.floor=7;
    r.market!.stock={'회복 패치 55%':2,'대형 패치 85%':1};
    r.market!.cards[0]={name:'회복 패치',qty:2,rank:0};
    r.inventory={'회복 패치 55%':1};
    migrateItems(r);migrateItems(r);
    expect(r.market!.stock).toEqual({'기본 패치':2,'만병통치약':1});
    expect(amount(r,'좋은 패치')).toBe(1);
    claim(r,0);expect(r.patches).toBe(4);
  });
  it('20·21층 및 50·51층 경계에서 판매 패치 한 종류만 바뀐다',()=>{
    for(const [floor,k,price,hp] of [[1,'기본 패치',50,20],[20,'기본 패치',50,20],[21,'좋은 패치',80,50],[50,'좋은 패치',80,50],[51,'고급 패치',100,200],[99,'고급 패치',100,200]] as const){
      const r=clear();
      r.floor=floor;r.market=market(r,()=>0);
      expect(Object.keys(r.market.stock).filter(x=>x.endsWith('패치'))).toEqual([k]);
      buy(r,k);expect(r.bits).toBe(130-price);
      const p=r.battle.player;p.maxHp=333;p.hp=1;
      use(r,k,0);expect(p.hp).toBe(1+hp);
    }
  });
  it('상위 패치를 구입해도 기존 패치 효력은 유지한다',()=>{
    const r=clear(),p=r.battle.player;
    r.floor=21;r.market=market(r,()=>.1);
    expect(goods(r).find(g=>g.name==='좋은 패치')?.price).toBe(80);
    buy(r,'좋은 패치');
    p.maxHp=100;p.hp=1;
    use(r,'기본 패치',0);expect(p.hp).toBe(21);
    use(r,'좋은 패치',0);expect(p.hp).toBe(71);p.hp=91;
    use(r,'기본 패치',0);expect(p.hp).toBe(100);
    grant(r,'기본 패치',1);
    expect(()=>use(r,'기본 패치',0)).toThrow();
    expect(r.patches).toBe(1);
  });
  it('무료 장비 수령 후 재접속해도 다음 층 전에 장착 가능하다',()=>{
    const r=clear();
    r.market!.cards[0]={name:'파워',qty:1,rank:1};
    const floor=r.floor,attack=r.battle.player.attack;
    claim(r,0);
    const saved=structuredClone(r);
    expect(saved.phase).toBe('정비');
    expect(saved.market).toBeUndefined();
    expect(saved.claimedItem).toBe('파워');
    expect(()=>claim(saved,0)).toThrow();
    equip(saved,'파워',0);
    expect(saved.floor).toBe(floor);
    advance(saved);
    expect(saved.floor).toBe(floor+1);
    expect(saved.claimedItem).toBeUndefined();
    expect(saved.battle.player.plugins).toContain('파워');
    expect(saved.battle.player.attack).toBe(Math.floor(attack*1.1));
  });
  it('기절 복구와 PP 회복 및 장비 장착·해제를 처리한다',()=>{
    const r=clear(),p=r.battle.player;
    grant(r,'복구 키트',1);grant(r,'PP 회복 셀',1);grant(r,'생명',1);
    p.hp=0;use(r,'복구 키트',0);expect(p.hp).toBe(Math.ceil(p.maxHp*.4));
    const t=p.slots[0]!;t.pp=0;use(r,'PP 회복 셀',0,0);expect(t.pp).toBe(Math.min(10,move(t.id).pp));
    const max=p.maxHp;
    equip(r,'생명',0);expect(p.maxHp).toBe(Math.floor(max*1.1));
    equip(r,'생명',0);expect(p.maxHp).toBe(max);
  });
  it('장비를 네 개 이상 장착하고 개별 해제할 수 있다',()=>{
    const r=clear(),p=r.battle.player;
    const gear=['파워','터보','마인드','재생','불굴'];
    for(const k of gear){grant(r,k,1);equip(r,k,0);}
    expect(p.plugins).toEqual(gear);
    equip(r,'재생',0);
    expect(p.plugins).toEqual(['파워','터보','마인드','불굴']);
    expect(amount(r,'재생')).toBe(1);
  });
  it('전투 중 수동 사용을 차단하고 턴과 소지품을 보존한다',()=>{
    const {run,save}=battle();
    run.battle.player.hp=1;
    run.battle.player.slots[0]!.pp=0;
    grant(run,'PP 회복 셀',1);
    const before=structuredClone(run);
    expect(()=>use(run,'기본 패치',0)).toThrow();
    expect(()=>use(run,'PP 회복 셀',0,0)).toThrow();
    // @ts-expect-error 이전 버전의 도구 사용 입력도 거부한다.
    expect(()=>takeTurn(save,{item:'기본 패치',index:0})).toThrow('전투 중');
    expect(run).toEqual(before);
  });
  it('전투 중 장착 열매는 자동으로 소모되고 HP를 회복한다',()=>{
    const {run,save}=battle();
    const p=run.battle.player;
    p.hp=1;p.item='열매';
    p.slots=[{id:150,pp:5}];run.battle.enemy.slots=[{id:150,pp:5}];
    takeTurn(save,150);
    expect(run.battle.player.item).toBeUndefined();
    expect(run.battle.player.hp).toBeGreaterThan(1);
  });
  it('도망 시 보상은 없다',()=>{
    const {run}=battle();
    run.battle.player.effects.trapped=1;
    expect(()=>escapeBattle(run)).toThrow();
    run.battle.player.effects.trapped=0;
    escapeBattle(run);
    expect(run.market).toBeUndefined();
    expect(run.bits).toBe(100);
    enter(run);expect(run.floor).toBe(2);
  });
});

describe('파티 경험치',()=>{
  function party(){
    const state=battle();
    const b=state.run.battle;
    b.playerBench=[1,2].map(instance=>({...structuredClone(b.player),instance}));
    b.enemy.instance=3;
    b.seed=1;
    return state;
  }
  function gains(state:ReturnType<typeof party>){
    const {run,save}=state;
    const b=run.battle;
    const before=[b.player,...b.playerBench].map(f=>f.experience);
    takeTurn(save,'scan');
    return [b.player,...b.playerBench.slice(0,2)].map((f,i)=>f.experience-before[i]!);
  }
  it('등급별 전원 강화 수치와 실제 지급량이 일치한다',()=>{
    for(const [name,rank,pct,xp] of [['경험치 부적',1,20,32],['경험치 증폭기',2,30,35],['고급 경험치 부적',3,60,43],['황금 경험치 부적',4,100,54]] as const){
      const state=party();
      expect(upgrades[name]![0]).toBe(rank);
      expect(info(name)).toContain('+'+pct+'%');
      grant(state.run,name,1);
      expect(gains(state)).toEqual([xp,xp,xp]);
    }
  });
  it('장착자 전용 플러그인은 등급별로 50%, 150%를 추가한다',()=>{
    const state=party();
    const b=state.run.battle;
    expect(gear['학습 플러그인']![0]).toBe(2);
    expect(gear['황금 학습 플러그인']![0]).toBe(4);
    b.player.plugins=['학습 플러그인'];
    b.playerBench[0]!.plugins=['황금 학습 플러그인'];
    b.playerBench[1]!.plugins=['학습 플러그인','황금 학습 플러그인'];
    expect(gains(state)).toEqual([40,67,100]);
  });
  it('장비 없이도 전원에게 같은 경험치를 지급하고 새 영입은 제외한다',()=>{
    const state=party();
    expect(gains(state)).toEqual([27,27,27]);
    expect(state.run.battle.playerBench[2]!.experience).toBe(2**3);
  });
  it('이전 공유 아이템의 수량과 적용 순서, 보상 이름을 유지한다',()=>{
    const r=clear();
    r.inventory={'경험치 공유':2,'경험치 부적':1};
    r.market!.cards[0]!.name='경험치 공유';
    migrateItems(r);
    migrateItems(r);
    expect(Object.keys(r.inventory)).toEqual(['경험치 증폭기','경험치 부적']);
    expect(amount(r,'경험치 증폭기')).toBe(2);
    expect(r.market!.cards[0]!.name).toBe('경험치 증폭기');
  });
  it('균형 모듈은 평균 미만에만 추가 지급하고 다른 동료의 몫은 보존한다',()=>{
    for(const [qty,expected] of [[1,37],[4,70]] as const){
      const state=party(),b=state.run.battle;
      b.player.level=6;b.player.experience=216;
      b.playerBench[1]!.level=4;b.playerBench[1]!.experience=64;
      grant(state.run,'균형 모듈',qty);
      expect(gains(state)).toEqual([27,27,expected]);
    }
  });
  it('균형 모듈은 동레벨 파티의 개별 장비 보너스를 나누지 않는다',()=>{
    const state=party();
    grant(state.run,'균형 모듈',1);
    state.run.battle.player.plugins=['학습 플러그인'];
    expect(gains(state)).toEqual([40,27,27]);
  });
  it('경험치 증폭기 효과를 중첩하고 장비 효과는 소유자에게만 적용한다',()=>{
    const state=party();
    grant(state.run,'경험치 증폭기',2);
    state.run.battle.playerBench[0]!.plugins=['학습 플러그인'];
    expect(gains(state)).toEqual([43,64,43]);
  });
  it('협동 학습은 상한 초과분만 균등 분배한다',()=>{
    const state=party();
    state.run.active.push(1);
    grant(state.run,'협동 학습',1);
    expect(gains(state)).toEqual([27,27,27]);
    for(const qty of [1,5]){
      const next=party(),b=next.run.battle;
      b.player.level=b.levelCap;
      b.player.experience=b.levelCap**3;
      grant(next.run,'협동 학습',qty);
      expect(gains(next)).toEqual(qty===1?[0,30,29]:[0,41,40]);
    }
  });
  it('분배 도중 상한에 닿은 동료의 잔여분을 다시 나눈다',()=>{
    const state=party(),b=state.run.battle;
    b.player.level=b.levelCap;
    b.player.experience=b.levelCap**3;
    b.playerBench[0]!.experience=b.levelCap**3-30;
    grant(state.run,'협동 학습',5);
    expect(gains(state)).toEqual([0,30,51]);
  });
  it('기절과 레벨 상한을 유지하고 승리 보상은 다음 전투부터 적용한다',()=>{
    const state=party();
    state.run.floor=8;
    const b=state.run.battle;
    b.playerBench[0]!.hp=0;
    b.playerBench[1]!.level=b.levelCap;
    b.playerBench[1]!.experience=b.levelCap**3;
    expect(gains(state)).toEqual([27,0,0]);
    expect(amount(state.run,'경험치 증폭기')).toBe(1);
  });
});

it('만병통치약은 복구 키트와 가격과 할인이 같고 기존 상점에서도 한 번만 구매한다',()=>{
  const r=clear();
  const price=(name:string)=>goods(r).find(g=>g.name===name)!.price;
  expect(price('만병통치약')).toBe(160);
  grant(r,'할인 프로그램',1);
  expect(price('만병통치약')).toBe(price('복구 키트'));
  r.bits=144;
  delete r.market!.stock['만병통치약'];
  migrateItems(r);
  buy(r,'만병통치약');
  expect(r.bits).toBe(0);
  expect(amount(r,'만병통치약')).toBe(1);
  migrateItems(r);
  expect(r.market!.stock['만병통치약']).toBe(0);
});

it.each(['독','맹독','화상','마비','잠듦','얼음'] as const)('만병통치약으로 %s 해제 시 HP를 유지한다',status=>{
  const r=clear(),f=r.battle.player;
  grant(r,'만병통치약',1);
  f.hp=5;f.status=null;
  expect(()=>use(r,'만병통치약',0)).toThrow();
  f.hp=0;f.status=status;f.counter=3;
  expect(()=>use(r,'만병통치약',0)).toThrow();
  f.hp=5;
  use(r,'만병통치약',0);
  expect(f).toMatchObject({hp:5,status:null,counter:0});
  expect(amount(r,'만병통치약')).toBe(0);
});

it('방진망토는 공격의 상태 이상과 풀죽음, 혼란, 능력 하락을 막고 변화 기술은 허용한다',()=>{
  for(const cloak of [true,false]){
    const s=training(),a=s.enemy,b=s.player;
    b.type='물';
    if(cloak)b.plugins=['방진망토'];
    for(const id of [609,252,60])secondary(s,a,b,id,()=>0);
    after(s,a,b,196,()=>0);
    expect(b.status).toBe(cloak?null:'마비');
    expect(!!b.effects.flinch).toBe(!cloak);
    expect(!!b.effects.confusion).toBe(!cloak);
    expect(b.speedStage).toBe(cloak?0:-1);
    if(cloak){
      secondary(s,a,b,86,()=>0);
      after(s,a,b,43,()=>0);
      expect(b.status).toBe('마비');
      expect(b.defenseStage).toBe(-1);
    }
  }
});
