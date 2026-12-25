import {rivalFloors,rivalOf,rivalTeam} from '../src/battle/rivals';
import {describe,it,expect} from 'vitest';
import data from '../data/game.json';
import {species} from '../src/content/catalog';
import {addStarter,begin,canEscape,canScan,cost,endless,enter,members,prepare,starterDraft,startingCost,takeTurn,type Save} from '../src/battle/tower';
import {descriptions,synergy,traitFor} from '../src/battle/traits';
import {resolveTurn} from '../src/battle/turn';
import {callPartner,evolve,options,partners,setMove} from '../src/battle/evolution';
import {chooseEvent,events} from '../src/battle/rooms';
import {learnedMoves,rebuild} from '../src/battle/loot';

const start=()=>begin('agumon',['agumon'],123);
describe('도전과 수집',()=>{
  it('파트너 선택은 확정 전까지 저장에 영향을 주지 않고 해제하면 코스트를 돌려준다',()=>{
    const unlocked=['agumon','gaomon','gazimon','gammamon','gumdramon','gizamon'];
    const s:Save={version:1,unlocked};
    const draft=new Map(unlocked.slice(0,5).map(id=>[id,false]));
    const full=starterDraft(s,draft);
    expect(full.used).toBe(10);
    expect(full.remaining).toBe(0);
    expect(full.blocked('gizamon')).toBe('코스트 부족');
    expect(full.blocked('agumon')).toBe('');
    expect(s.run).toBeUndefined();
    draft.delete('agumon');
    expect(starterDraft(s,draft).blocked('gizamon')).toBe('');
    for(const [id,latent] of draft)addStarter(s,id,latent);
    const more=starterDraft(s,new Map());
    expect(more.remaining).toBe(2);
    expect(more.blocked('gaomon')).toBe('편성 중');
    expect(more.blocked('palmon')).toBe('잠김');
  });
  it('6인 편성은 서로 다른 개체와 비용을 유지한다',()=>{
    const unlocked=['agumon','gabumon','guilmon','renamon','tentomon','patamon','palmon'];
    const s:Save={version:1,unlocked,research:Object.fromEntries(unlocked.map(id=>[id,6]))};
    addStarter(s,'agumon',true);
    expect(()=>addStarter(s,'agumon')).toThrow();
    for(const id of unlocked.slice(1,6))addStarter(s,id);
    expect(startingCost(s)).toBe(6);
    expect(starterDraft(s,new Map()).blocked('palmon')).toBe('인원 초과');
    const party=members(s.run!.battle);
    expect(new Set(party.map(f=>f.instance)).size).toBe(6);
    expect(party.every(f=>f.level===5)).toBe(true);
    expect(()=>addStarter(s,'palmon')).toThrow();
    const f=party[0]!;
    const t=learnedMoves(f).find(t=>!f.slots.some(x=>x.id===t.id))!;
    setMove(s.run!,0,0,t.id);expect(f.slots[0]!.id).toBe(t.id);
    enter(s.run!);expect(()=>addStarter(s,'gabumon')).toThrow();
  });
  it('잠금과 비용, 성장기 제한을 검사한다',()=>{
    const s:Save={version:1,unlocked:['agumon','wargreymon','metalgarurumon']};
    expect(()=>addStarter(s,'gabumon')).toThrow();
    expect(()=>addStarter(s,'agumon',true)).toThrow();
    expect(cost(s,'wargreymon')).toBeGreaterThanOrEqual(8);
    addStarter(s,'wargreymon');
    expect(()=>addStarter(s,'metalgarurumon')).toThrow();
    s.run=start();s.run.rookie=true;
    expect(()=>addStarter(s,'wargreymon')).toThrow();
    expect(options(s.run,s.run.battle.player).every(l=>l.reason)).toBe(true);
  });
  it('모든 특성에 설명이 있고 60종 이상 배정된다',()=>{
    const used=new Set(data.species.flatMap(x=>[traitFor(x.id),traitFor(x.id,true)]));
    expect(used.size).toBeGreaterThanOrEqual(60);
    for(const key of used)expect(descriptions[key]).toBeTruthy();
    const {player:a,enemy:b}=start().battle;
    a.trait='연격';a.plugins=['연쇄 회로'];b.trait='불꽃 내성';
    expect(synergy(a,b,{type:'불꽃',category:'특수',power:40},1,false)).toBeCloseTo(1.3*1.4*.7);
  });
  it('긴급 전송은 최초 교체에만 적용한다',()=>{
    const s:Save={version:1,unlocked:['agumon','gabumon']};
    addStarter(s,'agumon');addStarter(s,'gabumon');enter(s.run!);
    const b=s.run!.battle;b.player.plugins=['긴급 전송'];
    b.enemy.slots=[{id:150,pp:5}];
    const first=resolveTurn(b,{switchTo:0},150);
    expect(first.actions).toHaveLength(0);
    const second=resolveTurn(first.next,{switchTo:0},150);
    expect(second.actions).toHaveLength(1);
    expect(resolveTurn(second.next,{switchTo:0},150).actions).toHaveLength(1);
  });
  it('라이벌 인원, 경로 및 스캔·도망 차단',()=>{
    for(const floor of rivalFloors){
      const r=start();r.phase='선택';r.floor=floor;enter(r);
      const list=rivalTeam(floor,rivalOf(r));
      expect(list.length).toBe(floor<45?2:floor<65?3:floor<85?4:6);
      expect([r.battle.enemy,...r.battle.enemyBench].map(f=>f.speciesId)).toEqual(list);
      expect(canScan(r)||canEscape(r)).toBe(false);
    }
  });
  it('최종전 두 경계에서 과잉 피해를 제한하고 무한 도전으로 연결한다',()=>{
    const r=start();r.phase='선택';r.floor=100;enter(r);
    const s:Save={version:1,unlocked:['agumon'],run:r};
    const b=r.battle;b.player=rebuild(b.player,100);b.player.slots=[{id:129,pp:10}];
    b.player.spAttack=99999;b.enemy.type='노말';b.enemy.slots=[{id:150,pp:5}];
    for(const ratio of [.66,.33]){
      takeTurn(s,129);expect(r.battle.enemy.hp).toBe(Math.ceil(b.enemy.maxHp*ratio));expect(r.phase).toBe('전투');
    }
    takeTurn(s,129);expect(r.phase).toBe('클리어');expect(s.badges).toEqual(['agumon']);
    endless(r);expect(r.loop).toBe(1);expect(r.floor).toBe(91);expect(r.phase).toBe('전투');
  });
  it('연구 2단계는 레벨 충족 시 후보 전체를 열고 퇴화는 허용하지 않는다',()=>{
    const r=start();r.phase='정비';r.research={agumon:2};
    const f=r.battle.player=rebuild(r.battle.player,15);
    prepare(r);
    expect(options(r,f).every(o=>!o.reason)).toBe(true);
    const s:Save={version:1,unlocked:['agumon'],run:r};
    evolve(s,0,'greymon');expect(s.routes).toContain('agumon>greymon');
    const skills=learnedMoves(f).map(t=>t.id);
    expect(()=>evolve(s,0,'agumon')).toThrow();
    expect(learnedMoves(f).map(t=>t.id)).toEqual(expect.arrayContaining(skills));
    expect(f.speciesId).toBe('greymon');
  });
  it('거점 호출로 조그레스 조건을 만족한다',()=>{
    const r=begin('tailmon',['tailmon'],42);r.phase='거점';r.room='안전 거점';r.bits=600;r.chips=1;
    expect(partners(r)).toContain('aquilamon');
    callPartner(r,'aquilamon',1);expect(r.bits).toBe(300);
    expect(options(r,r.battle.player).find(l=>l.partner==='aquilamon')?.reason).toBe('');
    expect(()=>callPartner(r,'aquilamon',2)).toThrow();
  });
  it('조그레스 파트너를 마지막 대기 자리에 호출하고 교체한 동료의 장비를 돌려준다',()=>{
    const r=begin('tailmon',['tailmon'],42);
    r.phase='거점';r.room='안전 거점';r.bits=300;
    r.battle.playerBench=Array.from({length:5},(_,i)=>({...start().battle.player,instance:i+1}));
    r.battle.playerBench[4]!.plugins=['파워'];
    expect(()=>callPartner(r,'aquilamon',6)).toThrow();
    callPartner(r,'aquilamon',5);
    expect(members(r.battle)).toHaveLength(6);
    expect(r.battle.playerBench[4]!.speciesId).toBe('aquilamon');
    expect(r.inventory?.['파워']).toBe(1);
  });
  it('모든 사건에서 선택과 포기 후 진행된다',()=>{
    expect(events).toHaveLength(36);
    for(const [n] of events.entries())for(const i of [0,1,2]){
      const r=start();r.phase='선택';r.floor=3;r.room='사건';r.event=n;r.bits=300;
      chooseEvent(r,i);expect(r.floor).toBe(4);expect(r.phase).toBe('전투');
      expect(species(r.battle.enemy.speciesId).stage).toBe(0);
    }
  });
});
