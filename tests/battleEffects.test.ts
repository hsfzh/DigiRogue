import { expect, it } from 'vitest';
import { move } from '../src/content/catalog';
import { accuracy, calculate } from '../src/battle/power';
import { boost, stages } from '../src/battle/stages';
import { secondary } from '../src/battle/effects';
import { resolveTurn, training } from '../src/battle/turn';
import effects from '../data/디지로그_기술_효과.json';

it('상태 부여 84개는 발동 난수에서 상대에게 상태를 적용한다',()=>{
  const list=effects.filter(m=>m.효과처리.includes('StatusEffectAttr'));
  expect(list.length).toBe(84);
  for (const m of list) {
    const s=training();
    s.enemy.type='노말';
    secondary(s,s.player,s.enemy,m.번호,()=>0);
    expect(s.enemy.status,m.기술).not.toBeNull();
    expect(s.player.status,m.기술).toBeNull();
    if (m.확률>0 && m.확률<100) {
      s.enemy.status=null;
      secondary(s,s.player,s.enemy,m.번호,()=>m.확률);
      expect(s.enemy.status,m.기술).toBeNull();
    }
  }
});

it('단계 변화가 있는 176개 기술은 주체와 발동 조건에 따라 단계를 바꾼다',()=>{
  const list=effects.filter(m=>m.효과처리.includes('StatStageChangeAttr'));
  expect(list.length).toBe(176);
  expect(list.flatMap(m=>m.효과처리).filter(tag=>tag==='StatStageChangeAttr')).toHaveLength(180);
  for (const m of list) {
    const s=training(), id=m.번호;
    s.player.type='풀';
    s.enemy.status='독';
    s.player.stellar=true;
    s.player.slots=[{id,pp:5}];
    if ([130,800,905].includes(id)) {
      const first=resolveTurn(s,id,336).actions.find(a=>a.command===id)!;
      expect(first.charging).toBe(true);
      expect(id===130 ? first.player.defenseStage : first.player.spAttackStage).toBe(1);
      continue;
    }
    boost(id,s.player,s.enemy,s,()=>0);
    const changed=(who:'player'|'enemy')=>stages.some(k=>s[who][k]!==0);
    expect(changed('player') || changed('enemy'),m.기술).toBe(true);
    if (m.원본효과.startsWith('자신의 ')) expect(changed('player'),m.기술).toBe(true);
    if (m.원본효과.startsWith('상대의 ')) expect(changed('enemy'),m.기술).toBe(true);
  }
});

it('예약 공격은 2턴 뒤 새 출전자의 타입 면역을 검사한다',()=>{
  const s=training();
  s.player.slots=[{id:248,pp:2},{id:150,pp:5}];
  s.enemy.slots=[{id:150,pp:5},{id:100,pp:5}];
  const bench=training().enemy;
  bench.type='악';
  bench.slots=[{id:150,pp:5}];
  s.enemyBench.push(bench);
  const first=resolveTurn(s,248,150).next;
  const second=resolveTurn(first,150,100).next;
  expect(second.pending.enemy?.due).toBe(3);
  const last=resolveTurn(second,150,150).next;
  expect(last.enemy.hp).toBe(bench.hp);
  expect(last.pending.enemy).toBeUndefined();
});

it('함정은 설치 턴에 사라지지 않고 교체 진입 시 스피드를 낮춘다',()=>{
  const s=training();
  s.player.slots=[{id:564,pp:2},{id:150,pp:5}];
  s.enemy.slots=[{id:150,pp:5},{id:100,pp:5}];
  s.enemyBench.push(training().enemy);
  const first=resolveTurn(s,564,150).next;
  expect(first.enemy.team.web).toBe(1);
  const second=resolveTurn(first,150,100).next;
  expect(second.enemy.speedStage).toBe(-1);
});

it('실효 명중과 회피의 단계를 합산하되 명중 검사 생략은 유지한다',()=>{
  const s=training();
  s.enemy.evasionStage=2;
  s.player.accuracyStage=1;
  expect(accuracy(s,s.player,s.enemy,move(33))).toBe(75);
  expect(accuracy(s,s.player,s.enemy,move(129))).toBe(-1);
});

it('비와 쾌청에서 불꽃 피해가 달라지고 급소는 장막을 무시한다',()=>{
  const s=training();
  const hit=(crit=false)=>calculate(s,s.player,s.enemy,move(52),()=>0,100,crit);
  const base=hit();
  s.weather='비';
  expect(hit()).toBeLessThan(base);
  s.weather='쾌청';
  expect(hit()).toBeGreaterThan(base);
  const crit=hit(true);
  s.enemy.team.screen=4;
  expect(hit(true)).toBe(crit);
});
