import { describe, expect, it } from 'vitest';
import { existsSync,readFileSync } from 'node:fs';
import index from '../assets/effects/playback.json';
import table from '../assets/effects/기술별_연결.json';
import { move } from '../src/content/catalog';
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

  it('기본 연습전은 동속이고 동일한 시드의 순서는 재현된다', () => {
    const battle = training();
    expect([battle.player.speed, battle.enemy.speed]).toEqual([11, 11]);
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
