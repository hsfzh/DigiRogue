import {claim} from '../src/battle/loot';
import { species } from '../src/content/catalog';
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import {visit} from '../src/battle/rooms';
import { advance, escapeBattle, syncPartnerData, begin, enter, lead, members, recruit, scanChance, starters, takeTurn, type Save } from '../src/battle/tower';
import { canSwitch, fighter, resolveTurn, training } from '../src/battle/turn';

function fresh(seed=1) {
  const unlocked=['agumon'];
  const run=begin('agumon',unlocked,seed);
  enter(run);
  const save:Save={version:1,unlocked,run};
  return {run,save};
}

describe('시작과 편성',()=>{
  it.each([
    ['blackwargreymon','metalgarurumon-black','omegamon-zwart'],
    ['kaisergreymon','magnagarurumon','susanoomon'],
    ['bryweludramon','durandamon','ragnalordmon'],
    ['imperialdramon-fighter-mode','omegamon','imperialdramon-paladin-mode']
  ])('%s 조그레스 결과는 초궁극체이며 시작할 수 없다',(base,partner,id)=>{
    expect(species(base).links).toContainEqual({id,partner});
    expect(species(id)).toMatchObject({stage:4,starter:false});
    expect(()=>begin(id,[id],1)).toThrow();
  });
  it('초궁극체 제외 572종에 잠금 이미지가 있고 각각 출발 시 공격 가능한 다른 계열과 조우한다',()=>{
    expect(starters).toHaveLength(572);
    for (const row of starters) {
      expect(existsSync('assets/digimon/'+row.id+'/secret.png')).toBe(true);
      const r=begin(row.id,[row.id],13);
      expect(r.battle.player).toMatchObject({level:5,speciesId:row.id,boss:false});
      expect(members(r.battle)).toHaveLength(1);
      enter(r);
      expect(r.battle.enemy.speciesId).not.toBe(row.id);
      expect(species(r.battle.enemy.speciesId).stage).toBe(0);
      expect(r.battle.enemy.level).toBe(2);
    }
    expect(()=>begin('bokomon',['agumon'],6)).toThrow();
    expect(()=>begin('omegamon',['omegamon'],1)).toThrow();
    expect(()=>begin('omegamon-alter-s',['omegamon-alter-s'],1)).toThrow();
  });
  it('상위 단계는 스캔한 종만 해금하며 현재 레벨로 합류하고 새 도전에서는 5레벨이 된다',()=>{
    for (const [id,chance] of [['garurumon',40],['wargreymon',20]] as const) {
      const {run,save}=fresh();
      run.battle.enemy=fighter(id,60,run.battle.enemy.iv);
      expect(scanChance(run)).toBe(chance);
      run.battle.seed=1;
      takeTurn(save,'scan');
      expect(save.unlocked).toEqual(['agumon',id]);
      expect(run.battle.playerBench[0]).toMatchObject({speciesId:id,level:60});
      expect(begin(id,save.unlocked,1).battle.player).toMatchObject({speciesId:id,level:5});
    }
  });
  it('초궁극체와 보스는 스캔 시도와 소모를 막는다',()=>{
    for(const id of ['omegamon','omegamon-alter-s','armagemon']) {
      const {run,save}=fresh();
      run.battle.enemy=fighter(id,60,run.battle.enemy.iv);
      expect(()=>takeTurn(save,'scan')).toThrow('스캔 불가');
      expect(run.scans).toBe(3);
      expect(save.unlocked).toEqual(['agumon']);
    }
  });
  it('5번째와 6번째 스캔 동료는 빈 자리에 자동 합류한다',()=>{
    for(const size of [4,5]){
      const {run,save}=fresh();
      run.battle.playerBench=Array.from({length:size-1},(_,i)=>({...training().enemy,instance:-i-1}));
      const id=run.battle.enemy.speciesId;
      run.battle.seed=1;
      takeTurn(save,'scan');
      expect(run.phase).toBe('정비');
      expect(members(run.battle)).toHaveLength(size+1);
      expect(members(run.battle)[size]?.speciesId).toBe(id);
    }
  });
  it('가득 찬 파티에서 지정한 한 자리만 교체한다',()=>{
    for(let slot=0;slot<6;slot++) {
      const {run,save}=fresh();
      run.battle.playerBench=Array.from({length:5},()=>training().enemy);
      run.battle.seed=1;
      takeTurn(save,'scan');
      expect(run.phase).toBe('영입');
      const expected=members(run.battle);
      expected[slot]=run.candidate!;
      recruit(run,slot);
      expect(members(run.battle)).toEqual(expected);
      expect(run.phase).toBe('정비');
    }
  });
  it('기본 스캔 성공률과 상태 및 실패 보정을 계산한다',()=>{
    const {run}=fresh();
    const enemy=run.battle.enemy;
    for(const [attempts,chance] of [50,60,70,80,80].entries()){
      run.failures=attempts;
      expect(scanChance(run)).toBe(chance);
    }
    run.failures=0;
    enemy.maxHp=20; enemy.hp=10;
    expect(scanChance(run)).toBe(75);
    enemy.hp=6;
    expect(scanChance(run)).toBe(85);
    enemy.status='독'; run.failures=6;
    expect(scanChance(run)).toBe(95);
  });
  it('실패 시에만 적이 행동하며 성공 시 해금 후 개체치를 보존한다',()=>{
    const {run,save}=fresh();
    const enemy=run.battle.enemy;
    run.battle.seed=10000;
    expect(takeTurn(save,'scan')).toHaveLength(1);
    expect(run.failures).toBe(1);
    run.battle.seed=1;
    const before=run.battle.enemy;
    expect(takeTurn(save,'scan')).toHaveLength(0);
    expect(run.scans).toBe(1);
    expect(run.phase).toBe('정비');
    expect(save.unlocked).toContain(enemy.speciesId);
    expect(run.battle.playerBench[0]!.iv).toEqual(before.iv);
    expect(run.battle.playerBench[0]!.hp).toBe(Math.ceil(before.maxHp/2));
    expect(run.bits).toBe(130);
    claim(run,0);
    lead(run,0);
    expect(run.battle.player.speciesId).toBe(enemy.speciesId);
    enter(run);
    expect(run.floor).toBe(2);
    expect(members(run.battle).map(f=>f.speciesId)).not.toContain(run.battle.enemy.speciesId);
  });
  it('여섯 칸을 넘겨 영입할 수 없고 포기해도 해금은 남는다',()=>{
    const {run,save}=fresh();
    run.battle.playerBench=Array.from({length:5},()=>training().enemy);
    run.battle.seed=1;
    takeTurn(save,'scan');
    expect(()=>recruit(run,6)).toThrow();
    recruit(run,null);
    expect(save.unlocked.length).toBe(2);
    expect(members(run.battle)).toHaveLength(6);
  });
  it('대기 HP와 PP, 주요 상태를 보존하고 교체 후 들어온 동료가 피격된다',()=>{
    const b=training();
    const incoming=fighter('agumon',10,b.player.iv);
    b.playerBench=[incoming];
    b.player.attackStage=3;
    b.player.status='화상';
    const r=resolveTurn(b,{switchTo:0},33);
    expect(r.actions.map(a=>a.side)).toEqual(['enemy']);
    expect(r.next.turn).toBe(2);
    expect(r.next.player.hp).toBeLessThan(incoming.hp);
    expect(r.next.playerBench[0]).toMatchObject({hp:b.player.hp,slots:b.player.slots,status:'화상',attackStage:0});
  });
  it('구속 또는 기절한 대상을 거부하고 선발 기절 후에는 추가 행동 없이 교체한다',()=>{
    const {save,run}=fresh();
    const b=run.battle;
    b.playerBench=[training().enemy,training().player];
    b.playerBench[1]!.hp=0;
    expect(canSwitch(b,1)).toBe(false);
    b.player.effects.trapped=-1;
    expect(canSwitch(b,0)).toBe(false);
    b.player.hp=1;
    b.enemy.slots=[{id:33,pp:10}];
    b.player.slots=[{id:150,pp:5}];
    takeTurn(save,150);
    expect(run.battle.player.hp).toBe(0);
    expect(run.phase).toBe('전투');
    const turn=run.battle.turn;
    const pp=run.battle.enemy.slots[0]!.pp;
    expect(takeTurn(save,{switchTo:0})).toEqual([]);
    expect(run.battle.turn).toBe(turn);
    expect(run.battle.enemy.slots[0]!.pp).toBe(pp);
  });
});

it('이전 저장을 이어갈 때 새 부속성을 반영하고 현재 장착 기술과 PP를 보존한다',()=>{
  const {run}=fresh();
  const unit=fighter('ultimatebrachiomon',70,run.battle.player.iv);
  unit.nativeType=unit.type='강철';
  unit.slots[0]!.pp=1;
  const slots=structuredClone(unit.slots);
  run.battle.playerBench.push(unit);
  syncPartnerData(run);
  expect(unit).toMatchObject({type:'땅',nativeType:'땅',slots});
});

it('기존 파티의 초궁극체 공격 수치를 한 번만 갱신하고 잔여 HP와 PP를 유지한다',()=>{
  const {run}=fresh();
  const unit=fighter('examon',90,run.battle.player.iv);
  const {attack,spAttack}=unit;
  unit.baseAttack=110;
  unit.attack=unit.initial.attack=unit.spAttack=unit.initial.spAttack=200;
  unit.hp=7;
  unit.slots[0]!.pp=1;
  run.battle.playerBench.push(unit);
  syncPartnerData(run);
  expect(unit).toMatchObject({baseAttack:species("examon").base.attack,attack,spAttack,initial:{attack,spAttack},hp:7});
  expect(unit.slots[0]!.pp).toBe(1);
  const snapshot=structuredClone(unit);
  syncPartnerData(run);
  expect(unit).toEqual(snapshot);
});

describe('구역 내 선봉 능력 단계',()=>{
  it('승리와 저장 복원 후 상승과 하락을 유지하고 등장 효과를 중복 적용하지 않는다',()=>{
    const {run,save}=fresh();
    const {player,enemy}=run.battle;
    Object.assign(player,{attackStage:2,defenseStage:-1,speedStage:1,accuracyStage:-2,evasionStage:3});
    player.slots=[{id:129,pp:4}];
    enemy.slots=[{id:150,pp:4}];
    enemy.hp=1;
    enemy.type='노말';
    takeTurn(save,129);
    expect(run.phase).toBe('정비');
    const restored:typeof run=JSON.parse(JSON.stringify(run));
    delete restored.market;
    restored.battle.player.trait='순풍';
    advance(restored);
    expect(restored.battle.player).toMatchObject({defenseStage:-1,speedStage:1,accuracyStage:-2,evasionStage:3});
    expect(restored.leadStages).toBeUndefined();
  });

  it.each([[2,3],[8,0],[10,3],[11,0],[100,0]] as const)('%i층 진입 시 특공 단계', (floor,value)=>{
    const {run}=fresh();
    run.battle.player.spAttackStage=3;
    escapeBattle(run);
    run.floor=floor-1;
    enter(run);
    expect(run.battle.player.spAttackStage).toBe(value);
  });

  it.each([2,8,10,11,25,45,65,85,95,100])('%i층 입장 시 파티 상태이상과 지속 횟수',floor=>{
    const {run}=fresh();
    escapeBattle(run);
    run.floor=floor-1;
    const p=run.battle.player;
    const ally=fighter('bokomon',5,p.iv);
    run.battle.playerBench.push(ally);
    Object.assign(p,{hp:3,status:'마비'});
    Object.assign(ally,{hp:2,status:'맹독',counter:4});
    enter(run);
    const keep=floor===2||floor===10;
    expect(p).toMatchObject({hp:3,status:keep?'마비':null});
    expect(ally).toMatchObject({hp:2,status:keep?'맹독':null,counter:keep?4:0});
  });

  it('선봉을 바꿨다가 복귀하거나 사건에 진입하면 초기화한다',()=>{
    for(const event of [true,false]){
      const {run}=fresh();
      run.battle.player.spDefenseStage=-2;
      escapeBattle(run);
      expect(run.leadStages?.values.spDefenseStage).toBe(-2);
      if(event){
        run.floor=2;
        advance(run);
        visit(run,'사건');
      }else{
        run.battle.playerBench.push(fighter('bokomon',5,run.battle.player.iv));
        lead(run,0);
        lead(run,0);
      }
      expect(run.leadStages).toBeUndefined();
    }
  });
});
