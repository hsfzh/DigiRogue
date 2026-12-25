import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {version} from '../package.json';

it('게임 버전과 최신 패치 노트, 설치 정보가 일치한다',()=>{
  const notes=readFileSync('패치노트.txt','utf8');
  const lock=JSON.parse(readFileSync('package-lock.json','utf8'));
  expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(notes.match(/^\[([^\]]+)\]/m)?.[1]).toBe(version);
  expect(lock.version).toBe(version);
  expect(lock.packages[''].version).toBe(version);
});
