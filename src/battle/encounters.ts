import data from '../../data/game.json';
import {species} from '../content/catalog';
import {regular} from './evolution';

export const areas=['시작의 숲','빙결 호수','폐기 공장','하늘 정원','심해 회랑','잿빛 화산','봉인 성역','강철 요새','붕괴 지대','중앙 서버'];
const recommended=['agumon palmon','gabumon','tentomon agumon','piyomon','patamon','piyomon agumon','patamon','tentomon gabumon','palmon','agumon gabumon tentomon'];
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
    return floor===10?5:Math.floor(1.1*base)+Math.round(variation*zone(floor)/2);
  }
  const d=10/floor;
  let noise=0;
  for(let i=0;i<Math.ceil(d);i++)noise+=random();
  return Math.max(1,Math.round(base+noise/d))+(elite?2:0);
}
export function wildStage(floor:number,u:number){
  if(floor<=20)return 0;
  if(floor<=40)return u<.4?0:1;
  if(floor<=70)return u<.5?1:2;
  return u<(floor<=90?.65:.3)?2:3;
}
const families=data.species.filter(f=>f.stage===0).map(f=>{
  const paths=new Map<string,string[][]>();
  function visit(path:string[]){
    const id=path.at(-1)!;
    if(id.startsWith('imperialdramon-')||species(id).stage>3)return;
    if(!paths.has(id))paths.set(id,[]);
    paths.get(id)!.push(path);
    for(const l of regular(id))visit([...path,l.id]);
  }
  visit([f.id]);
  return {root:f.id,paths,stages:[0,1,2,3].map(s=>[...paths.keys()].filter(k=>species(k).stage===s))};
});
export function wild(floor:number,owned:Set<string>,random:()=>number,elite=false){
  const pick=<T>(list:T[])=>list[Math.floor(random()*list.length)]!;
  const stage=wildStage(floor,elite?1:random());
  const pool=families.filter(f=>f.stages[stage]!.length);
  const preferred=floor%10===2?pool.filter(f=>!owned.has(f.root)):
    random()<.5?pool.filter(f=>recommended[zone(floor)-1]!.split(' ').includes(f.root)):[];
  const family=pick(preferred.length?preferred:pool);
  return pick(family.paths.get(pick(family.stages[stage]!))!);
}
