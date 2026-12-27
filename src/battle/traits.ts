import type { Fighter } from './rules';
import { change } from './stages';
import { species } from '../content/catalog';

const affinities=['불꽃','전기','비행','풀','강철','바위','땅','악','드래곤','물','독','노말','얼음','격투','벌레','고스트','에스퍼','페어리'];
const special={
  '디지털 해저드':'첫 타격 후 공격 +1, 방어 −1',
  '여우불':'상대가 상태 이상이면 피해 +50%',
  '바람 귀':'첫 등장 시 스피드와 특방 +1',
  '용의 투지':'드래곤 상대 피해 +50%, 그 외 물리 피해 +10%',
  '빙결 추적':'HP 절반 이하인 상대에게 피해 +30%',
  '오메가 포스':'HP 절반 초과 시 피해 +15%, 이하 시 받는 피해 −20%',
};
const styles={
  선제:'먼저 행동하면 피해 +15%',반격:'상대 행동 후 피해 +20%',완력:'물리 피해 +12%',분석:'특수 피해 +12%',
  역경:'HP ⅓ 이하에서 피해 +40%',강습:'상대 HP가 가득 차면 피해 +20%',집념:'상태 이상일 때 피해 +35%',
  연격:'다단 공격 두 번째 타격부터 피해 +30%',정밀:'급소 피해 +40%',숙련:'기본 위력 60 이하 피해 +20%',
  갑각:'받는 물리 피해 −12%',차폐:'받는 특수 피해 −12%',저력:'HP ⅓ 이하에서 받는 피해 −25%',
  역전:'상대 레벨이 더 높으면 피해 +25%',변주:'자신과 다른 타입 기술 피해 +18%',응급:'HP 절반 이하에서 첫 공격 적중 시 HP ¼ 회복'
};
export const descriptions:Record<string,string>={
  ...special,...styles,
  ...Object.fromEntries(affinities.flatMap(t=>[[t+' 공명','HP 절반 이하에서 '+t+' 피해 +35%'],[t+' 내성',t+' 공격 피해 −30%']])),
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
  'megidramon-x':['위압','역경'],'blackwargreymon-x':['갑각','반격'],
  'wargreymon-x':['용의 투지','역경'],'magnamon-x':['강철 비늘','결계'],
  'jesmon-x':['정밀','강습'],'ulforcevdramon-x':['선제','바람 귀'],
  'beelzebumon-x':['강습','집념'],
  'lucemon-satan-mode':['위압','반격'],'omegamon-x':['오메가 포스','강철 비늘'],
  'agumon-bond-of-bravery':['불씨','역경'],'gabumon-bond-of-friendship':['선제','결계'],
  'metalgarurumon-x':['빙결 추적','연격'],
  guilmon:['디지털 해저드','역경'],renamon:['여우불','분석'],terriermon:['바람 귀','응급'],
  wargreymon:['용의 투지','강습'],metalgarurumon:['빙결 추적','정밀'],omegamon:['오메가 포스','연격'],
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
  const t=species(id).type;
  const hash=Array.from(id).reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0);
  const style=Object.keys(styles)[hash%Object.keys(styles).length]!;
  const base=byType[t]!;
  const pair=overrides[id]??[hash%3===0?base[0]:hash%3===1?style:t+' 공명',
    hash%5===0?base[1]:affinities[Math.floor(hash/16)%affinities.length]+' 내성'];
  return pair[latent?1:0]!;
}
export const combos=[
  {name:'연타 가속',pair:['연쇄 회로','연격밴드'],text:'두 번째 타격부터 피해 +15%'},
  {name:'정밀 사격',pair:['급소렌즈','정밀 조준'],text:'급소 피해 +20%'},
  {name:'속도 전환',pair:['속공','가속 변환'],text:'스피드 상승 중 선공 피해 +15%'},
  {name:'철벽 방어',pair:['방탄조끼','방진망토'],text:'받는 피해 −10%'}
] as const;
export function activeCombos(f:Fighter){
  return combos.filter(c=>c.pair.every(k=>f.plugins?.includes(k)));
}
export function synergy(a:Fighter,b:Fighter,m:{type:string;category:string;power:number},hit:number,crit:boolean){
  const t=a.trait,u=b.trait,p=m.category==='물리',low=a.hp*2<=a.maxHp;
  let n=1;
  if(t===m.type+' 공명'&&low)n*=1.35;
  if(u===m.type+' 내성')n*=.7;
  if(t==='여우불'&&b.status)n*=1.5;
  if(t==='용의 투지')n*=b.type==='드래곤'?1.5:p?1.1:1;
  if(t==='빙결 추적'&&b.hp*2<=b.maxHp)n*=1.3;
  if(t==='오메가 포스'&&!low||t==='선제'&&!b.effects.acted)n*=1.15;
  if(u==='오메가 포스'&&b.hp*2<=b.maxHp)n*=.8;
  if(t==='반격'&&b.effects.acted||t==='강습'&&b.hp===b.maxHp||t==='숙련'&&m.power>0&&m.power<=60)n*=1.2;
  if(t==='완력'&&p||t==='분석'&&!p)n*=1.12;
  if(t==='역경'&&a.hp*3<=a.maxHp||t==='정밀'&&crit)n*=1.4;
  if(t==='집념'&&a.status)n*=1.35;
  if(t==='연격'&&hit)n*=1.3;
  if(u==='갑각'&&p||u==='차폐'&&!p)n*=.88;
  if(u==='저력'&&b.hp*3<=b.maxHp)n*=.75;
  if(t==='역전'&&a.level<b.level)n*=1.25;
  if(t==='변주'&&m.type!==a.type)n*=1.18;
  for(const k of a.plugins??[]){
    if(k==='연쇄 회로'&&hit)n*=1.4;
    if(k==='약점 추적'&&b.status)n*=1.3;
    if(k==='마무리'&&b.hp*3<=b.maxHp)n*=1.25;
    if(k==='속공'&&!b.effects.acted)n*=1.1;
    if(k==='정밀 조준'&&crit)n*=1.5;
    if(k==='가속 변환'&&a.speedStage>0)n*=1.2;
  }
  const paired=(f:Fighter,index:number)=>combos[index]!.pair.every(k=>f.plugins?.includes(k));
  if(hit&&paired(a,0))n*=1.15;
  if(crit&&paired(a,1))n*=1.2;
  if(!b.effects.acted&&a.speedStage>0&&paired(a,2))n*=1.15;
  if(paired(b,3))n*=.9;
  if(b.plugins?.includes('완충재')&&b.hp===b.maxHp)n*=.8;
  return n;
}
export function enterTrait(f:Fighter,foe:Fighter){
  if(!f.hp||!f.trait||f.traitUses)return;
  switch(f.trait){
    case '바람 귀':change(f,'speedStage',1);change(f,'spDefenseStage',1);break;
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
