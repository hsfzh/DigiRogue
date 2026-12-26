import {expect,it} from 'vitest';
import {activeMode,addStarter,begin,modeRun,selectMode,type Save} from '../src/battle/tower';

const profile=():Save=>({version:1,unlocked:['agumon'],tickets:20});

it('모드별로 파티와 층수를 유지하고 한쪽에서 새 도전을 시작해도 다른 쪽 기록이 남는다',()=>{
  const save=profile();
  selectMode(save,'classic');
  addStarter(save,'agumon',false,1);
  save.run!.floor=37;
  selectMode(save,'endless');
  expect(save.run).toBeUndefined();
  addStarter(save,'agumon',false,2);
  save.run!.floor=82;
  save.run!.rookie=true;
  save.tickets=19;
  const loaded:Save=JSON.parse(JSON.stringify(save));
  selectMode(loaded,'classic');
  expect(loaded.run?.floor).toBe(37);
  expect(loaded.run?.rookie).toBeFalsy();
  expect(loaded.tickets).toBe(19);
  delete loaded.run;
  selectMode(loaded,'endless');
  expect(loaded.run).toMatchObject({floor:82,rookie:true});
  expect(modeRun(loaded,'classic')).toBeUndefined();
});

it.each([0,4])('기존 저장본에서 반복 횟수 %i에 맞춰 도전을 복원한다',loop=>{
  const save=profile();
  save.run=begin('agumon',save.unlocked,12);
  if(loop)save.run.loop=loop;
  const mode=loop?'endless':'classic';
  const other=loop?'classic':'endless';
  const original=save.run;
  expect(activeMode(save)).toBe(mode);
  selectMode(save,other);
  expect(save.run).toBeUndefined();
  expect(modeRun(save,mode)).toBe(original);
  selectMode(save,mode);
  selectMode(save,mode);
  expect(save.run).toBe(original);
});
