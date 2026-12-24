import data from '../../data/game.json';
import {species} from '../content/catalog';
import {regular} from './evolution';

export const areas=['시작의 숲','빙결 호수','폐기 공장','하늘 정원','심해 회랑','잿빛 화산','봉인 성역','강철 요새','붕괴 지대','중앙 서버'];
export const zone=(floor:number)=>Math.ceil(floor/10);
export const cap=(floor:number)=>Math.max(12,zone(floor)*10);
export function guardian(floor:number,random:()=>number){
  if(floor===100)return data.finalBoss;
  const stage=floor<=20?1:floor<=40?2:3;
  const ids=data.species.filter(f=>f.stage===stage&&!f.boss).map(f=>f.id).sort();
  return ids[Math.floor(random()*ids.length)]!;
}
export function foeLevel(floor:number,random:()=>number,elite=false){
  const base=1+floor/2+(floor/25)**2;
  if(floor===100)return 100;
  if(floor%10===0){
    // 레벨을 고정해도 후속 개체값 추첨 순서는 유지한다.
    const variation=random()*2-1;
    if(floor===10)return 6;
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

export function wild(floor:number,random:()=>number,elite=false){
  const pick=<T>(list:T[])=>list[Math.floor(random()*list.length)]!;
  const stage=wildStage(floor,elite?1:random());
  const id=pick(pools[stage]!);
  return pick(paths.get(id)!);
}
