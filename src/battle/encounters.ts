import {rarity} from '../content/rarity';
import data from '../../data/game.json';
import {move,species,type Species} from '../content/catalog';
import {regular} from './evolution';

export const areas=['시작의 숲','빙결 호수','폐기 공장','하늘 정원','심해 회랑','잿빛 화산','봉인 성역','강철 요새','붕괴 지대','중앙 서버'];
export const zone=(floor:number)=>Math.ceil(floor/10);
export const cap=(floor:number)=>Math.max(12,zone(floor)*10);
const firstGuardianLevel=6;
function strongRookie(f:Species){
  return f.learn.filter(t=>t.level<=firstGuardianLevel).slice(-4).some(t=>{
    const m=move(t.id);
    const primary=m.category==='물리'?f.base.attack>=f.base.spAttack:
      m.category==='특수'&&f.base.spAttack>=f.base.attack;
    return primary&&m.power>=55&&m.power<=80&&(m.accuracy>=90||m.accuracy<0);
  });
}
const guardianPools=[0,1,2,3,4].map(stage=>data.species
  .filter(f=>f.stage===stage&&!f.boss&&(stage!==0||strongRookie(f)))
  .map(f=>f.id).sort());

const highRankMegas=guardianPools[3]!.filter(id=>rarity(species(id))>=2);

// 아마게몬은 첫 100층 전용. 새 순환의 첫 보스도 직전 보스와 겹치지 않는다.
export function drawEndlessBoss(remaining:string[],previous:string|undefined,random:()=>number){
  const pool=guardianPools[4]!;
  if(!remaining.length)remaining.push(...pool);
  const choices=remaining.filter(id=>id!==previous);
  const id=choices[Math.floor(random()*choices.length)]!;
  remaining.splice(remaining.indexOf(id),1);
  return id;
}

export function guardian(floor:number,random:()=>number,previous?:string){
  if(floor===100)return data.finalBoss;
  const stage=floor===10?0:floor<=30?1:floor<=50?2:3;
  const ids=floor===90?highRankMegas:guardianPools[stage]!;
  // 유효한 예고는 유지하고 이전 규칙으로 배정된 후보만 다시 뽑는다.
  if(previous&&ids.includes(previous))return previous;
  return ids[Math.floor(random()*ids.length)]!;
}
export function foeLevel(floor:number,random:()=>number,elite=false){
  const base=1+floor/2+(floor/25)**2;
  if(floor===100)return 100;
  if(floor%10===0){
    // 레벨을 고정해도 후속 개체값 추첨 순서는 유지한다.
    const variation=random()*2-1;
    if(floor===10)return firstGuardianLevel;
    if(floor===20)return 14+Math.round(variation);
    return Math.min(floor,Math.round(floor*Math.min(1,.7+(floor-20)*.01)+variation));
  }
  const d=10/floor;
  let noise=0;
  for(let i=0;i<Math.ceil(d);i++)noise+=random();
  const natural=Math.max(1,Math.round(base+noise/d));
  // 21층부터 단계적으로 구역 상한에 접근하고 후반의 레벨 편차를 제한한다.
  const ramp=Math.min(1,Math.max(0,(floor-20)/16));
  const late=Math.min(1,Math.max(0,(floor-36)/16));
  const target=.96*floor*(1-late)+Math.max(floor-1,cap(floor)-3)*late+(noise-.5)*3;
  return Math.round((natural+(floor>15?1:0))*(1-ramp)+target*ramp)+(elite?2:0);
}
export function wildStage(floor:number,u:number){
  if(floor<=20)return 0;
  if(floor<=40)return u<.4?0:1;
  if(floor<=70)return u<.5?1:2;
  return u<(floor<=90?.65:.3)?2:3;
}
// 종을 먼저 뽑고 진화 이력은 그 뒤에 정해 경로가 많은 종도 같은 확률로 등장한다.
const paths=new Map<string,string[][]>();
function visit(path:string[]){
  const id=path.at(-1)!;
  if(id.startsWith('imperialdramon-')||species(id).stage>3)return;
  if(!paths.has(id))paths.set(id,[]);
  paths.get(id)!.push(path);
  for(const l of regular(id))visit([...path,l.id]);
}
for(const f of data.species)if(f.stage===0&&!f.boss)visit([f.id]);
const pools=[0,1,2,3].map(stage=>[...paths.keys()].filter(id=>species(id).stage===stage));

export const regions=[
  {name:'잿빛 화산',types:['불꽃','바위','땅'],art:'volcano'},
  {name:'빙결 호수',types:['얼음','물','비행'],art:'lake'},
  {name:'기계 도시',types:['강철','전기','노말'],art:'factory'},
  {name:'어둠의 탑',types:['악','고스트','독'],art:'abyss'},
  {name:'고대 밀림',types:['풀','벌레','격투'],art:'jungle'},
  {name:'별빛 신전',types:['에스퍼','페어리','드래곤'],art:'temple'}
];
export function regionOptions(seed:number,current?:number){
  const ids=regions.map((_,i)=>i).filter(i=>i!==current);
  const first=ids.splice((seed>>>0)%ids.length,1)[0]!;
  return [first,ids[(seed>>>12)%ids.length]!];
}
// 전설은 지정 지역에서만, 나머지는 지역 부속성 우선 65%를 유지한다.
function byRank(pool:string[]){
  return [0,1,2,3].map(rank=>pool.filter(id=>rarity(species(id))===rank));
}
const globalPools=pools.map(byRank);
const regional=regions.map(region=>pools.map(pool=>byRank(pool.filter(id=>
  id==='lucemon-falldown-mode'?region.art==='abyss':region.types.includes(species(id).type)))));
export function regionLegends(region:number,floor:number){
  return regional[region]!.flatMap((group,stage)=>
    stage>=wildStage(floor,0)&&stage<=wildStage(floor,1)?group[3]!:[]);
}
export function wild(floor:number,random:()=>number,elite=false,region?:number){
  const stage=wildStage(floor,elite?1:random());
  const local=region===undefined?undefined:regional[region]?.[stage];
  const global=globalPools[stage]!;
  const nearby=local&&random()<.65;
  const roll=random()*100;
  const rank=elite?(roll<30?0:roll<75?1:roll<95?2:3):(roll<65?0:roll<92?1:roll<99?2:3);
  const legends=(local??global)[3]!;
  const available=rank===3&&legends.length?3:Math.min(rank,2);
  const candidates=available===3?legends:nearby&&local[available]!.length?local[available]!:global[available]!;
  const id=candidates[Math.floor(random()*candidates.length)]!;
  const histories=paths.get(id)!;
  return histories[Math.floor(random()*histories.length)]!;
}
