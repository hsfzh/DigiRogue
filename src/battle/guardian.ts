// 전투 판정과 체력바에 같은 정수 HP 경계를 사용한다.
export function phaseLimits(floor:number,maxHp:number):number[]{
  if(floor<30||floor%10!==0)return [];
  return (floor===100?[.66,.33]:[.5]).map(ratio=>Math.ceil(maxHp*ratio));
}

/** hp는 기본 체력 대비 백분율, offense는 공격·특수공격·스피드의 추가 배율. */
export function guardianBonus(floor:number,rookie=false){
  if(floor===10)return {hp:90,offense:.90};
  if(floor===20)return {hp:100,offense:.95};
  if(rookie)return {hp:floor===100?125:130,offense:1};
  if(floor===30)return {hp:135,offense:1.05};
  if(floor===40)return {hp:145,offense:1.10};
  if(floor===100)return {hp:145,offense:1.38};
  if(floor>=60)return {hp:225,offense:1.52};
  return {hp:160,offense:1+floor*.005};
}
