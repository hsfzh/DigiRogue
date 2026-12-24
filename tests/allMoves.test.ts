import { expect, it } from 'vitest';
import { choices, resolveTurn, training } from '../src/battle/turn';
import data from '../data/game.json';
import { move } from '../src/content/catalog';

function battle(id:number, foe=336) {
  const s=training();
  s.player.slots=[{id,pp:move(id).pp}];
  s.enemy.slots=[{id:foe,pp:move(foe).pp}];
  s.player.speed=25;
  return s;
}

it('모든 기술을 실행하고 두 번째 턴까지 상태와 PP 범위를 검증한다',()=>{
  const ran=new Set<number>();
  for (const skill of data.moves) {
    const id=skill.id;
    let s=battle(id);
    s.playerBench.push(structuredClone(training().enemy));
    s.enemyBench.push(structuredClone(training().player));
    if (id===863) s.playerBench[0]!.hp=0;
    if (id===747) s.player.item='열매';
    if (id===809) s.enemy.item='열매';
    if (id===562) s.player.effects.ate=-1;
    if (id===165) s.player.slots=[];
    expect(choices(s.player,s),skill.name).toContain(id);
    for (let i=0;i<2 && s.result==='진행';i++) {
      const result=resolveTurn(s,choices(s.player,s)[0]!);
      if (!i && result.actions.some(a=>a.command===id)) ran.add(id);
      s=result.next;
      for (const f of [s.player,s.enemy,...s.playerBench,...s.enemyBench]) {
        expect(Number.isInteger(f.hp) && f.hp>=0 && f.hp<=f.maxHp,skill.name).toBe(true);
        expect(f.slots.every(t=>t.pp>=0),skill.name).toBe(true);
      }
    }
  }
  expect(ran.size).toBe(824);
});

it('시공이 설치된 턴을 포함해 5턴만 동순위의 순서가 반전된다',()=>{
  let s=battle(433);
  s.player.slots.push({id:336,pp:10},{id:98,pp:10});
  s=resolveTurn(s,433).next;
  expect(s.field.trickRoom).toBe(4);
  for (let i=0;i<4;i++) {
    const r=resolveTurn(s,i===2 ? 98 : 336);
    expect(r.actions[0]!.side).toBe(i===2 ? 'player':'enemy');
    s=r.next;
  }
  expect(resolveTurn(s,336).actions[0]!.side).toBe('player');
  s=resolveTurn(s,433).next;
  expect(resolveTurn(s,433).next.field.trickRoom).toBeFalsy();
});

it('접지한 활주참만 풀 지형의 우선도 보정을 받는다',()=>{
  const s=battle(803);
  s.player.speed=2;
  expect(resolveTurn(s,803).actions[0]!.side).toBe('enemy');
  s.terrain='풀';
  expect(resolveTurn(s,803).actions[0]!.side).toBe('player');
  s.player.type='비행';
  expect(resolveTurn(s,803).actions[0]!.side).toBe('enemy');
});

it('스피드 +2와 마비가 각각 행동 순서에 반영된다',()=>{
  const s=battle(97);
  s.player.speed=8;
  const r=resolveTurn(s,97);
  expect(r.actions[0]!.side).toBe('enemy');
  expect(r.next.player.speedStage).toBe(2);
  expect(resolveTurn(r.next,97).actions[0]!.side).toBe('player');
  r.next.player.status='마비';
  expect(resolveTurn(r.next,97).actions[0]!.side).toBe('enemy');
});

it('충전 기술 PP 1을 첫 턴에만 소모한다',()=>{
  const s=battle(76);
  s.player.slots[0]!.pp=1;
  const first=resolveTurn(s,76);
  expect(first.actions[0]!.charging).toBe(true);
  expect(choices(first.next.player)).toEqual([76]);
  const last=resolveTurn(first.next,76);
  expect(last.actions[0]!.hit).toBe(true);
  expect(choices(last.next.player)).toEqual([165]);
});

it('정신 지형은 접지한 대상에게 오는 선제기만 막는다',()=>{
  const s=battle(98);
  s.terrain='정신';
  expect(resolveTurn(s,98).next.enemy.hp).toBe(s.enemy.hp);
  s.enemy.type='비행';
  expect(resolveTurn(s,98).next.enemy.hp).toBeLessThan(s.enemy.hp);
});

it('기선격파는 우선도가 올라간 공격에만 발동하고 풀죽음은 PP를 보존한다',()=>{
  const s=battle(918,803);
  s.enemy.type='노말';
  expect(resolveTurn(s,918).actions[0]!.missed).toBe(true);
  s.terrain='풀';
  const result=resolveTurn(s,918);
  expect(result.actions).toHaveLength(1);
  expect(result.next.enemy.slots).toEqual(s.enemy.slots);
  expect(result.next.enemy.hp).toBeGreaterThan(0);
  expect(result.next.enemy.hp).toBeLessThan(s.enemy.hp);
});

it('순풍, 스피드 감소와 단계 초기화가 독립적으로 적용된다',()=>{
  const s=battle(366,81);
  s.seed=1;
  s.player.slots.push({id:114,pp:2});
  const first=resolveTurn(s,366);
  expect(first.next.player.team.tailwind).toBe(3);
  expect(first.next.player.speedStage).toBe(-2);
  first.next.enemy.slots=[{id:336,pp:2}];
  const second=resolveTurn(first.next,114);
  expect(second.next.player.speedStage).toBe(0);
  expect(second.next.player.team.tailwind).toBe(2);
});

it('명중 판정에 실패한 공격에만 빗나감 표시를 남긴다',()=>{
  const s=battle(33,150);
  s.player.accuracyStage=-6;
  s.seed=15000;
  const miss=resolveTurn(s,33).actions[0]!;
  expect(miss).toMatchObject({side:'player',accuracyMiss:true,hit:false});
  s.player.accuracyStage=0;
  expect(resolveTurn(s,33).actions[0]!.accuracyMiss).toBeFalsy();
  s.enemy.type='고스트';
  expect(resolveTurn(s,33).actions[0]!.accuracyMiss).toBeFalsy();
});

it('방어와 빗나감은 PP를 소비하고 피격 효과는 발동하지 않는다',()=>{
  const s=battle(52,182);
  const {next,actions}=resolveTurn(s,52);
  expect(actions.find(a=>a.side==='player')?.accuracyMiss).toBeFalsy();
  expect(next.enemy.hp).toBe(s.enemy.hp);
  expect(next.enemy.status).toBeNull();
  expect(next.player.slots[0]!.pp).toBe(s.player.slots[0]!.pp-1);
});

it('반복 공격은 처음에만 PP를 차감하고 끝나면 혼란에 빠진다',()=>{
  const s=battle(37);
  s.player.slots[0]!.pp=1;
  s.enemy.hp=s.enemy.maxHp=500;
  let next=resolveTurn(s,37).next;
  let times=1;
  while (next.player.forced && times<5) {
    next=resolveTurn(next,37).next;
    times++;
  }
  expect([2,3]).toContain(times);
  expect(next.player.effects.confusion).toBeGreaterThan(1);
  expect(next.player.slots[0]!.pp).toBe(0);
});

it('고정 피해는 속성 보정을 무시하고 타입 무효는 유지한다',()=>{
  const s=battle(69);
  expect(resolveTurn(s,69).next.enemy.hp).toBe(s.enemy.hp-s.player.level);
  s.enemy.type='고스트';
  expect(resolveTurn(s,69).next.enemy.hp).toBe(s.enemy.hp);
});

it('기술 호출은 호출자 PP만 소비한다',()=>{
  const s=battle(214);
  s.player.status='잠듦'; s.player.counter=3;
  s.player.slots.push({id:52,pp:2});
  const r=resolveTurn(s,214);
  expect(r.actions[0]).toMatchObject({moveId:52,command:214,hit:true});
  expect(r.next.player.slots.map(t=>t.pp)).toEqual([move(214).pp-1,2]);
});

it('교체 위치의 예약 회복과 방벽을 유지하고 능력 단계는 초기화한다',()=>{
  const s=battle(100);
  const replacement=training().player;
  replacement.hp=1;
  s.playerBench.push(replacement);
  s.player.team={wish:1,wishHp:10,screen:3};
  s.player.speedStage=2;
  const r=resolveTurn(s,100);
  expect(r.next.player.hp).toBe(11);
  expect(r.next.player.team.screen).toBe(2);
  expect(r.next.playerBench[0]!.speedStage).toBe(0);
});

it('상대의 마지막 기술 PP만 차감한다',()=>{
  const s=battle(180);
  s.enemy.slots.push({id:98,pp:3});
  s.enemy.last=98;
  const r=resolveTurn(s,180,336);
  expect(r.next.enemy.slots.map(t=>t.pp)).toEqual([move(336).pp-1,0]);
});

it('전기 지형에서 접지한 상대는 수면을 막는다',()=>{
  const s=battle(147);
  s.terrain='전기';
  s.field.terrain=5;
  expect(resolveTurn(s,147).next.enemy.status).toBeNull();
  s.enemy.type='비행';
  expect(resolveTurn(s,147).next.enemy.status).toBe('잠듦');
});

it('824개 기술별 발동 조건을 갖추고 명중과 공격 피해를 확인한다',()=>{
  const failures:string[]=[];
  for (const {id,name,category} of data.moves) {
    const foe=id===68 || id===704 ? 33 : id===243 ? 52 : [368,894].includes(id) ? 33 :
      [389,909,918].includes(id) ? 98 : 150;
    let s=battle(id,foe);
    const a=s.player,b=s.enemy;
    a.hp=300; a.maxHp=b.hp=b.maxHp=500;
    a.speed=[68,704,243,368,894].includes(id) ? 1 : 25;
    b.type='물';
    b.last=33;
    if (foe!==33) b.slots.push({id:33,pp:5});
    s.last=33;
    a.item=b.item='열매';
    a.effects.ate=-1;
    s.playerBench=[training().player];
    s.enemyBench=[training().enemy];
    if (id===863) s.playerBench[0]!.hp=0;
    if (id===892) a.type='전기';
    if (id===485) a.type='물';
    if (id===165) a.slots=[];
    if ([214,387].includes(id)) { a.slots.push({id:33,pp:5}); a.used.push(33); }
    if ([173,214].includes(id)) { a.status='잠듦'; a.counter=3; }
    if ([171,138,358].includes(id)) { b.status='잠듦'; b.counter=3; }
    if ([287,375].includes(id)) a.status='독';
    if ([563,579].includes(id)) a.type='풀';
    if ([505,666].includes(id)) a.hp=250;
    if ([599,685].includes(id)) b.status='독';
    if ([255,256].includes(id)) a.stock=2;
    if ([272,867,712].includes(id)) b.attackStage=1;
    if (id===494) a.attackStage=-1;
    if (id===694) { s.weather='눈'; s.field.weather=4; }
    if (id===798) { s.terrain='풀'; s.field.terrain=4; }
    if (id===283) a.hp=50;
    if (id===119 || id===689) { b.last=33; }
    let success=false;
    for (const seed of [1,8,155,8192,1253,4299]) {
      s.seed=seed;
      let r=resolveTurn(s,id,foe);
      if (r.actions.some(action=>action.command===id && action.charging)) {
        r.next.seed=1;
        r=resolveTurn(r.next,id);
      }
      const action=r.actions.find(action=>action.command===id);
      if (action && !action.missed && (category==='변화' || action.hit && action.enemy.hp<b.hp ||
          [248,353].includes(id) && r.next.pending.enemy)) { success=true; break; }
    }
    if (!success) failures.push(id+' '+name);
  }
  expect(failures).toEqual([]);
});

it('플레이용 설명에 개발 지침이나 기술 번호를 노출하지 않는다',()=>{
  expect(move(349).name).toBe('용의 춤');
  expect(move(53).name).toBe('메가파이어');
  expect(new Set(data.moves.map(m=>m.name)).size).toBe(824);
  for(const m of data.moves){
    expect(m.description.trim(),m.name).toBeTruthy();
    expect(m.description,m.name).not.toMatch(/원래의|기존 예약|원본|습득표|태그|구현|코드에|호출 후보|선택을 막고|자동 기술|기술 [0-9]{2}|생략|조정안/);
  }
});
it('치유파동과 플라워힐은 자신을 회복하고 풀 지형은 플라워힐만 강화한다',()=>{
  for(const id of [505,666]){
    const s=battle(id,150);
    s.player.maxHp=120;s.player.hp=10;s.enemy.hp=5;
    s.terrain='풀';s.field.terrain=3;
    const {player,enemy}=resolveTurn(s,id,150).actions.find(a=>a.command===id)!;
    expect(player.hp).toBe(id===505?70:90);
    expect(enemy.hp).toBe(5);
  }
});
it('장착한 열매와 허브는 조건이 맞을 때 한 번씩 소모한다',()=>{
  const s=battle(150,150),p=s.player;
  p.hp=20;p.maxHp=120;p.defenseStage=-2;p.slots[0]!.pp=1;
  p.plugins=['힘의열매','회복열매','충전열매','복원허브','광각렌즈'];
  const f=resolveTurn(s,150,150).next.player;
  expect([f.attackStage,f.defenseStage,f.hp,f.slots[0]!.pp]).toEqual([1,0,50,10]);
  expect(f.plugins).toEqual(['광각렌즈']);
});
it('장착한 열매를 기술로 먹으면 그 효과와 방어 상승이 함께 발동한다',()=>{
  const s=battle(747,150);
  s.player.plugins=['질풍열매'];
  expect(choices(s.player,s)).toContain(747);
  const f=resolveTurn(s,747,150).next.player;
  expect([f.speedStage,f.defenseStage,f.plugins]).toEqual([1,2,[]]);
});
