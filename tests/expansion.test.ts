import {expect,it} from 'vitest';
import {begin,advance,enter,takeTurn,addStarter,type Save} from '../src/battle/tower';
import {regions,regionOptions,wild} from '../src/battle/encounters';
import {resolveTurn,training} from '../src/battle/turn';
import {rebuild} from '../src/battle/loot';
import {synergy} from '../src/battle/traits';
import {move,species} from '../src/content/catalog';

it('지역 후보는 재접속해도 같고 선택하면 해당 구역에 맞는 종이 나온다',()=>{
  const r=begin('agumon',['agumon'],21);
  r.floor=10;r.phase='정비';
  const choices=regionOptions(r.battle.seed);
  expect(new Set(choices).size).toBe(2);
  expect(regionOptions(structuredClone(r).battle.seed)).toEqual(choices);
  expect(()=>advance(r,99)).toThrow();
  advance(r,choices[0]);
  expect(r.battle.region).toBe(choices[0]);
  expect(r.floor).toBe(11);
  for(const [id,region] of regions.entries()){
    for(const floor of [11,31,61,91]){
      const draws=[.99,.1,.6,.2,.5];
      const row=species(wild(floor,()=>draws.shift()!,false,id).at(-1)!);
      expect(region.types,region.name).toContain(row.type);
      expect(row.stage).toBe([11,31,61,91].indexOf(floor));
    }
  }
});

it('희귀 스캔 기록과 클리어 특전을 새 도전에 반영한다',()=>{
  const r=begin('agumon',['agumon'],79);
  const save:Save={run:r,unlocked:['agumon'],version:1};
  r.floor=11;r.phase='선택';r.guaranteedRare=true;
  enter(r);
  const f=r.battle.enemy;
  expect(f.rare&&f.latent).toBe(true);
  expect(Object.values(f.iv).filter(n=>n===31).length).toBeGreaterThanOrEqual(2);
  expect(r.guaranteedRare).toBeUndefined();
  r.battle.seed=1;f.hp=1;
  takeTurn(save,'scan');
  expect(save.rareScans).toContain(f.speciesId);
  expect(rebuild(r.battle.playerBench[0]!).rare).toBe(true);
  save.badges=[f.speciesId];delete save.run;
  addStarter(save,f.speciesId,true);
  expect((save as Save).run!.battle.player).toMatchObject({rare:true,latent:true,plugins:['회복열매']});
});

it('조합은 같은 개체가 두 장비를 장착했을 때만 발동한다',()=>{
  const {player:a,enemy:b}=training();
  a.plugins=['연쇄 회로'];b.plugins=['연격밴드'];
  const single=synergy(a,b,move(24),1,false);
  a.plugins.push('연격밴드');
  expect(synergy(a,b,move(24),1,false)).toBeCloseTo(single*1.15);
});

it.each([[24,2],[818,3],[860,10]])('%i 연타의 체력과 피해가 타격별로 일치한다',(id,count)=>{
  const b=training();
  b.player.slots=[{id,pp:5}];b.player.speed=100;b.player.effects.lock=1;
  b.enemy.slots=[{id:150,pp:5}];b.enemy.hp=b.enemy.maxHp=5000;b.enemy.type='노말';
  const action=resolveTurn(b,id,150).actions.find(a=>a.side==='player')!;
  expect(action.strikes).toHaveLength(count);
  let hp=b.enemy.hp;
  for(const hit of action.strikes!){hp-=hit.damage;expect(hit.hp).toBe(hp);}
  expect(action.enemy.hp).toBe(hp);
  b.enemy.hp=1;
  expect(resolveTurn(b,id,150).actions.find(a=>a.side==='player')!.strikes).toHaveLength(1);
});
