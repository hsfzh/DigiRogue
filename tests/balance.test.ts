import {expect,it} from 'vitest';
import data from '../data/game.json';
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
