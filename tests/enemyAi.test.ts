import {it,expect} from 'vitest';
import {training,chooseEnemy} from '../src/battle/turn';
import {chooseRanked} from '../src/battle/enemyAi';
import {calculate} from '../src/battle/power';
import {move} from '../src/content/catalog';
import {begin} from '../src/battle/tower';
import {gear,migrateItems} from '../src/battle/loot';

function duel(...ids:number[]){
  const s=training();
  s.enemy.slots=ids.map(id=>({id,pp:10}));
  s.player.hp=s.player.maxHp=500;
  return s;
}
it('야생은 차선책을 섞고 수호자는 점수 차가 큰 경우 더 자주 최선책을 고른다',()=>{
  const s=training();
  const count=(smart:boolean)=>{
    let best=0;
    for(let i=0;i<1000;i++){
      s.seed=Math.imul(i,2654435761);
      if(chooseRanked([{id:33,value:90},{id:10,value:9}],s,smart)===33)best++;
    }
    return best;
  };
  expect(count(false)).toBeGreaterThan(550);
  expect(count(false)).toBeLessThan(700);
  expect(count(true)).toBeGreaterThan(900);
});
it('체력, 면역, 대타, 날씨, 공격 상승 한도를 고려하고 전투 상태를 바꾸지 않는다',()=>{
  for(const [support,attack] of [[105,33],[86,33],[164,33],[240,55],[14,33]] as const){
    const s=duel(support,attack);
    if(support===105)s.enemy.hp=3;
    const before=structuredClone(s);
    const picks=()=>new Set(Array.from({length:40},(_,i)=>chooseEnemy({...s,seed:Math.imul(i,2654435761)})));
    expect(picks(),String(support)).toContain(support);
    expect(s).toEqual(before);
    if(support===105)s.enemy.hp=s.enemy.maxHp;
    if(support===86)s.player.type='땅';
    if(support===164)s.enemy.substitute=5;
    if(support===240)s.weather='비';
    if(support===14)s.enemy.attackStage=6;
    expect([...picks()]).toEqual([attack]);
  }
});
it('마무리 공격과 강제 행동을 우선한다',()=>{
  const s=duel(105,33);
  s.enemy.hp=3;s.player.hp=1;
  expect(chooseEnemy(s)).toBe(33);
  s.enemy.forced=105;
  expect(chooseEnemy(s)).toBe(105);
});
it('기존 고급 장비, 가방, 보상, 상점과 교환 목록을 새 장비로 전환한다',()=>{
  const r=begin('agumon',['agumon'],42);
  r.inventory={'대타분쇄기':2};
  r.battle.player.plugins=['기상증폭기','터보'];
  r.special=['대타분쇄기'];
  r.lab={key:'기상증폭기',choices:['대타분쇄기']};
  r.market={stock:{'대타분쇄기':1},rolls:0,cards:[{name:'기상증폭기',rank:1,qty:1}]};
  migrateItems(r);migrateItems(r);
  expect(r.inventory).toEqual({'강타벨트':2});
  expect(r.battle.player.plugins).toEqual(['수호방패','터보']);
  expect(r.special).toEqual(['강타벨트']);
  expect(r.market.stock['강타벨트']).toBe(1);
  expect(r.market.cards[0]!.name).toBe('수호방패');
  expect(r.lab).toEqual({key:'수호방패',choices:['강타벨트']});
  expect(Object.keys(gear)).toHaveLength(45);
});
it('강타벨트는 위력 80부터, 수호방패는 남은 HP 절반부터 적용한다',()=>{
  const s=training(),a=s.enemy,b=s.player;
  a.level=90;
  const hit=(id:number)=>calculate(s,a,b,move(id),()=>0,100);
  const weak=hit(33),strong=hit(337);
  a.plugins=['강타벨트'];
  expect(hit(33)).toBe(weak);
  expect(hit(337)).toBeGreaterThan(strong);
  a.plugins=[];b.plugins=['수호방패'];
  b.maxHp=100;b.hp=51;
  expect(hit(337)).toBe(strong);
  b.hp=50;
  expect(hit(337)).toBeLessThan(strong);
});
