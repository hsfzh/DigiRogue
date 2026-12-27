import { describe, expect, it } from 'vitest';
import { existsSync,readFileSync } from 'node:fs';
import index from '../assets/effects/playback.json';
import table from '../assets/effects/기술별_연결.json';
import { move } from '../src/content/catalog';
import { hiddenDuringCharge, placeSelfEffect } from '../src/scenes/effectPlacement';
import { resolveTurn, training } from '../src/battle/turn';

describe('기술별 연출과 우선도', () => {
  it('824개 기술의 기본·추가 연출과 우선도가 원본 연결표와 일치한다', () => {
    const keys: Record<number, string[]> = index.moves;
    expect(Object.keys(keys)).toHaveLength(824);
    for (const row of table) {
      expect(keys[row.번호]).toEqual([row.기본연출, ...row.추가연출]);
      expect(move(row.번호).priority).toBe(row.우선도);
    }
    for (const key of new Set(Object.values(keys).flat())) {
      expect(existsSync('assets/effects/battle-anims/' + key + '.json'), key).toBe(true);
    }
    for (const path of Object.values(index.paths)) expect(existsSync('.' + path), path).toBe(true);
  });

  it('연출별 시트, 배경, 음원에 보완 경로까지 적용해 검사한다',()=>{
    const paths:Record<string,string>=index.paths;
    const files=new Set<string>();
    for(const key of new Set(Object.values(index.moves).flat())){
      const raw=JSON.parse(readFileSync('assets/effects/battle-anims/'+key+'.json','utf8'));
      for(const clip of [raw].flat()){
        if(clip.graphic)files.add('images/battle_anims/'+clip.graphic+'.png');
        for(const event of Object.values<{resourceName:string;eventType:string}[]>(clip.frameTimedEvents).flat()){
          if(!event.resourceName)continue;
          if(event.eventType==='AnimTimedSoundEvent')files.add('audio/battle_anims/'+event.resourceName);
          if(event.eventType==='AnimTimedAddBgEvent')files.add('images/battle_anims/'+event.resourceName+'.png');
        }
      }
    }
    for(const file of files){
      const source=paths[file]?.slice(1)??'assets/effects/'+file;
      expect(existsSync(source),source).toBe(true);
    }
  });

  it('동속인 연습전에서 동일한 시드의 순서는 재현된다', () => {
    const battle = training();
    battle.player.speed = battle.enemy.speed;
    const first = () => resolveTurn(battle, 52, 129).actions[0]!.side;
    expect(first()).toBe(first());
    const initial = first();
    // 두 번째 난수 구간으로 들어가는 고정 시드
    battle.seed = 10000;
    expect(first()).not.toBe(initial);
  });

  it('느린 쪽도 선공기를 쓰면 먼저 공격한다', () => {
    const battle = training();
    battle.player.speed = 25;
    expect(resolveTurn(battle, 52, 129).actions[0]!.side).toBe('player');
    expect(resolveTurn(battle, 52, 98).actions[0]!.side).toBe('enemy');
    battle.player.status = '마비';
    battle.player.speed = 20;
    expect(resolveTurn(battle, 52, 129).actions[0]!.side).toBe('enemy');
  });
});


describe('기술 사용자의 도트', () => {
  it.each([349, 483, 97, 14] as const)('%i의 동작과 입자를 사용자 위치에 맞춘다', id => {
    const key = index.moves[id][0];
    const clip = JSON.parse(readFileSync('assets/effects/battle-anims/' + key + '.json','utf8'));
    const cells = placeSelfEffect(id, clip.frames, 0).flat();
    expect(cells.some(cell => cell.target === 1)).toBe(false);
    if (id !== 14) expect(cells.some(cell => cell.target === 0 && (cell.x || cell.y))).toBe(true);
    const particles = cells.filter(cell => cell.target === 2);
    if (id !== 97) expect(Math.abs(particles.reduce((n,c) => n+c.x,0)/particles.length)).toBeLessThan(10);
  });

  it.each([91,340,19,291,467,566,76])('%i의 준비 상태에서만 은신 여부를 반영한다', id => {
    const battle = training();
    battle.player.slots = [{id,pp:5}];
    battle.enemy.slots = [{id:150,pp:5}];
    battle.player.speed = 999;
    const first = resolveTurn(battle,id,150);
    expect(first.actions[0]?.charging).toBe(true);
    expect(hiddenDuringCharge(first.actions[1]!.player.charge)).toBe(id !== 76);
    expect(hiddenDuringCharge(first.next.player.charge)).toBe(id !== 76);
    const second = resolveTurn(first.next,id,150);
    expect(hiddenDuringCharge(second.actions[0]!.player.charge)).toBe(false);
  });
});
