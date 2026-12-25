import {expect,it} from 'vitest';
import data from '../data/game.json';
import origins from '../data/디지로그_종별_기술_습득표.json';
import {move} from '../src/content/catalog';
import {fighter} from '../src/battle/turn';
import {firstAgumon} from '../src/battle/individual';

it('18개 타입별 공격 분류, 위력 구간, 세 가지 종족값 성향을 보장한다',()=>{
  for(const type of Object.keys(data.chart)){
    const attackers=data.moves.filter(m=>m.type===type&&m.category!=='변화');
    for(const category of ['물리','특수']){
      const list=attackers.filter(m=>m.category===category);
      expect(list.length,type+category).toBeGreaterThanOrEqual(Math.max(10,attackers.length/4));
      for(const [min,max] of [[1,60],[61,89],[90,180]] as const){
        expect(list.some(m=>min<=m.power&&m.power<=max),type+category+min).toBe(true);
      }
    }
    const rows=data.species.filter(f=>!f.boss&&f.type===type);
    const styles=new Set(rows.map(f=>Math.sign(f.base.attack-f.base.spAttack)));
    expect(styles,type).toEqual(new Set([-1,0,1]));
  }
});

it('플레이 가능한 모든 종은 주력 자속기를 5레벨에 장착하고 분류별로 4개 이상 습득한다',()=>{
  const used=new Set<number>();
  for(const f of data.species){
    const ids=f.learn.map(t=>t.id);
    for(const id of ids)used.add(id);
    if(f.boss)continue;
    expect(new Set(ids).size,f.name).toBe(ids.length);
    const levels=f.learn.filter(t=>t.level>5).map(t=>t.level);
    expect(new Set(levels).size,f.name).toBe(levels.length);
    const slots=fighter(f.id,5,firstAgumon).slots;
    expect(slots,f.name).toHaveLength(4);
    for(const category of ['물리','특수']){
      if(category==='물리'?f.base.attack<f.base.spAttack:f.base.spAttack<f.base.attack)continue;
      const eligible=ids.map(move).filter(m=>m.type===f.type&&m.category===category&&m.power>0);
      expect(eligible.length,f.name+category).toBeGreaterThanOrEqual(4);
      expect(eligible.some(m=>slots.some(t=>t.id===m.id)),f.name+category).toBe(true);
    }
  }
  expect(used.size).toBe(data.moves.length);
});

it('진화 단계별로 물리·특수 내구형을 모두 제공하고 특화형과 균형형을 유지한다',()=>{
  const rows=data.species;
  for(const stage of [0,1,2,3]){
    const group=rows.filter(f=>f.stage===stage);
    for(const stat of ['defense','spDefense'] as const){
      const count=group.filter(f=>Object.entries(f.base).every(([k,v])=>k===stat||v<f.base[stat])).length;
      expect(count).toBeGreaterThanOrEqual(group.length*.1);
    }
  }
  const spread=rows.map(f=>{
    const values=Object.values(f.base);
    const mean=values.reduce((a,b)=>a+b)/6;
    return Math.sqrt(values.reduce((sum,v)=>sum+(v-mean)**2,0)/6)/mean;
  });
  expect(spread.filter(v=>v>=.3).length).toBeGreaterThan(rows.length*.25);
  expect(spread.filter(v=>v<.15).length).toBeGreaterThan(rows.length*.08);
});

it('각 계열의 방패와 결계, 필살기 성향을 반영한다',()=>{
  for(const name of ['루도몬','티아루도몬','라이지루도몬','브리웨루드라몬','세라피몬','샤크라몬','마린엔젤몬']){
    const base=data.species.find(f=>f.name===name)!.base;
    const stat=['세라피몬','샤크라몬','마린엔젤몬'].includes(name)?base.spDefense:base.defense;
    expect(stat,name).toBe(Math.max(...Object.values(base)));
  }
});

it('원전 필살기 습득과 단일 공격 분류의 종족값 성향을 보존한다',()=>{
  const tables=new Map(origins.map(row=>[row.종ID,row.습득표]));
  for(const f of data.species){
    const signatures=tables.get(f.id)!.filter(t=>t.선정근거==='필살기');
    const categories=new Set(signatures.map(t=>move(t.번호).category));
    for(const entry of signatures)expect(f.learn.some(t=>t.id===entry.번호),f.name).toBe(true);
    categories.delete('변화');
    if(categories.size!==1)continue;
    const diff=f.base.attack-f.base.spAttack;
    expect(categories.has('물리')?diff:-diff,f.name).toBeGreaterThanOrEqual(0);
  }
});

it('궁극체는 18개 부속성에 고르게 분포하고 초궁극체의 복합 조합은 겹치지 않는다',()=>{
  const mega=data.species.filter(f=>f.stage===3);
  for(const type of Object.keys(data.chart)){
    const n=mega.filter(f=>f.type===type).length;
    expect(n,type).toBeGreaterThanOrEqual(5);
    expect(n,type).toBeLessThanOrEqual(16);
  }
  const ultimate=data.species.filter(f=>f.stage===4);
  expect(new Set(ultimate.map(f=>f.type)).size).toBeGreaterThanOrEqual(10);
  expect(new Set(ultimate.map(f=>f.attribute+f.type)).size).toBe(ultimate.length);
});

it('초궁극체 13종의 공격 성향을 구분하고 기존 총합과 내구, 스피드를 유지한다',()=>{
  const rows=data.species.filter(f=>f.stage===4);
  const styles=rows.map(f=>Math.sign(f.base.attack-f.base.spAttack));
  expect([1,-1,0].map(style=>styles.filter(s=>s===style).length)).toEqual([6,5,2]);
  for(const [id,hp,attack,defense,spAttack,spDefense,speed] of [
    ['ragnalordmon',94,140,155,86,89,56],
    ['examon',122,135,104,85,91,83],
    ['omegamon-zwart',89,134,94,98,81,124],
    ['tyrantkabuterimon',105,120,133,76,82,104],
    ['gracenovamon',86,84,87,138,128,97]
  ] as const){
    expect(rows.find(r=>r.id===id)?.base,id).toEqual({hp,attack,defense,spAttack,spDefense,speed});
  }
});
