import {rarity} from '../src/content/rarity';
import {describe,it,expect} from 'vitest';
import data from '../data/game.json';
import {species,move} from '../src/content/catalog';
import {recordGrowth,decideSkill,levelStats,begin,enter,advance,canEscape,canScan,takeTurn,prepare,roll,type Save} from '../src/battle/tower';
import {fighter,choices} from '../src/battle/turn';
import {cap,guardian,wild,wildStage,foeLevel} from '../src/battle/encounters';
import {evolve,options,unlockRoutes,setMove} from '../src/battle/evolution';
import {amount,evolutionRewards,claimEvolutionReward,drawCards,isGear,rebuild,claim,grant,learnedMoves,team} from '../src/battle/loot';
import {visit,leave,rest,chooseEvent,specialBuy,research} from '../src/battle/rooms';
import {previewFactor,calculate} from '../src/battle/power';
import {effectivePower} from '../src/battle/rules';

function setup(id='agumon',level=5) {
  const r=begin('agumon',['agumon'],42);
  const save:Save={version:1,run:r,unlocked:['agumon']};
  r.battle.player=fighter(id,level,r.battle.player.iv);
  r.phase='정비';prepare(r);
  return {r,save,b:r.battle};
}
describe('100층 타워',()=>{
  it('80층에서 현재 파티의 성장기에 맞는 문장을 하나 선택한다',()=>{
    const {r,b}=setup('agumon',75);
    r.floor=80;
    r.evolutionReward=true;
    r.market={cards:[],rolls:0,stock:{}};
    expect(evolutionRewards(r).slice(3)).toEqual(['용기의 문장']);
    b.playerBench=[fighter('gabumon',5,b.player.iv)];
    expect(evolutionRewards(r).slice(3)).toEqual(['용기의 문장','우정의 문장']);
    b.player=fighter('greymon',75,b.player.iv);
    expect(evolutionRewards(r).slice(3)).toEqual(['우정의 문장']);
    expect(()=>claimEvolutionReward(r,4)).toThrow();
    claimEvolutionReward(r,3);
    expect(amount(r,'우정의 문장')).toBe(1);
    expect(()=>claimEvolutionReward(r,0)).toThrow();
  });
  it('80층에서 받은 문장은 같은 층 무료 보상에서도 제외하고 사용 후 복원해도 다시 주지 않는다',()=>{
    const {r,b,save}=setup('agumon',75);
    b.playerBench=[fighter('gabumon',5,b.player.iv)];
    r.floor=80;
    r.evolutionReward=true;
    const name='용기의 문장';
    r.market={cards:[{name,rank:3,qty:1}],rolls:0,stock:{}};
    claimEvolutionReward(r,3);
    expect(r.market.cards[0]?.name).toBe('비트');
    expect(()=>grant(r,name,1)).toThrow();
    expect(evolutionRewards(r).slice(3)).toEqual(['우정의 문장']);
    evolve(save,0,'agumon-bond-of-bravery');
    b.player=fighter('agumon',75,b.player.iv);
    const restored=JSON.parse(JSON.stringify(r));
    expect(amount(restored,name)).toBe(0);
    expect(()=>grant(restored,name,1)).toThrow();
    expect(evolutionRewards(restored).slice(3)).toEqual(['우정의 문장']);
    const rolls=[.8,0,0];
    expect(drawCards(restored,()=>rolls.shift()??0,1)[0]?.name).toBe('우정의 문장');
    expect(evolutionRewards(setup().r)).toContain(name);
  });
  it('일반 보상에서 얻은 우정의 문장은 80층 선택 목록에서 제외한다',()=>{
    const {r}=setup('gabumon');
    r.market={cards:[{name:'우정의 문장',rank:3,qty:1}],rolls:0,stock:{}};
    claim(r,0);
    r.floor=80;
    expect(evolutionRewards(r)).not.toContain('우정의 문장');
  });
  it('현재 성장기 종과 층수에 따라 영웅 보상 문장을 추첨한다',()=>{
    const {r,b}=setup('agumon',75);
    const first=(chance=0,index=0)=>{
      const rolls=[.96,chance,index];
      return drawCards(r,()=>rolls.shift()??0)[0]!;
    };
    r.floor=49;
    expect(first().name).toBe('용기의 문장');
    expect(first(.155).name).toBe('용기의 문장');
    expect(first(.156).name).not.toBe('용기의 문장');
    r.floor=51;
    expect(first(.289).name).toBe('용기의 문장');
    expect(first(.290).name).not.toBe('용기의 문장');
    b.playerBench=[fighter('gabumon',5,b.player.iv)];
    expect(first(0,.5).name).toBe('우정의 문장');
    b.player=fighter('greymon',75,b.player.iv);
    expect(first().name).toBe('우정의 문장');
    r.market={cards:[first()],rolls:0,stock:{}};
    b.playerBench=[];
    expect(first().name).not.toContain('문장');
    claim(r,0);
    expect(r.claimedItem).toBe('비트');
  });
  it('수호자 단계와 후보 수를 확인하고 이전 저장에서 잘못된 예고만 교체한다',()=>{
    const stages=[0,1,1,2,2,3,3,3,3,4];
    const sizes=[39,152,152,199,199,150,150,150,37,1];
    stages.forEach((stage,i)=>{
      const floor=(i+1)*10;
      const pool=new Set(Array.from({length:500},(_,n)=>guardian(floor,()=>n/500)));
      expect(pool.size).toBe(sizes[i]);
      for(const id of pool){
        expect(species(id).stage).toBe(stage);
        if(floor===90)expect(rarity(species(id))).toBeGreaterThanOrEqual(2);
        expect(guardian(floor,()=>{throw Error('재추첨');},id)).toBe(id);
      }
    });
    for(const [floor,old] of [[10,'greymon'],[30,'metalgreymon'],[50,'wargreymon'],[90,'omegamon']] as const){
      const r=begin('agumon',['agumon'],42);
      r.phase='선택';r.floor=floor;r.guardians={[floor]:old};
      enter(r);
      expect(r.battle.enemy.speciesId).not.toBe(old);
      expect(r.battle.enemy.speciesId).toBe(r.guardians![floor]);
      expect(species(r.battle.enemy.speciesId).stage).toBe(stages[floor/10-1]);
    }
  });
  it('1층부터 100층까지 저장 복원, 수호자 10전, 완전 회복, 마지막 정산과 중복 방지',()=>{
    let save:Save={version:1,run:begin('agumon',['agumon'],42),unlocked:['agumon']};
    enter(save.run!);
    let bosses=0,bonusChips=0,tickets=0;
    for(let floor=1;floor<=100;floor++){
      save=JSON.parse(JSON.stringify(save));
      const r=save.run!;
      expect(r.floor).toBe(floor);
      if(r.phase==='선택'){
        if(floor%10===9){
          visit(r,'안전 거점');
          rest(r,-1);expect(()=>rest(r,-1)).toThrow();leave(r);continue;
        }
        visit(r,floor%10===5?'엘리트':'일반전');
      }
      expect(r.phase).toBe('전투');
      const b=r.battle,g=b.enemy;
      expect(b.levelCap).toBe(cap(floor));
      expect(g.boss).toBe(floor%10===0);
      if(!r.rival&&!g.boss)expect(species(g.speciesId).stage).toBeLessThan(4);
      if(g.boss){
        bosses++;
        expect(g.speciesId).toBe(r.guardians![floor]);
        expect(species(g.speciesId).stage).toBe([0,1,1,2,2,3,3,3,3,4][floor/10-1]);
        expect(canScan(r)).toBe(floor<100);
        expect(canEscape(r)).toBe(false);
        const normal=fighter(g.speciesId,g.level,g.iv);
        expect(g.maxHp).toBe(Math.floor(normal.maxHp*([90,100,135,145,160,212,212,212,212,208][floor/10-1]!)/100));
        for(const key of ['attack','defense','spAttack','spDefense','speed'] as const){
          const base=floor===100?Math.floor(normal[key]*110/100):normal[key];
          const scale=[.90,.95,1.05,1.10,1.25,1.44,1.44,1.44,1.44,1.31][floor/10-1]!;
          expect(g[key]).toBe(key==='defense'||key==='spDefense'?base:Math.floor(base*scale));
        }
        b.player.slots=[{id:12,pp:1}];
        expect(choices(b.player,b)).not.toContain(12);
        if(floor===100)expect(g).toMatchObject({speciesId:'armagemon',level:100});
      }
      // 전투 난이도와 분리해 매 층 승리 및 정산 경로를 검증한다.
      b.player.slots=[{id:129,pp:move(129).pp}];g.type='노말';g.hp=1;g.slots=[{id:150,pp:1}];
      const before=r.chips;
      takeTurn(save,129);
      for(let n=1;n<(r.rival?.length??1);n++){
        const foe=r.battle.enemy;
        foe.hp=1;foe.type='노말';foe.slots=[{id:150,pp:1}];
        takeTurn(save,129);
      }
      if(floor===40||floor===70)expect(r.legendaryCores).toBe(floor===40?1:2);
      if(floor===80){
        expect(r.evolutionReward).toBe(true);
        expect(()=>claim(r,0)).toThrow();
        const copy=JSON.parse(JSON.stringify(r));
        const x=structuredClone(r);
        claimEvolutionReward(x,2);
        expect(x.xAntibodies).toBe(1);
        expect(x.market).toEqual(r.market);
        expect(()=>claimEvolutionReward(x,1)).toThrow();
        const beforeCore=copy.burstCores;
        claimEvolutionReward(copy,1);
        expect(copy.burstCores).toBe(beforeCore+1);
        expect(copy.market).toEqual(r.market);
        expect(()=>claimEvolutionReward(copy,0)).toThrow();
        claimEvolutionReward(r,0);
      }
      expect(r.chips-before).toBe([50,80].includes(floor)?1:0);
      const earned=floor===100?6:floor%10===0?2:[8,25,45,65,85,95].includes(floor)?1:0;
      tickets+=earned;
      expect(save.tickets??0).toBe(tickets);
      if(earned)expect(r.summary).toContain('뽑기권 +'+earned);
      if(g.boss){
        expect(r.battle.player.hp).toBe(r.battle.player.maxHp);
        expect(r.battle.player.slots[0]!.pp).toBe(move(129).pp);
        expect(r.reward).toBe(Math.floor((100+15*(floor/10))*(100+15*(r.inventory?.['데이터 압축']??0))/100));
        if(floor<100)expect(r.market!.cards.some(c=>c.rank>=2)).toBe(true);
      }
      if(floor===100){
        expect(r.phase).toBe('클리어');
        expect(r.market).toBeUndefined();
        expect(r.chips).toBe(2+bonusChips);
        expect(()=>takeTurn(save,129)).toThrow();
        expect(save.clears).toHaveLength(1);break;
      }
      expect(r.market).toBeDefined();
      expect(r.market!.cards).toHaveLength(floor>=60?5:floor>=30?4:3);
      if(r.market!.cards[0]!.name==='조그레스 칩')bonusChips+=r.market!.cards[0]!.qty;
      claim(r,0);advance(r);
    }
    expect(bosses).toBe(10);
    expect(save.tickets).toBe(30);
    expect(save.badges).toContain('agumon');
  });
  it('성장기 야생은 등급을 먼저 뽑고 같은 등급에서 균등하게 고른다',()=>{
    for(const [rank,roll] of [.2,.7,.97].entries()){
      const ids=data.species.filter(f=>f.stage===0&&rarity(f)===rank).map(f=>f.id);
      const draws=ids.map((_,i)=>{
        const values=[.5,roll,(i+.5)/ids.length,.5];
        return wild(12,()=>values.shift()!).at(-1);
      });
      expect(draws.sort()).toEqual([...ids].sort());
    }
    const runs=['guilmon','gabumon'].map(id=>begin(id,[id],42));
    for(const r of runs){r.phase='선택';r.floor=18;r.battle.seed=12581;enter(r);}
    expect(runs[0]!.battle.enemy.speciesId).toBe(runs[1]!.battle.enemy.speciesId);
  });
  it('일반전의 단계별 확률과 엘리트의 최고 단계는 그대로 유지한다',()=>{
    for(const [floor,rates] of [[18,[100,0,0,0]],[21,[40,60,0,0]],[41,[0,50,50,0]],[71,[0,0,65,35]],[91,[0,0,30,70]]] as const){
      const counts=[0,0,0,0];
      for(let i=0;i<100;i++){
        const id=wild(floor,()=>(i+.5)/100).at(-1)!;
        const stage=species(id).stage;
        counts[stage]=counts[stage]!+1;
      }
      expect(counts).toEqual(rates);
      expect(species(wild(floor,()=>0,true).at(-1)!).stage).toBe(wildStage(floor,1));
    }
  });
  it('야생 상한, 계열, 전용 종과 시드별 수호자 선택을 검증한다',()=>{
    const {b}=setup();
    const excluded=new Set(data.species.flatMap(s=>s.links.filter(l=>l.partner).map(l=>l.id)));
    for(let floor=1;floor<100;floor++){
      for(let i=0;i<30;i++){
        const path=wild(floor,()=>roll(b));
        const id=path.at(-1)!;
        expect(species(path[0]!).stage).toBe(0);
        expect(excluded.has(id)||id.startsWith('imperialdramon-')||species(id).boss).toBe(false);
        expect([wildStage(floor,0),wildStage(floor,.999)]).toContain(species(id).stage);
      }
    }
    expect([20,21,41,71,91].map(n=>wildStage(n,.5))).toEqual([0,1,2,2,3]);
    expect(guardian(10,()=>0)).not.toBe(guardian(10,()=>.99));
    expect(foeLevel(100,()=>0)).toBe(100);
    expect(foeLevel(10,()=>.5)).toBe(6);
    expect(foeLevel(20,()=>.5)).toBe(14);
    expect(foeLevel(35,()=>.5,true)).toBe(foeLevel(35,()=>.5)+2);
  });
  it('사건, 보물, 특별 상점, 연구소와 침식된 방',()=>{
    const {r}=setup();
    r.floor=2;advance(r);visit(r,'사건');chooseEvent(r,2);expect(r.floor).toBe(4);
    r.phase='정비';r.floor=6;advance(r);visit(r,'보물');expect(r.bits).toBe(200);
    leave(r);expect(r.floor).toBe(8);
    r.phase='정비';advance(r);visit(r,'안전 거점');r.bits=1000;
    specialBuy(r,0);expect(r.cores).toBe(2);
    expect(()=>specialBuy(r,0)).toThrow();
    grant(r,'파워',1);research(r,'파워');const key=r.lab!.choices[0]!;
    research(r,'파워',key);expect(r.inventory![key]).toBe(1);
    expect(()=>research(r,'파워')).toThrow();
    leave(r);expect(r.battle.enemy.boss).toBe(true);
    r.phase='정비';r.floor=16;advance(r);visit(r,'침식된 방');
    expect(r.elite).toBe(true);expect(r.battle.player.hp).toBeLessThan(r.battle.player.maxHp);
  });
});
describe('진화 및 조그레스',()=>{
  it('레벨 15·32·55와 단계 건너뛰기, 추가 공개, 코어 보존',()=>{
    for(const [id,lv] of [['agumon',15],['greymon',32],['metalgreymon',55],['ukkomon',55]] as const){
      const {r,b}=setup(id,lv-1);
      expect(options(r,b.player).every(o=>o.reason)).toBe(true);
      b.player.level++;prepare(r);
      const rows=options(r,b.player).filter(o=>o.kind==='일반 진화');
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.filter(o=>!o.reason).length).toBe(Math.ceil(rows.length/2));
    }
    const {r,b}=setup('agumon',15);
    const open=()=>options(r,b.player).filter(o=>!o.reason);
    expect(open()).toHaveLength(3);b.player.level=16;expect(open()).toHaveLength(3);
    grant(r,'진화 가속',1);expect(open()).toHaveLength(4);
    unlockRoutes(r,0);expect(open()).toHaveLength(6);
    expect(()=>unlockRoutes(r,0)).toThrow();
    expect(r.cores).toBe(0);
    const copy=structuredClone(r);prepare(copy);
    expect(options(copy,copy.battle.player)).toEqual(options(r,b.player));
  });
  it.each([
    ['wargreymon','wargreymon-x','X항체'],
    ['magnamon','magnamon-x','X항체'],
    ['jesmon','jesmon-x','X항체'],
    ['ulforcevdramon','ulforcevdramon-x','X항체'],
    ['megidramon','megidramon-x','X항체'],
    ['blackwargreymon','blackwargreymon-x','X항체'],
    ['beelzebumon','beelzebumon-x','X항체'],
    ['lucemon-falldown-mode','lucemon-satan-mode','버스트 코어'],
    ['omegamon','omegamon-x','X항체'],
    ['agumon','agumon-bond-of-bravery','용기의 문장'],
    ['gabumon','gabumon-bond-of-friendship','우정의 문장'],
    ['metalgarurumon','metalgarurumon-x','X항체']
  ] as const)('%s → %s 진화 조건과 기술 습득을 확인한다',(from,id,item)=>{
    const {r,b,save}=setup(from,74);
    const form=species(id);
    expect(form).toMatchObject({stage:4,starter:false,boss:false});
    expect(form.learn).toHaveLength(18);
    grant(r,item,1);
    expect(()=>evolve(save,0,id)).toThrow();
    expect(amount(r,item)).toBe(1);
    b.player=rebuild(b.player,75);
    const missing=structuredClone(save);
    grant(missing.run!,item,-1);
    grant(missing.run!,item==='X항체'?'버스트 코어':'X항체',1);
    expect(()=>evolve(missing,0,id)).toThrow();
    evolve(save,0,id);
    expect(amount(r,item)).toBe(0);
    expect(save.owned).toContain(id);
    expect(b.player.speciesId).toBe(id);
    for(const level of [75,100]){
      const ids=learnedMoves(rebuild(b.player,level)).map(m=>m.id);
      for(const t of form.learn)if(t.level<=level)expect(ids).toContain(t.id);
      expect(ids.includes(form.learn.at(-1)!.id)).toBe(level===100);
    }
  });
  it('일반 진화 시 체력 비율, 경험치, 장비와 기존 기술 PP를 보존한다',()=>{
    const {r,b,save}=setup('agumon',15),f=b.player;
    f.hp=7;f.slots[0]!.pp=1;f.plugins=['파워'];
    const old=structuredClone(f);
    unlockRoutes(r,0);evolve(save,0,'greymon');
    expect(f.hp).toBe(Math.ceil(f.maxHp*7/old.maxHp));
    expect(f).toMatchObject({experience:old.experience,iv:old.iv,slots:old.slots,plugins:old.plugins,history:['agumon','greymon']});
    const fresh=learnedMoves(f).find(t=>!f.slots.some(k=>k.id===t.id))!;
    setMove(r,0,0,fresh.id);setMove(r,0,0,old.slots[0]!.id);
    expect(f.slots[0]!.pp).toBe(1);
    expect(save.owned).toContain('greymon');
  });
  it('17종 조그레스의 31개 방향에서 칩 단독과 파트너 단독을 각각 검사한다',()=>{
    const results=new Set<string>();let total=0;
    for(const row of data.species)for(const l of row.links){
      if(!l.partner)continue;
      total++;results.add(l.id);
      const level=species(l.id).stage===4?75:32;
      const {save,r,b}=setup(row.id,level-1);
      const partner={...fighter(l.partner,5,b.player.iv),instance:2,hp:0};
      r.chips=1;
      expect(options(r,b.player).find(o=>o.id===l.id)?.reason).toBe('Lv.'+level);
      expect(()=>evolve(save,0,l.id)).toThrow();
      expect(r.chips).toBe(1);
      r.chips=0;
      b.playerBench=[partner];
      expect(()=>evolve(save,0,l.id,2)).toThrow();
      expect(b.playerBench).toEqual([partner]);
      b.playerBench=[];
      b.player=rebuild(b.player,level);
      expect(()=>evolve(save,0,l.id)).toThrow();
      expect(b.player.speciesId).toBe(row.id);
      const copy=structuredClone(save);
      copy.run!.chips=1;
      evolve(copy,0,l.id);
      expect(copy.run!.chips).toBe(0);
      expect(copy.run!.battle.player.speciesId).toBe(l.id);
      b.playerBench=[structuredClone(partner)];
      expect(()=>evolve(save,0,l.id)).toThrow();
      expect(team(r)).toHaveLength(2);
      evolve(save,0,l.id,2);
      expect(r.chips).toBe(0);
      expect(b.player.speciesId).toBe(l.id);
      expect(team(r)).toEqual([b.player]);
      expect(r.jogress![0]).toMatchObject({partner:2,mate:l.partner});
    }
    expect(results.size).toBe(17);expect(total).toBe(31);
  });
  it('선발을 파트너로 합체하면 선택한 개체만 소모하고 같은 종의 동료와 장비는 보존한다',()=>{
    const {save,r,b}=setup('aquilamon');
    b.player.instance=5;b.player.plugins=['터보'];
    const base={...fighter('tailmon',32,b.player.iv),instance:7};
    const other={...b.player,instance:8,plugins:['파워']};
    b.playerBench=[other,base];r.chips=1;
    const link=options(r,base).find(o=>o.partner==='aquilamon')!;
    evolve(save,2,link.id,5);
    expect(team(r).map(f=>f.instance)).toEqual([7,8]);
    expect(r.chips).toBe(1);
    expect(r.inventory?.['터보']).toBe(1);
    expect(other.plugins).toEqual(['파워']);
  });
  it('어느 진화 경로로도 이전 단계로 돌아갈 수 없다',()=>{
    for(const f of data.species)for(const l of f.links)expect(species(l.id).stage).toBeGreaterThanOrEqual(f.stage);
  });
  it('황제드라몬 모드 체인지는 단방향이고 칩이 필요 없다',()=>{
    const {save,b,r}=setup('imperialdramon-dragon-mode');
    evolve(save,0,'imperialdramon-fighter-mode');
    expect(()=>evolve(save,0,'imperialdramon-dragon-mode')).toThrow();
    expect(r.chips).toBe(0);expect(b.player.speciesId).toBe('imperialdramon-fighter-mode');
  });
  it('진화 기술을 재장착해도 PP가 복구되지 않는다',()=>{
    const {r,b,save}=setup('agumon',15);
    unlockRoutes(r,0);
    evolve(save,0,'greymon');
    const f=b.player;
    const t=learnedMoves(f).find(k=>!f.slots.some(s=>s.id===k.id))!;
    const old=f.slots[0]!.id;
    setMove(r,0,0,t.id);
    f.slots[0]!.pp=0;
    setMove(r,0,0,old);
    setMove(r,0,0,t.id);
    expect(f.slots[0]!.pp).toBe(0);
  });
  it('자속과 별도로 디지몬 속성과 기술 타입의 곱을 표시하고 고정 피해는 유지한다',()=>{
    const {b}=setup('agumon',40);
    const m={...move(52),power:100};
    b.enemy.attribute='바이러스';b.enemy.type='얼음';b.enemy.spDefense=b.player.spAttack;
    expect(effectivePower(b.player,m)).toBe(100);
    expect(previewFactor(b,b.player,b.enemy,m)).toBe(2.5);
    expect(calculate(b,b.player,b.enemy,m,()=>0,100)).toBe(142);
    b.enemy.attribute='데이터';b.enemy.type='물';
    expect(previewFactor(b,b.player,b.enemy,m)).toBe(.4);
    expect(previewFactor(b,b.player,b.enemy,move(49))).toBe(1);
    expect(calculate(b,b.player,b.enemy,move(49),()=>0,100)).toBe(20);
    b.enemy.type='고스트';
    expect(previewFactor(b,b.player,b.enemy,move(49))).toBe(0);
    expect(calculate(b,b.player,b.enemy,move(49),()=>0,100)).toBe(0);
  });
});

describe('전투 후 성장 정산',()=>{
  it('다수의 레벨 상승, 능력치 변화, 기술 교체와 보류를 저장한다',()=>{
    const r=begin('agumon',['agumon'],51);
    enter(r);
    const b=r.battle;
    const ally=structuredClone(b.player);
    ally.instance=12;
    b.playerBench=[ally];
    b.enemy.level=40;
    b.seed=1;
    const save:Save={version:1,unlocked:['agumon'],run:r};
    const before=levelStats(b.player);
    b.player.slots[0]!.pp=1;
    takeTurn(save,'scan');
    const copy=structuredClone(r);
    const growth=copy.growth!;
    expect(growth.rows.map(row=>row.instance)).toEqual([0,12]);
    expect(growth.rows[0]).toMatchObject({before,from:5,added:[33]});
    expect(copy.battle.player.level).toBe(8);
    expect(levelStats(copy.battle.player).hp).toBeGreaterThan(before.hp);
    expect(growth.pending.map(x=>x.id)).toEqual([33,33]);
    const previous=copy.battle.player.slots[0]!.id;
    decideSkill(copy,0);
    expect(copy.battle.player.slots[0]!.id).toBe(33);
    expect(learnedMoves(copy.battle.player).find(t=>t.id===previous)?.pp).toBe(1);
    decideSkill(copy);
    expect(copy.growth).toBeUndefined();
    expect(copy.battle.playerBench[0]!.slots[0]!.id).toBe(previous);
    expect(learnedMoves(copy.battle.playerBench[0]!).some(t=>t.id===33)).toBe(true);
  });
  it('빈 기술 칸을 자동으로 채우고 최종전은 교체 없이 정산한다',()=>{
    const r=begin('agumon',['agumon'],51);
    const f=fighter('agumon',2,r.battle.player.iv);
    recordGrowth(r,f,rebuild(f,5));
    expect(r.growth!.rows[0]!.added).toEqual([43,172]);
    expect(r.growth!.pending).toEqual([]);
    delete r.growth;
    r.floor=100;
    recordGrowth(r,r.battle.player,rebuild(r.battle.player,11));
    expect(r.growth!.rows[0]!.added).toEqual([33,116]);
    expect(r.growth!.pending).toEqual([]);
  });
  it('진화 시 이미 아는 기술은 다시 묻지 않는다',()=>{
    const r=begin('agumon',['agumon'],52);
    const f=fighter('agumon',15,r.battle.player.iv);
    const known=learnedMoves(f);
    const unit=rebuild({...f,speciesId:'greymon',learned:known});
    recordGrowth(r,f,unit);
    expect(r.growth?.reviewed).toBe(true);
    expect(r.growth!.pending.length).toBeGreaterThan(0);
    expect(r.growth!.pending.every(t=>!known.some(old=>t.id===old.id))).toBe(true);
  });
  it('초반 레벨과 최종전은 유지하고 중반 이후 야생 레벨 편차를 제한한다',()=>{
    expect(foeLevel(20,()=>.5)).toBe(14);
    for(const floor of [39,55,78,99]){
      expect(foeLevel(floor,()=>0)).toBeGreaterThanOrEqual(Math.round(.96*floor-2));
      expect(foeLevel(floor,()=>.999)).toBeLessThanOrEqual(cap(floor)+1);
    }
    expect(foeLevel(100,()=>0)).toBe(100);
  });
});

describe('버스트 진화',()=>{
  it.each([
    ['shinegreymon','shinegreymon-burst-mode'],['miragegaogamon','miragegaogamon-burst-mode'],
    ['rosemon','rosemon-burst-mode'],['ravmon','ravmon-burst-mode'],
    ['dukemon','dukemon-crimson-mode'],['beelzebumon','beelzebumon-blast-mode'],
    ['shoutmon-dx','shoutmon-x7']
  ] as const)('%s에서만 %s로 진화한다',(id,result)=>{
    const {r,save,b}=setup(id,74);
    expect(data.species.filter(f=>f.links.some(l=>l.id===result)).map(f=>f.id)).toEqual([id]);
    expect(species(result)).toMatchObject({stage:4,starter:false,links:[]});
    grant(r,'버스트 코어',1);
    expect(()=>evolve(save,0,result)).toThrow();
    expect(r.burstCores).toBe(1);
    b.player=rebuild(b.player,75);
    delete r.burstCores;
    expect(()=>evolve(save,0,result)).toThrow();
    grant(r,'버스트 코어',1);
    r.rookie=true;
    expect(()=>evolve(save,0,result)).toThrow();
    r.rookie=false;
    const mate=fighter('agumon',5,b.player.iv);
    b.playerBench=[mate];
    evolve(save,0,result);
    expect(b.player.speciesId).toBe(result);
    expect(r.burstCores).toBe(0);
    expect(b.playerBench).toEqual([mate]);
    expect(options(r,b.player)).toHaveLength(0);
  });
  it('60층부터 희귀 코어가 등장하며 장비로 취급하지 않는다',()=>{
    const {r}=setup();
    expect(isGear('버스트 코어')).toBe(false);
    const pool=(floor:number)=>{
      r.floor=floor;
      const cards=[];
      for(let i=0;i<200;i++){
        let step=0;
        cards.push(...drawCards(r,()=>step++%2?i/200:floor===60?.5:.9));
      }
      return cards.find(c=>c.name==='버스트 코어');
    };
    expect(pool(59)).toBeUndefined();
    expect(pool(60)?.rank).toBe(2);
  });
});

it.each([40,50,70,80])('성장기 도전 %i층은 적 단계에 맞게 보정하고 회복 보상을 지급한다',floor=>{
  const r=begin('agumon',['agumon'],42);
  r.phase='선택';
  r.floor=floor;
  const normal=structuredClone(r);
  r.rookie=true;
  enter(r);
  enter(normal);
  const enemy=r.battle.enemy;
  expect(enemy.level).toBe(normal.battle.enemy.level);
  expect(enemy.maxHp).toBeLessThan(normal.battle.enemy.maxHp);
  expect(enemy.attack).toBe(enemy.initial.attack);
  expect(enemy.attack).toBeLessThan(normal.battle.enemy.attack);
  r.battle.player.slots=[{id:129,pp:move(129).pp}];
  enemy.type='노말';
  enemy.hp=1;
  enemy.slots=[{id:150,pp:1}];
  takeTurn({version:1,run:r,unlocked:['agumon']},129);
  expect(r.inventory?.[floor===80?'완전 복구 디스크':'복구 키트']).toBe(1);
  expect(r.evolutionReward).toBeFalsy();
  expect(r.legendaryCores??0).toBe(0);
  expect(r.chips).toBe(0);
});

it.each([65,85,95])('%i층 라이벌의 선봉과 교체 멤버에 해당 강화 배율을 적용한다',floor=>{
  const r=begin('agumon',['agumon'],42);
  r.phase='선택';
  r.floor=floor;
  enter(r);
  for(const f of [r.battle.enemy,...r.battle.enemyBench]){
    const base=fighter(f.speciesId,f.level,f.iv);
    const reserve=floor>=85&&f!==r.battle.enemy;
    expect(f.maxHp).toBe(Math.floor(base.maxHp*(reserve?1.06:1.16)));
    for(const key of ['attack','spAttack','speed'] as const)
      expect(f.initial[key]).toBe(Math.floor(base[key]*(reserve?1.04:1.08)));
  }
});

it('성장기 도전 최종전은 전용 체력과 능력치 보정을 사용한다',()=>{
  const r=begin('agumon',['agumon'],42);
  r.phase='선택';
  r.floor=100;
  r.rookie=true;
  enter(r);
  const g=r.battle.enemy;
  const base=fighter(g.speciesId,100,g.iv);
  expect(g.maxHp).toBe(Math.floor(Math.floor(base.maxHp*245/100)*.9));
  expect(g.attack).toBe(Math.floor(Math.floor(base.attack*110/100)*.9));
  expect(g.initial.attack).toBe(g.attack);
});

describe('X진화',()=>{
  it.each([
    ['dukemon','dukemon-x',75],['sakuyamon','sakuyamon-x',75],
    ['gryzmon','panjyamon-x',32],['ikkakumon','anomalocarimon-x',32]
  ] as const)('%s → %s에 매번 X항체 1개만 소모한다',(id,result,level)=>{
    const {r,save,b}=setup(id,level-1);
    r.chips=1;r.burstCores=1;r.legendaryCores=1;
    r.knownRoutes=[id+'>'+result];
    grant(r,'X항체',1);
    expect(()=>evolve(save,0,result)).toThrow();
    expect(r.xAntibodies).toBe(1);
    b.player=rebuild(b.player,level);
    delete r.xAntibodies;
    expect(options(r,b.player).find(o=>o.id===result)).toMatchObject({kind:'X진화',reason:'X항체 부족'});
    expect(()=>evolve(save,0,result)).toThrow();
    grant(r,'X항체',1);
    r.rookie=true;
    expect(()=>evolve(save,0,result)).toThrow();
    r.rookie=false;
    evolve(save,0,result);
    expect(r).toMatchObject({chips:1,burstCores:1,legendaryCores:1,xAntibodies:0});
    expect(b.player.speciesId).toBe(result);
    if(level===75){
      expect(species(result)).toMatchObject({stage:4,starter:false,links:[]});
      expect(data.species.filter(f=>f.links.some(l=>l.id===result)).map(f=>f.id)).toEqual([id]);
    }
  });
  it('31층부터 희귀 보상에 등장하고 성장기 도전에서는 제외한다',()=>{
    const {r}=setup();
    function find(floor:number){
      r.floor=floor;
      for(let i=0;i<100;i++){
        let n=0;
        const card=drawCards(r,()=>n++%2?i/100:floor===30?.5:.9).find(c=>c.name==='X항체');
        if(card)return card;
      }
    }
    expect(isGear('X항체')).toBe(false);
    expect(find(30)).toBeUndefined();
    expect(find(31)).toEqual({rank:2,name:'X항체',qty:1});
    r.rookie=true;
    expect(find(31)).toBeUndefined();
  });
});
