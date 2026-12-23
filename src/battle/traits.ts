import type { Fighter } from './rules';
import { change } from './stages';
import { species } from '../content/catalog';

export const descriptions={
  불씨:'HP ⅓ 이하에서 불꽃 공격 위력 ×1.2',
  '돌격 준비':'첫 직접 공격 피해 20% 감소',
  '강철 비늘':'HP가 가득 찼을 때 직접 공격 피해 25% 감소 · 1회',
  위압:'첫 등장 시 상대 공격 1단계 하락',
  순풍:'첫 등장 시 스피드 1단계 상승',
  광합성:'턴 종료 시 HP 절반 이하라면 최대 HP의 1/16 회복 · 2회',
  축전:'전기 공격 피해를 받으면 스피드 1단계 상승',
  집중:'첫 등장 시 특공 1단계 상승',
  방벽:'첫 등장 시 방어 1단계 상승',
  결계:'첫 등장 시 특방 1단계 상승',
};
export type Trait=keyof typeof descriptions;
type Pair=[Trait,Trait];
const overrides:Record<string,Pair>={
  greymon:['위압','강철 비늘'], agumon:['불씨','돌격 준비'],
  tentomon:['축전','순풍'],patamon:['순풍','결계'],palmon:['광합성','방벽']
};
const byType:Record<string,Pair>={
  불꽃:['불씨','돌격 준비'],전기:['축전','순풍'],비행:['순풍','결계'],풀:['광합성','방벽'],
  강철:['강철 비늘','위압'],바위:['방벽','돌격 준비'],땅:['방벽','위압'],악:['위압','순풍'],
  드래곤:['위압','강철 비늘'],물:['결계','집중'],독:['결계','방벽'],노말:['돌격 준비','순풍'],
  얼음:['강철 비늘','집중'],격투:['돌격 준비','위압'],벌레:['방벽','순풍'],고스트:['위압','결계'],
  에스퍼:['집중','결계'],페어리:['결계','광합성']
};
export function traitFor(id:string,latent=false){
  return (overrides[id]??byType[species(id).type]!)[latent?1:0];
}
export function enterTrait(f:Fighter,foe:Fighter){
  if(!f.hp||!f.trait||f.traitUses)return;
  switch(f.trait){
    case '위압':change(foe,'attackStage',-1,true);break;
    case '순풍':change(f,'speedStage',1);break;
    case '방벽':change(f,'defenseStage',1);break;
    case '결계':change(f,'spDefenseStage',1);break;
    case '집중':change(f,'spAttackStage',1);break;
    default:return;
  }
  f.traitUses=1;
}
export function guardFactor(f:Fighter){
  if(f.traitUses)return 1;
  if(f.trait==='돌격 준비')return .8;
  if(f.trait==='강철 비늘'&&f.hp===f.maxHp)return .75;
  return 1;
}
export function endTrait(f:Fighter){
  if(f.trait==='광합성'&&f.hp>0&&f.hp*2<=f.maxHp&&(f.traitUses??0)<2){
    f.hp+=Math.max(1,Math.floor(f.maxHp/16));
    f.traitUses=(f.traitUses??0)+1;
  }
}
