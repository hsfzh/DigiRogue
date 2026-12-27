import { describe, expect, it } from 'vitest';
import { finalBoss, move, species, statsAt } from '../src/content/catalog';
import { damage, effectivePower, firstSide, hits, multiplier } from '../src/battle/rules';
import { automaticAttack, choices, chooseEnemy, resolveTurn, training } from '../src/battle/turn';

describe('기획서 3장과 종별 데이터', () => {
  it('최종 보스와 진화 후보를 ID로 연결한다', () => {
    expect(finalBoss.id).toBe('armagemon');
    expect(species('plotmon').links.map(link => link.id).sort()).toEqual(['nefertimon', 'tailmon']);
    expect(species('agumon').links).toHaveLength(7);
    expect(species('wargreymon').links.find(link => link.id === 'omegamon')?.partner).toBeTruthy();
  });

  it('개체치 20인 아구몬의 두 레벨을 검산한다', () => {
    const { player } = training();
    expect(player).toMatchObject({ hp: 21, attack: 10, spAttack: 13 });
    expect(player.slots.map(s => s.id)).toEqual([52, 10, 43, 172]);
    const iv = { hp: 20, attack: 20, defense: 20, spAttack: 20, spDefense: 20, speed: 20 };
    expect(statsAt(species('agumon').base, iv, 50)).toMatchObject({ hp: 127, attack: 61, spAttack: 92 });
  });
});

describe('기획서 4.2절 피해 검산표', () => {
  it.each([
    ['불꽃', '불꽃', '바이러스', '얼음', 142],
    ['불꽃', '불꽃', '바이러스', '물', 35],
    ['불꽃', '전기', '바이러스', '물', 95],
    ['불꽃', '전기', '바이러스', '땅', 0],
    ['전기', '전기', '바이러스', '땅', 0],
    ['불꽃', '물', '데이터', '풀', 15],
  ] as const)('%s의 %s → %s %s = %i', (type, attack, attribute, defense, expected) => {
    const { player, enemy } = training();
    const a = { ...player, type, level: 40, attack: 100 };
    const b = { ...enemy, type: defense, attribute, defense: 100 };
    expect(damage(a, b, { ...move(33), type: attack, power: 100 }, 100)).toBe(expected);
  });
});

it('레벨과 능력 단계, 난수, 자속, 반감, 화상과 장막을 순서대로 정수화한다',()=>{
  const {player:a,enemy:b}=training();
  Object.assign(a,{level:37,attack:101,attackStage:1,type:'불꽃'});
  Object.assign(b,{defense:91,type:'노말'});
  const skill={...move(33),type:'불꽃',power:73};
  // 16 × 73 × 151 / 91 / 50 → 38 + 2
  expect(damage(a,b,skill,100)).toBe(60);
  expect(damage(a,b,skill,89)).toBe(52);
  expect(damage(a,b,skill,89,true)).toBe(79);
  b.type='물';
  expect(damage(a,b,skill,89,true)).toBe(39);
  a.status='화상';
  expect(damage(a,b,skill,89,true,.5)).toBe(9);
  expect(damage(a,b,skill,89,true,.5,1.5)).toBe(15);
});

it('세 속성은 순환하며 프리·배리어블·불명은 양방향 중립이다',()=>{
  const {player:a,enemy:b}=training();
  for(const [strong,weak] of [['백신','바이러스'],['바이러스','데이터'],['데이터','백신']] as const){
    a.attribute=strong;b.attribute=weak;
    a.type=b.type='노말';
    expect(multiplier(a,b,move(52))).toBe(1.25);
    expect(multiplier(b,a,move(52))).toBe(.8);
    expect(multiplier(a,b,move(165))).toBe(1);
    for(const other of ['프리','배리어블','불명',strong]){
      b.attribute=other;
      expect(multiplier(a,b,move(52))).toBe(1);
      expect(multiplier(b,a,move(52))).toBe(1);
    }
  }
});

describe('단식 전투', () => {
  it('우선도, 스피드, 동률 순으로 판정한다', () => {
    const unused = () => { throw new Error('추첨 불필요'); };
    expect(firstSide(move(98), move(10), 1, 20, unused)).toBe('player');
    expect(firstSide(move(33), move(10), 1, 20, unused)).toBe('enemy');
    expect(firstSide(move(33), move(10), 1, 20, unused, true)).toBe('player');
    expect(firstSide(move(33), move(10), 20, 20, () => 1)).toBe('enemy');
  });

  it('75% 명중의 경계는 74와 75다', () => {
    expect(hits(75, 74)).toBe(true);
    expect(hits(75, 75)).toBe(false);
  });

  it('전장의 함성은 사용자만 강화하고 +6에서 멈춘다', () => {
    const state = training();
    const { next } = resolveTurn(state, 43, 336);
    expect(next.player.attackStage).toBe(0);
    expect(next.enemy.attackStage).toBe(1);
    expect(next.enemy.defenseStage).toBe(-1);
    state.enemy.attackStage = 6;
    expect(resolveTurn(state, 43, 336).next.enemy.attackStage).toBe(6);
  });

  it('동속 상태를 복원해도 같은 결과이며 원본과 미리보기는 난수를 보존한다', () => {
    const state = training();
    state.enemy.speed = state.player.speed;
    const before = structuredClone(state);
    chooseEnemy(state);
    expect(resolveTurn(state, 52, 33)).toEqual(resolveTurn(before, 52, 33));
    expect(state).toEqual(trainingWithSpeed(state.player.speed));
  });

  it('무효 타격도 PP를 쓰며 일반 기술 소진 시에만 발버둥을 허용한다', () => {
    const state = training();
    state.enemy.type = '고스트';
    state.player.slots = [{ id: 10, pp: 1 }];
    expect(() => resolveTurn(state, 165)).toThrow();
    const { next } = resolveTurn(state, 10, 336);
    expect(next.enemy.hp).toBe(state.enemy.hp);
    expect(choices(next.player)).toEqual([165]);
    next.player.slots[0]!.pp++;
    expect(choices(next.player)).toEqual([10]);
  });

  it('반동 동시 기절은 패배이며 후공은 PP를 쓰지 않는다', () => {
    const state = training();
    state.player.slots = [];
    state.player.hp = state.enemy.hp = 1;
    state.player.speed = 99;
    state.enemy.type = '고스트';
    const { next } = resolveTurn(state, 165, 33);
    expect(next.enemy.hp).toBe(0);
    expect(next.result).toBe('패배');
    expect(next.enemy.slots).toEqual(state.enemy.slots);
    expect(() => resolveTurn(next, 165)).toThrow();
  });

  it.each([[52, 0, '승리'], [10, 14, '패배']] as const)('연습전에서 %i 반복 사용 시 상대 잔여 HP %i', (id, remaining, result) => {
    let state = training();
    for (let turn = 0; turn < 10 && state.result === '진행'; turn++) {
      state = resolveTurn(state, id).next;
    }
    expect(state.result).toBe(result);
    expect(state.enemy.hp).toBe(remaining);
  });
});

function trainingWithSpeed(speed: number) {
  const state = training();
  state.enemy.speed = speed;
  return state;
}


it('선택한 기술의 배율은 속성과 기술 타입을 반영하고 변화기는 구분한다', () => {
  const { player, enemy } = training();
  expect(effectivePower(player,move(52))).toBe(40);
  expect(multiplier(player, enemy, move(52))).toBe(1);
  expect(multiplier(player, enemy, move(10))).toBe(1);
  expect(multiplier(player, enemy, move(43))).toBeNull();
  enemy.type = '바위';
  expect(multiplier(player, enemy, move(10))).toBe(0.5);
  enemy.type = '고스트';
  expect(multiplier(player, enemy, move(10))).toBe(0);
  expect(multiplier(player, enemy, move(165))).toBe(1);
  enemy.type = '얼음';
  enemy.attribute = '바이러스';
  expect(multiplier(player, enemy, move(52))).toBe(2.5);
  enemy.attribute='데이터';
  expect(multiplier(player,enemy,move(52))).toBe(1.6);
  enemy.extraType='풀';
  expect(multiplier(player,enemy,move(52))).toBe(3.2);
});

describe('은신 후 자동 공격', () => {
  it.each([19,91,291,340,467,507,566])('%i 사용 후 한 턴만 자동 진행하며 PP를 한 번 쓴다', id => {
    const battle = training();
    battle.player.slots = [{id,pp:1}];
    battle.enemy.slots = [{id:150,pp:5}];
    const first = resolveTurn(battle,id,150).next;
    const attack = automaticAttack(first);
    expect(attack).toBe(id);
    const second = resolveTurn(first,attack!,150).next;
    expect(second.turn).toBe(battle.turn+2);
    expect(second.player.slots[0]?.pp).toBe(0);
    expect(automaticAttack(second)).toBeUndefined();
  });

  it('일반 충전, 상대 은신, 교대 선택, 전투 종료 때는 자동 진행하지 않는다', () => {
    const b = training();
    b.enemy.charge = 91;
    expect(automaticAttack(b)).toBeUndefined();
    b.player.charge = 76;
    expect(automaticAttack(b)).toBeUndefined();
    b.player.charge = 340;
    b.pivot = {moveId:226};
    expect(automaticAttack(b)).toBeUndefined();
    delete b.pivot;
    b.result = '승리';
    expect(automaticAttack(b)).toBeUndefined();
  });
});
