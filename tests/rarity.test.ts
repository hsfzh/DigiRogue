import {it,expect} from 'vitest';
import data from '../data/game.json';
import {species} from '../src/content/catalog';
import {rarity,factionOf} from '../src/content/rarity';
import {regionLegends,regions,wild} from '../src/battle/encounters';
import {addStarter,prepare,type Save} from '../src/battle/tower';
import {evolve,options} from '../src/battle/evolution';
import {rebuild} from '../src/battle/loot';

it('607종의 단계별 종족값과 전투 성향, 세력 분류를 검증한다',()=>{
  const counts=[0,0,0,0,0];
  for(const raw of data.species){
    const row=species(raw.id),rank=rarity(row);
    counts[rank]!++;
    const total=Object.values(row.base).reduce((a,b)=>a+b);
    expect(total,row.name).toBe(row.boss?900:[310,430,530,620,700][row.stage]!+12*rank);
    expect(Math.sign(row.base.attack-row.base.spAttack),row.name).toBe(Math.sign(raw.base.attack-raw.base.spAttack));
    expect(Object.values(row.base).every(n=>Number.isInteger(n)&&n>0)).toBe(true);
  }
  expect(counts).toEqual([311,210,34,41,11]);
  for(const name of factionOf.keys())expect(data.species.find(row=>row.name===name)).toBeDefined();
});

it('지역별 전설 예고는 야생 후보와 일치하며 신화는 야생에서 제외된다',()=>{
  const found=new Set<string>();
  for(const region of regions.keys()){
    expect(regionLegends(region,31)).toEqual([]);
    for(const [level,stageRoll] of [[51,.8],[91,.95]] as const){
      const ids=regionLegends(region,level).filter(id=>species(id).stage===(level===51?2:3));
      for(const [i,id] of ids.entries()){
        const rolls=[stageRoll,.9,.999,(i+.5)/ids.length,.2];
        expect(wild(level,()=>rolls.shift()!,false,region).at(-1)).toBe(id);
        found.add(id);
      }
    }
  }
  expect(found).toEqual(new Set(data.species.filter(f=>rarity(f)===3&&f.stage<4).map(f=>f.id)));
  for(const elite of [false,true]){
    const counts=[0,0,0,0];
    for(let i=0;i<100;i++){
      const rolls=[...elite?[]:[.99],.95,(i+.5)/100,.5,.5];
      const id=wild(91,()=>rolls.shift()!,elite,2).at(-1)!;
      counts[rarity(species(id))]!++;
    }
    expect(counts).toEqual(elite?[30,45,20,5]:[65,27,7,1]);
  }
});

it('전설 진화는 기록이 없는 경로에서만 코어를 하나 소모한다',()=>{
  const from=data.species.find(f=>f.name==='그레이드몬')!.id;
  const save:Save={version:1,unlocked:[from]};
  function start(){
    delete save.run;
    addStarter(save,from);
    const r=save.run!;
    r.phase='정비';
    r.battle.player=rebuild(r.battle.player,80);
    prepare(r);
    return r;
  }
  const r=start();
  expect(options(r,r.battle.player).find(o=>o.id==='alphamon')?.reason).toBe('전설 코어 부족');
  expect(()=>evolve(save,0,'alphamon')).toThrow();
  r.legendaryCores=1;
  evolve(save,0,'alphamon');
  expect(r.legendaryCores).toBe(0);
  const next=start();
  evolve(save,0,'alphamon');
  expect(next.battle.player.speciesId).toBe('alphamon');
});
