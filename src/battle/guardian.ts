import type { Fighter } from './rules';

export function segmentCount(floor:number){
  return floor===100?3:floor>=30&&floor%10===0?2:1;
}

export function phaseLimits(floor:number,maxHp:number):number[]{
  const count=segmentCount(floor);
  return Array.from({length:count-1},(_,i)=>Math.round(maxHp*(count-1-i)/count));
}

// 타격마다 현재 구간을 먼저 소모한다. 초과 피해가 구간 크기의 2배, 4배가 되면
// 추가로 한 칸, 두 칸을 깬다. 이미 깬 구간은 실제 회복 기술로 HP가 늘어도 복원하지 않는다.
export function segmentDamage(target:Fighter,raw:number){
  const bar=target.guardianBar;
  if(!bar||bar.phase>=bar.count||raw<=0||!target.hp)return raw;
  const size=target.maxHp/bar.count;
  const remaining=bar.count-bar.phase;
  const needed=target.hp-Math.round(size*remaining);
  if(raw<needed)return raw;
  const excess=raw-needed;
  let skipped=0;
  while(skipped<remaining&&excess>=size*2**(skipped+1))skipped++;
  bar.phase=Math.min(bar.count,bar.phase+1+skipped);
  if(!excess)return raw;
  const protectedHp=size*(remaining-skipped);
  return Math.max(1,Math.floor(target.hp-protectedHp));
}

/** hp는 기본 체력 대비 백분율, offense는 공격·특수공격·스피드의 추가 배율. */
export function guardianBonus(floor:number,rookie=false){
  if(floor===10)return {hp:90,offense:.90};
  if(floor===20)return {hp:100,offense:.95};
  if(rookie)return {hp:floor===100?245:130,offense:1};
  if(floor===30)return {hp:135,offense:1.05};
  if(floor===40)return {hp:145,offense:1.10};
  if(floor===100)return {hp:220,offense:1.38};
  if(floor>=60)return {hp:225,offense:1.52};
  return {hp:160,offense:1+floor*.005};
}
