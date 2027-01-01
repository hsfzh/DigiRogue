import {expect,it} from 'vitest';
import data from '../data/game.json';
import {begin,canScan,endless,endlessExperience,enter,prepareGuardian,takeTurn,type Run} from '../src/battle/tower';
import {grant,rebuild,usable,use} from '../src/battle/loot';

function cleared(seed=123){
  const run=begin('agumon',['agumon'],seed);
  run.floor=100;
  run.phase='클리어';
  const player=run.battle.player=rebuild(run.battle.player,100);
  player.experience=100**3;
  return run;
}

function encounter(run:Run,floor:number){
  run.floor=floor;
  run.phase='선택';
  delete run.market;
  enter(run);
}

it('아마게몬 이후 매 34회마다 초궁극체 전원이 한 번씩 나오고 저장한 예고를 유지한다',()=>{
  let run=cleared();
  encounter(run,100);
  expect(run.battle.enemy.speciesId).toBe(data.finalBoss);
  expect(run.battle.levelCap).toBe(100);
  const pool=data.species.filter(s=>s.stage===4&&!s.boss).map(s=>s.id).sort();
  expect(pool).toHaveLength(34);
  const sequence:string[]=[];
  for(let i=1;i<=2*pool.length;i++){
    run.phase='클리어';
    endless(run);
    const predicted=run.guardians![100]!;
    expect(predicted).not.toBe(sequence.at(-1));
    const seed=run.battle.seed;
    run=JSON.parse(JSON.stringify(run));
    prepareGuardian(run);
    expect(run.battle.seed).toBe(seed);
    encounter(run,100);
    expect(run.battle.enemy).toMatchObject({speciesId:predicted,boss:true,level:100+5*i});
    expect(canScan(run)).toBe(false);
    sequence.push(predicted);
  }
  expect(sequence.slice(0,pool.length).sort()).toEqual(pool);
  expect(sequence.slice(pool.length).sort()).toEqual(pool);
  expect(sequence.slice(pool.length)).not.toEqual(sequence.slice(0,pool.length));
});

it('기존 무한 도전의 예고를 한 번만 갱신하며 레벨업 데이터 사용 시 경험치를 보존한다',()=>{
  const run=cleared();
  run.floor=98;
  run.phase='정비';
  const f=run.battle.player;
  grant(run,'레벨업 데이터',1);
  expect(usable(run,'레벨업 데이터',f)).toBe(false);
  run.loop=1;
  run.guardians={100:data.finalBoss};
  prepareGuardian(run);
  expect(run.guardians[100]).not.toBe(data.finalBoss);
  prepareGuardian(run);
  expect(run.remainingBosses).toHaveLength(33);
  f.experience+=500;
  const hp=f.maxHp;
  use(run,'레벨업 데이터',0);
  expect(f.level).toBe(101);
  expect(f.maxHp).toBeGreaterThan(hp);
  expect(f.experience).toBe(101**3+500);
});

it('100레벨에서 전투 경험치로 레벨과 능력치가 오르고 기절한 동료는 그대로다',()=>{
  const run=cleared();
  endless(run);
  encounter(run,100);
  const b=run.battle;
  b.playerBench=[{...structuredClone(b.player),instance:1,hp:0}];
  b.player.slots=[{id:129,pp:10}];
  b.player.spAttack=99999;
  b.enemy.type='노말';
  b.enemy.slots=[{id:150,pp:5}];
  const hp=b.player.maxHp;
  takeTurn({version:1,unlocked:['agumon'],run},129);
  expect(run.phase).toBe('클리어');
  expect(run.battle.player.level).toBe(101);
  expect(run.battle.player.maxHp).toBeGreaterThan(hp);
  expect(run.battle.playerBench[0]!.level).toBe(100);
});

it('전투 선택과 경험치 보너스가 달라도 500층까지 보스와의 레벨 차이가 누적되지 않는다',()=>{
  for(const [optional,multiplier] of [[false,1],[false,10],[true,10],[true,1000]] as const){
    const run=cleared();
    let level=100,xp=level**3;
    for(let i=1;i<=40;i++){
      run.phase='클리어';
      endless(run);
      for(const floor of [91,92,93,94,95,96,97,98,100]){
        if(!optional&&(floor===93||floor===97))continue;
        if(floor!==91)encounter(run,floor);
        xp+=endlessExperience(run,level,multiplier);
        while((level+1)**3<=xp)level++;
      }
      const boss=run.battle.enemy.level;
      expect(boss).toBe(100+5*i);
      expect(Math.abs(level-boss)).toBeLessThan(12);
    }
  }
});

it.each([10,90])('%i층 수호자 스캔은 보상을 지급하고 일반 개체로 영입한다',floor=>{
  const run=begin('agumon',['agumon'],42);
  encounter(run,floor);
  const save={version:1 as const,run,unlocked:['agumon'],tickets:0};
  run.battle.seed=1;
  takeTurn(save,'scan');
  expect(run.battle.playerBench[0]).toMatchObject({speciesId:run.battle.enemy.speciesId,boss:false});
  expect(save.tickets).toBe(2);
  expect(run.phase).toBe('정비');
});

it('100층부터 수호자 스캔은 거부하고 무한 모드 일반 전투는 영입을 허용한다',()=>{
  const run=cleared();
  encounter(run,99);
  expect(canScan(run)).toBe(true);
  const save={version:1 as const,run,unlocked:['agumon']};
  function blocked(){
    const before=structuredClone(run);
    expect(canScan(run)).toBe(false);
    expect(()=>takeTurn(save,'scan')).toThrow('스캔 불가');
    expect(run).toEqual(before);
  }
  encounter(run,100);
  blocked();
  run.phase='클리어';
  endless(run);
  encounter(run,91);
  expect(run.battle.enemy.boss).toBe(false);
  expect(canScan(run)).toBe(true);
  run.battle.seed=1;
  const id=run.battle.enemy.speciesId;
  takeTurn(save,'scan');
  expect(run.battle.playerBench[0]!.speciesId).toBe(id);
  expect(run.phase).toBe('정비');
  encounter(run,100);
  blocked();
});

it('기존 저장의 90층 초궁극체는 마지막 체력 구간에서만 영입하고 스타팅으로 해금하지 않는다',()=>{
  const run=cleared();
  encounter(run,90);
  run.battle.enemy.speciesId='omegamon';
  expect(canScan(run)).toBe(false);
  run.phaseNumber=2;
  expect(canScan(run)).toBe(true);
  const save={version:1 as const,run,unlocked:['agumon'],owned:[] as string[]};
  run.battle.seed=1;
  takeTurn(save,'scan');
  expect(run.battle.playerBench[0]).toMatchObject({speciesId:'omegamon',boss:false});
  expect(save.owned).toContain('omegamon');
  expect(save.unlocked).not.toContain('omegamon');
});
