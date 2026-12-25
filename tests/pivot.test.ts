import {it,expect} from 'vitest';
import {fighter,resolveTurn,training,canSwitch} from '../src/battle/turn';
import {begin,takeTurn,type Save} from '../src/battle/tower';

function setup(id=369,fast=true){
  const b=training();
  b.manualReplacement=true;
  b.player.slots=[{id,pp:3}];
  b.enemy.slots=[{id:33,pp:3}];
  b.player.speed=fast?500:1;
  b.enemy.speed=50;
  b.enemy.type='노말';
  b.enemy.hp=b.enemy.maxHp=500;
  b.player.hp=b.player.maxHp=500;
  b.playerBench=['gabumon','guilmon','renamon'].map((name,i)=>({
    ...fighter(name,25,b.player.iv),instance:i+1
  }));
  b.playerBench[2]!.hp=0;
  return b;
}

it.each([369,521,812])('선공 교대기 %i 사용 후 선택한 두 번째 동료가 남은 공격을 받는다',id=>{
  const b=setup(id);
  const hit=resolveTurn(b,id,33);
  const s=hit.next;
  expect(hit.actions.map(a=>a.side)).toEqual(['player']);
  expect(s.turn).toBe(1);
  expect(s.enemy.hp).toBeLessThan(500);
  expect(s.pivot).toEqual({moveId:id,enemyMove:33});
  expect(s.player.slots[0]!.pp).toBe(2);
  expect(canSwitch(s,2)).toBe(false);
  expect(()=>resolveTurn(s,{switchTo:2})).toThrow();
  expect(()=>resolveTurn(s,id)).toThrow();
  const {next,actions}=resolveTurn(s,{switchTo:1});
  expect(actions.map(a=>a.side)).toEqual(['enemy']);
  expect(next.player.speciesId).toBe('guilmon');
  expect(next.player.hp).toBeLessThan(next.player.maxHp);
  expect(next.playerBench[1]!.hp).toBe(500);
  expect(next.enemy.hp).toBe(s.enemy.hp);
  expect(next.enemy.slots[0]!.pp).toBe(2);
  expect(next.turn).toBe(2);
  expect(next.pivot).toBeUndefined();
});

it('후공 교대 시 추가 행동 없이 턴 종료 효과를 한 번만 적용한다',()=>{
  const b=setup(369,false);
  b.field.gravity=3;
  const hit=resolveTurn(b,369,33);
  expect(hit.actions.map(a=>a.side)).toEqual(['enemy','player']);
  expect(hit.next.field.gravity).toBe(3);
  const {next,actions}=resolveTurn(hit.next,{switchTo:1});
  expect(actions).toHaveLength(0);
  expect(next.player.hp).toBe(next.player.maxHp);
  expect(next.field.gravity).toBe(2);
  expect(next.enemy.slots[0]!.pp).toBe(2);
  expect(next.turn).toBe(2);
});

it('무효, 방어, 대기 멤버 없음, 마지막 상대 기절 시 선택 생략',()=>{
  const b=setup(521);
  b.enemy.type='땅';
  expect(resolveTurn(b,521,33).next.pivot).toBeUndefined();
  const p=setup();
  p.enemy.slots=[{id:182,pp:1}];
  expect(resolveTurn(p,369,182).next.pivot).toBeUndefined();
  const solo=setup();
  solo.playerBench=[];
  expect(resolveTurn(solo,369,33).next.pivot).toBeUndefined();
  const win=setup();
  win.enemy.hp=1;
  const end=resolveTurn(win,369,33).next;
  expect(end.result).toBe('승리');
  expect(end.pivot).toBeUndefined();
});

it('타워에서 교대 중 추가 입력을 막고 선택한 동료의 출전만 기록한다',()=>{
  const run=begin('agumon',['agumon'],42);
  run.phase='전투';run.battle=setup();
  const save:Save={version:1,run,unlocked:['agumon']};
  takeTurn(save,369);
  expect(()=>takeTurn(save,'scan')).toThrow();
  expect(()=>takeTurn(save,{switchTo:2})).toThrow();
  expect(takeTurn(save,{switchTo:1})).toHaveLength(1);
  expect(run.active).toEqual([0,2]);
  expect(run.battle.turn).toBe(2);
});

it('라이벌의 선봉만 기절시키면 교대 후 다음 상대가 등장한다',()=>{
  const b=setup();
  b.enemy.hp=1;
  b.enemyBench=[fighter('renamon',10,b.enemy.iv)];
  const hit=resolveTurn(b,369,33);
  expect(hit.next.pivot?.moveId).toBe(369);
  const result=resolveTurn(hit.next,{switchTo:1});
  expect(result.actions).toHaveLength(0);
  expect(result.next.enemy.speciesId).toBe('renamon');
  expect(result.next.turn).toBe(2);
});

it('수호자 단계 전환 후에도 교대 선택과 남은 턴을 한 번씩 처리한다',()=>{
  const run=begin('agumon',['agumon'],42);
  run.phase='전투';run.floor=30;run.battle=setup();
  run.battle.enemy.boss=true;
  run.battle.enemy.maxHp=100;run.battle.enemy.hp=51;
  const save:Save={version:1,run,unlocked:['agumon']};
  takeTurn(save,369);
  expect(run.phaseNumber).toBe(2);
  expect(run.battle.enemy.speedStage).toBe(0);
  expect(run.battle.enemy.hp).toBe(50);
  expect(run.battle.pivot?.moveId).toBe(369);
  takeTurn(save,{switchTo:0});
  expect(run.battle.turn).toBe(2);
  expect(run.battle.player.speciesId).toBe('gabumon');
  expect(run.phase).toBe('전투');
});

it('최종 수호자 3단계에서 공격이 오르지 않고 기존 약화도 유지된다',()=>{
  const run=begin('agumon',['agumon'],42);
  run.phase='전투';run.floor=100;run.phaseNumber=2;run.battle=setup(129);
  Object.assign(run.battle.enemy,{boss:true,maxHp:300,hp:101,attackStage:-2,defenseStage:-3});
  takeTurn({version:1,run,unlocked:['agumon']},129);
  expect(run.phaseNumber).toBe(3);
  expect(run.battle.enemy).toMatchObject({hp:100,attackStage:-2,spAttackStage:0,speedStage:0,defenseStage:-3,spDefenseStage:-1});
});
