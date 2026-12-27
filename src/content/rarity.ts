import type {Species, Stats} from './catalog';

export const ranks=['일반','희귀','영웅','전설','신화'] as const;
export const rankColors=['#edf5ff','#78caff','#e1a2ff','#ffd362','#ff8888'];
// 게임 내 분류. 원작 집단의 전체 명단이 아니라 수록된 기본 형태만 집계한다.
export const factions={
  '로얄나이츠':['알파몬','듀크몬','제스몬','듀나스몬','로드나이트몬','매그너몬','알포스브이드라몬','오메가몬','엑자몬'],
  '7대 마왕':['베르제브몬','벨페몬: 레이지 모드','루체몬: 폴다운 모드'],
  '올림포스 12신':['넵튠몬','디아나몬','마르스몬','메르크리몬','아폴로몬'],
  '삼대천사':['세라피몬','케루비몬(선)'],
};
export const factionOf=new Map(Object.entries(factions).flatMap(([group,names])=>names.map(name=>[name,group] as const)));
const myths=new Set(['아마게몬','스사노오몬','황제드라몬: 팔라딘 모드','알파몬: 왕룡검','그레이스노바몬','프록시마몬','샤카몬',
  '루체몬: 사탄 모드','오메가몬(X항체)','아구몬: 용기의 유대','파피몬: 우정의 유대']);
const heroes=new Set(['웃코몬','벰몬','헉몬','더스크몬','그루스감마몬','황금아르마몬','샤우트몬X4',
  '홀리엔젤몬','아르케엔젤몬','메탈그레이몬: 알타라우스 모드','워가루몬: 사지타리우스 모드',
  '블랙워그레이몬','메디벌듀크몬','메기드라몬','카오스듀크몬','홀리드라몬','그란드라큐몬','메탈가루몬(흑)','케루비몬(악)']);
const uncommon=new Set(['도루몬','루가몬','류우다몬','스트라비몬','화염몬','쿠다몬','아구몬(흑)','파피몬(흑)',
  '엔젤몬','가트몬','화염드라몬','페가수스몬','메탈그레이몬(백신종)','엔젤우몬','워그레이몬','메탈가루몬']);

export function rarity(f:Species){
  if(myths.has(f.name))return 4;
  if(f.stage===4||factionOf.has(f.name))return 3;
  if(heroes.has(f.name)||f.name.includes('X항체')||f.name.startsWith('에이션트')||f.starterCost===10)return 2;
  if(uncommon.has(f.name)||f.starterCost>2*(f.stage+1))return 1;
  return 0;
}

// 원본 데이터는 그대로 두고 같은 단계의 합계를 맞춘 뒤 등급당 각 능력치 +2.
// 나머지는 높은 능력치부터 배분하고 물리·특수 공격 동률은 유지한다.
export function balancedSpecies(f:Species):Species{
  if(f.boss)return f;
  const total=[310,430,530,620,700][f.stage]!+12*rarity(f);
  const base={...f.base};
  const delta=total-Object.values(base).reduce((a,b)=>a+b,0);
  const keys=(Object.keys(base) as (keyof Stats)[]).sort((a,b)=>base[b]-base[a]);
  const extra=keys.filter(k=>base.attack!==base.spAttack||!['attack','spAttack'].includes(k));
  for(const k of keys)base[k]+=Math.floor(delta/6);
  for(const k of extra.slice(0,delta%6))base[k]++;
  return {...f,base};
}
