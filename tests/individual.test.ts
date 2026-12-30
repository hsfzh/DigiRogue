import {describe,expect,it} from 'vitest';
import {begin,enter,recruit,takeTurn,type Save} from '../src/battle/tower';
import {initialProfile} from '../src/ui/runStore';
import {fighter,training} from '../src/battle/turn';
import {axes,firstAgumon,recordScan} from '../src/battle/individual';
import {incubate} from '../src/battle/eggs';
import {preview} from '../src/battle/evolution';
import {statsAt,species} from '../src/content/catalog';
import {baseChart,ivChart} from '../src/ui/ivChart';

describe('파트너 개체값',()=>{
  it('종족값은 개체값과 분리해 6개 축에 원본 값으로 표시한다',()=>{
    const stats=species('agumon').base;
    const chart=baseChart(stats);
    expect(chart).toContain('종족값 HP 57, 공격 46, 방어 43, 스피드 50, 특수방어 37, 특수공격 77');
    expect(baseChart({...stats,hp:180})).toContain('cx="165" cy="49"');
    expect(ivChart(firstAgumon)).toContain('개체값 HP 20');
  });
  it('아구몬은 전 항목 20에서 시작하며 더 높은 수치만 갱신한다',()=>{
    const s=initialProfile();
    expect(Object.values(s.starterIV!.agumon!)).toEqual([20,20,20,20,20,20]);
    recordScan(s,'agumon',{...firstAgumon,hp:1,speed:31});
    const iv=s.starterIV!.agumon!;
    const f=begin('agumon',s.unlocked,3,false,iv).battle.player;
    expect(f.iv).toEqual({...firstAgumon,speed:31});
    expect(f.speed).toBe(statsAt(species('agumon').base,iv,5).speed);
    expect(preview(f,'greymon').iv).toEqual(iv);
    expect(ivChart(iv)).toContain('스피드 31');
    expect(initialProfile().starterIV!.agumon!.speed).toBe(20);
  });
  it('스캔 개체와 스타팅 최고값을 구분하고 영입 포기 후에도 보존한다',()=>{
    let s=initialProfile();
    const first={hp:0,attack:31,defense:6,spAttack:7,spDefense:8,speed:12};
    const second={hp:10,attack:9,defense:8,spAttack:7,spDefense:1,speed:0};
    for(const [i,iv] of [first,second].entries()){
      const r=s.run=begin('agumon',s.unlocked,41);
      enter(r);
      if(i)r.battle.playerBench=Array.from({length:5},()=>training().enemy);
      r.battle.enemy=fighter('patamon',5,iv);
      r.battle.seed=1;
      takeTurn(s,'scan');
      expect(r.scanned).toBe(true);
      expect(r.battle.enemy.iv).toEqual(iv);
      if(!i){
        expect(s.starterIV!.patamon).toEqual(first);
        expect(r.battle.playerBench[0]!.iv).toEqual(first);
      }else{
        expect(r.candidate?.iv).toEqual(second);
        expect(r.scanReport?.before).toEqual(first);
        recruit(r,null);
      }
      s=initialProfile(JSON.parse(JSON.stringify(s)));
    }
    expect(s.starterIV!.patamon).toEqual({...first,hp:10,defense:8});
  });
  it('중복 부화 시 연구와 함께 기존 최고 개체값을 항목별로 갱신한다',()=>{
    const s=initialProfile();
    s.eggs=[{id:'agumon',wins:4}];
    const rolls=[31,1,20,28,0,25];
    const report:string[]=[];
    incubate(s,report,()=>rolls.shift()!/32);
    const best={...firstAgumon,hp:31,spAttack:28,speed:25};
    expect(s.starterIV!.agumon).toEqual(best);
    expect(s.research?.agumon).toBe(1);
    expect(s.hatched?.agumon).toBe(1);
    expect(s.scannedCount?.agumon).toBeUndefined();
    expect(report[0]).toContain('HP 20→31, 스피드 20→25, 특수공격 20→28');
    expect(s.hatches?.[0]).toBe(report[0]);
    expect(initialProfile(JSON.parse(JSON.stringify(s))).starterIV!.agumon).toEqual(best);
  });
  it('같은 종이 연속 부화하면 연구 상한에서도 개체값을 누적하고 지정 연구는 제외한다',()=>{
    const s=initialProfile();
    s.research={agumon:6};
    s.eggs=[{id:'agumon',wins:4},{id:'agumon',wins:4}];
    const rolls=[30,0,0,0,0,0,0,31,0,0,0,0];
    incubate(s,[],()=>rolls.shift()!/32);
    expect(s.starterIV!.agumon).toEqual({...firstAgumon,hp:30,attack:31});
    expect(s.fragments).toBe(2);
    s.eggs=[{id:'agumon',wins:4,study:true}];
    incubate(s,[],()=>.999);
    expect(s.starterIV!.agumon).toEqual({...firstAgumon,hp:30,attack:31});
    expect(s.hatched?.agumon).toBe(2);
  });
  it('부화와 구버전 해금 기록의 값은 재접속 시 유지된다',()=>{
    const s:Save=initialProfile({version:1,unlocked:['agumon','tentomon'],eggs:[{id:'patamon',wins:4}]});
    incubate(s,[]);
    for(const id of s.unlocked){
      const values=s.starterIV![id]!;
      for(const k of axes)expect(values[k]).toBeGreaterThanOrEqual(0);
      for(const k of axes)expect(values[k]).toBeLessThanOrEqual(31);
    }
    expect(initialProfile(structuredClone(s)).starterIV).toEqual(s.starterIV);
  });
});

it.each(['dukemon','sakuyamon'])('기존 %s X형의 해금과 진행 중인 파티를 보존한다',id=>{
  const form=id+'-x';
  const run=begin('agumon',['agumon'],7);
  run.battle.player=fighter(form,66,firstAgumon);
  const old:Save={version:1,unlocked:[form],run,starterIV:{[form]:firstAgumon},
    eggs:[{id:form,wins:2}],research:{[form]:4},rareScans:[form]};
  const save=initialProfile(old);
  expect(save.unlocked).toEqual([form,id]);
  expect(save.eggs).toEqual([{id,wins:2}]);
  expect(save.starterIV?.[id]).toEqual(firstAgumon);
  expect(save.research?.[id]).toBe(4);
  expect(save.rareScans).toContain(id);
  expect(save.run?.battle.player.speciesId).toBe(form);
  expect(initialProfile(structuredClone(save))).toEqual(save);
});
