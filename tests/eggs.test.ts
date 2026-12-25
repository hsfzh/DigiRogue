import {rarity} from '../src/content/rarity';
import {initialProfile} from '../src/ui/runStore';
import {describe,it,expect} from 'vitest';
import data from '../data/game.json';
import {drawBatch,drawEgg,eggTier,incubate,exchange,points,researchable} from '../src/battle/eggs';
import {begin,type Save} from '../src/battle/tower';
import {traitFor,enterTrait,endTrait,guardFactor} from '../src/battle/traits';
import {preview} from '../src/battle/evolution';
import {effectivePower} from '../src/battle/rules';
import {training,resolveTurn} from '../src/battle/turn';
import {move,species} from '../src/content/catalog';
import {badge} from '../src/ui/icons';

function profile():Save{return {version:1,unlocked:['agumon'],tickets:10};}

describe('디지타마',()=>{
  it('10연은 단일 추첨 10회와 같고 잔액이 부족하면 차감하지 않는다',()=>{
    const batch=profile(),single=profile();
    const results=drawBatch(batch,10,()=>0);
    for(let i=0;i<10;i++)drawEgg(single,undefined,()=>0);
    expect(results).toEqual(Array(10).fill(0));
    expect(batch).toEqual(single);
    expect(batch.tickets).toBe(0);
    expect(batch.eggs).toHaveLength(10);
    const short={...batch,tickets:9};
    expect(()=>drawBatch(short,10)).toThrow();
    expect(short).toEqual({...single,tickets:9});
  });
  it('시작 뽑기권 20장은 프로필마다 한 번만 지급한다',()=>{
    const fresh=initialProfile();
    expect(fresh.tickets).toBe(20);
    drawEgg(fresh,'agumon');
    expect(initialProfile(structuredClone(fresh)).tickets).toBe(19);
    const old=initialProfile(profile());
    expect(old.tickets).toBe(30);
    expect(initialProfile({...old,tickets:0}).tickets).toBe(0);
  });
  it('1000구간의 등급 분포와 전용 종 제외',()=>{
    const count=[0,0,0,0];
    for(let n=0;n<1000;n++){
      const i=eggTier(n/1000);
      count[i]=count[i]!+1;
      const s=profile();
      drawEgg(s,undefined,()=>n/1000);
      expect(rarity(species(s.eggs![0]!.id))).toBe(i);
    }
    expect(count).toEqual([600,300,85,15]);
    expect([...researchable].filter(id=>species(id).stage===0)).toHaveLength(71);
    for(const row of data.species){
      if(row.boss||row.stage>3||row.id.startsWith('imperialdramon-'))expect(researchable.has(row.id)).toBe(false);
      for(const l of row.links)if(l.partner)expect(researchable.has(l.id)).toBe(false);
    }
  });
  it('대기 중인 종과 등급별 연속 중복을 구분하며 지정 연구는 보정을 유지한다',()=>{
    const s=profile();
    for(let i=0;i<4;i++)drawEgg(s,undefined,()=>0);
    expect(s.duplicates?.[0]).toBe(3);
    drawEgg(s,'agumon');
    drawEgg(s,undefined,()=>.9);
    expect(s.duplicates?.[0]).toBe(3);
    drawEgg(s,undefined,()=>0);
    expect(s.eggs!.at(-1)!.id).not.toBe(s.eggs![0]!.id);
    expect(s.duplicates?.[0]).toBe(0);
    expect(s.tickets).toBe(3);
  });
  it('저장 복원, 기존 알, 연구 해금, 초과 조각, 지정 제한',()=>{
    let s=profile();
    s.eggs=[{id:'greymon',wins:4}];
    for(let n=0;n<9;n++)drawEgg(s,'agumon');
    for(let i=0;i<4;i++)incubate(s,[]);
    expect(s.unlocked).toContain('greymon');
    expect(points(s,'agumon')).toBe(0);
    s=structuredClone(s);
    incubate(s,[]);incubate(s,[]);
    expect(s.eggs).toHaveLength(0);
    expect(points(s,'agumon')).toBe(6);
    expect(s.fragments).toBe(3);
    exchange(s,'greymon');
    expect(points(s,'greymon')).toBe(1);
    expect(s.fragments).toBe(0);
    for(const id of ['agumon','omegamon','patamon'])expect(()=>drawEgg(s,id)).toThrow();
    expect(s.tickets).toBe(1);
  });
});

describe('특성 및 문양',()=>{
  it('전종의 두 자리와 배포 화면의 타입·속성 아이콘을 확인한다',()=>{
    for(const row of data.species){
      expect(traitFor(row.id)).toBeTruthy();
      expect(traitFor(row.id,true)).toBeTruthy();
      expect(traitFor(row.id)).not.toBe(traitFor(row.id,true));
      expect(badge(row.attribute)).toContain('badge attribute');
      expect(badge(row.type)).not.toContain('#8c8d9f');
    }
  });
  it('위력과 진화 시 잠재 자리를 유지한다',()=>{
    const f=begin('agumon',['agumon'],1).battle.player;
    const fire={...move(52),power:40};
    expect(effectivePower(f,fire)).toBe(40);
    f.hp=1;
    expect(effectivePower(f,fire)).toBe(48);
    const other=begin('agumon',['agumon'],1,true).battle.player;
    expect(other.trait).toBe('돌격 준비');
    expect(preview(other,'greymon').trait).toBe('강철 비늘');
  });
  it('등장, 피격과 턴 종료 제한을 검사한다',()=>{
    const b=training(),f=b.player;
    f.trait='순풍';
    enterTrait(f,b.enemy);enterTrait(f,b.enemy);
    expect(f.speedStage).toBe(1);
    b.enemy.trait='광합성';b.enemy.hp=1;
    for(let i=0;i<4;i++)endTrait(b.enemy);
    expect(b.enemy.traitUses).toBe(2);
    b.enemy.hp=b.enemy.maxHp;
    b.enemy.trait='강철 비늘';b.enemy.traitUses=0;
    expect(guardFactor(b.enemy)).toBe(.75);
    f.slots=[{id:129,pp:1}];b.enemy.slots=[{id:150,pp:1}];
    const {next}=resolveTurn(b,129,150);
    expect(guardFactor(next.enemy)).toBe(1);
  });
});
