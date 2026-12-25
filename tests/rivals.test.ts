import {expect,it} from 'vitest';
import {drawRival,planRival,rivalFloors,rivalOf,rivalTeam} from '../src/battle/rivals';
import {begin,canEscape,canScan,enter,type Run} from '../src/battle/tower';
import {species} from '../src/content/catalog';

const stories=['adventure','zeroTwo','frontier','tamers','ghost'] as const;
it('도전 시드로 작품을 고르고 기존 저장에도 같은 편성을 사용한다',()=>{
  expect(Array.from({length:5},(_,i)=>drawRival(i))).toEqual(stories);
  const old=begin('agumon',['agumon'],11);
  delete old.rivalPlan;
  const preview=rivalOf(old);
  old.floor=25;old.phase='선택';enter(old);
  expect(old.rivalPlan).toEqual(preview);
  expect(old.rival).toEqual(rivalTeam(25,preview));
});
it.each(stories)('%s 전 층의 예고, 실제 출전, 이어하기와 진화 경로가 일치한다',key=>{
  const run=begin('agumon',['agumon'],stories.indexOf(key)+5);
  expect(run.rivalPlan?.key).toBe(key);
  let previous:string[]=[];
  for(const floor of rivalFloors){
    const r:Run=JSON.parse(JSON.stringify(run));
    r.phase='선택';r.floor=floor;
    const preview=rivalTeam(floor,rivalOf(r));
    enter(r);
    expect([r.battle.enemy,...r.battle.enemyBench].map(f=>f.speciesId)).toEqual(preview);
    expect(new Set(preview).size).toBe(floor===8?2:floor<65?4:6);
    expect(canScan(r)||canEscape(r)).toBe(false);
    for(const id of previous.slice(0,key==='zeroTwo'&&floor>=65?1:2)){
      if(preview.includes(id))continue;
      if(key==='tamers'&&floor===95&&id==='dukemon'){
        expect(preview[0]).toBe('dukemon-crimson-mode');
        continue;
      }
      const joint=previous.some(other=>species(other).links.some(l=>l.partner===id&&preview.includes(l.id)&&!preview.includes(other)));
      expect(joint||species(id).links.some(l=>preview.includes(l.id)&&(!l.partner||
        previous.includes(l.partner)&&!preview.includes(l.partner)))).toBe(true);
    }
    previous=preview;
  }
});
it('조그레스 시점과 대체 진화가 작품별로 다르다',()=>{
  expect(rivalTeam(95,planRival(0))[0]).toBe('omegamon');
  expect([45,65,85,95].map(f=>rivalTeam(f,planRival(1))[0])).toEqual([
    'paildramon','imperialdramon-dragon-mode','imperialdramon-fighter-mode','imperialdramon-fighter-mode']);
  expect(rivalTeam(95,planRival(2))[0]).toBe('susanoomon');
  const tamers=planRival(3);
  const before=rivalTeam(85,tamers);
  expect(before[0]).toBe('dukemon');
  expect(rivalTeam(95,tamers)).toEqual(['dukemon-crimson-mode',...before.slice(1)]);
  tamers.allies[0]=['megalogrowmon','dukemon-crimson-mode'];
  expect(new Set(rivalTeam(95,tamers)).size).toBe(6);
  const ghost=planRival(4);
  ghost.allies[0]=['regulusmon','arcturusmon'];
  expect(rivalTeam(95,ghost).slice(0,2)).toEqual(['proximamon','amphimon']);
  expect(rivalTeam(95,ghost)).not.toContain('arcturusmon');
});

it('같은 작품이라도 동료는 무작위이며 중복과 보스 없이 같은 계열로 성장한다',()=>{
  const sets=new Set<string>();
  for(let seed=0;seed<500;seed++){
    const plan=planRival(seed);
    if(plan.key==='adventure')sets.add(JSON.stringify(plan.allies));
    for(const [id,final] of plan.allies){
      expect(species(id).links.some(l=>!l.partner&&l.id===final)).toBe(true);
    }
    for(const [i,id] of plan.early.entries()){
      expect(species(id).stage).toBe(1);
      expect(species(id).links.some(l=>!l.partner&&l.id===plan.allies[i]![0])).toBe(true);
    }
    for(const floor of [25,45,65,85,95]){
      const ids=rivalTeam(floor,plan);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.some(id=>species(id).boss)).toBe(false);
    }
  }
  expect(sets.size).toBeGreaterThan(90);
});

it('테이머즈는 임프몬 계열로 성장하고 기존 저장의 주력 중복을 해소한다',()=>{
  const plan=planRival(3);
  expect(rivalFloors.map(f=>rivalTeam(f,plan).length)).toEqual([2,4,4,6,6,6]);
  expect(rivalFloors.map(f=>rivalTeam(f,plan)[1])).toEqual(['impmon','wizarmon','baalmon','baalmon','beelzebumon','beelzebumon']);
  const old={key:plan.key,allies:plan.allies};
  old.allies[0]=['baalmon','beelzebumon'];
  old.allies[1]=['paildramon','magnamon'];
  const restored=rivalOf({rivalPlan:old});
  expect(restored.key).toBe('tamers');
  expect(restored.allies.slice(2)).toEqual(old.allies.slice(2));
  for(const floor of rivalFloors){
    const ids=rivalTeam(floor,restored);
    expect(new Set(ids).size).toBe(ids.length);
  }
});
