import data from '../../data/game.json';
import {species} from '../content/catalog';

export const rivalFloors=[8,25,45,65,85,95];

// 8층과 25층의 주력 둘, 45층 이후의 편성. 95층에는 직전 편성에서 합체를 판정한다.
const series={
  adventure:{
    name:'어드벤처',
    8:['agumon','gabumon'],
    25:['greymon','garurumon'],
    45:['metalgreymon','weregarurumon'],
    65:['wargreymon','weregarurumon'],
    85:['wargreymon','metalgarurumon'],
  },
  zeroTwo:{
    name:'파워디지몬',
    8:['vmon','wormmon'],
    25:['xvmon','stingmon'],
    45:['paildramon'],
    65:['imperialdramon-dragon-mode'],
    85:['imperialdramon-fighter-mode'],
  },
  frontier:{
    name:'프론티어',
    8:['flamon','strabimon'],
    25:['agnimon','wolfmon'],
    45:['aldamon','beowolfmon'],
    65:['kaisergreymon','beowolfmon'],
    85:['kaisergreymon','magnagarurumon'],
  },
  tamers:{
    name:'테이머즈',
    8:['guilmon','terriermon'],
    25:['growmon','galgomon'],
    45:['megalogrowmon','rapidmon'],
    65:['dukemon','rapidmon'],
    85:['dukemon','saintgalgomon'],
  },
  ghost:{
    name:'고스트 게임',
    8:['gammamon','jellymon'],
    25:['betelgammamon','teslajellymon'],
    45:['canoweissmon','thetismon'],
    65:['siriusmon','thetismon'],
    85:['siriusmon','amphimon'],
  },
} as const;

export type RivalSeries=keyof typeof series;
const keys=Object.keys(series) as RivalSeries[];
export function drawRival(seed:number){
  return keys[(seed>>>0)%keys.length]!;
}

type Ally=[string,string];
export interface RivalPlan {key:RivalSeries;allies:Ally[]}
const candidates=data.species.filter(f=>f.stage===2&&!f.boss).map(f=>({
  id:f.id,final:f.links.filter(l=>!l.partner&&species(l.id).stage===3&&!species(l.id).boss).map(l=>l.id)
})).filter(row=>row.final.length);

// 전투 난수는 소비하지 않고, 합류 전에 완전체와 그 종의 궁극체를 한 쌍으로 정한다.
export function planRival(seed:number):RivalPlan{
  const key=drawRival(seed);
  const story=series[key];
  const taken=new Set<string>([...story[45],...story[65],...story[85],'susanoomon']);
  let state=seed>>>0;
  function pick<T>(pool:T[]){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return pool[Math.floor(state/4294967296*pool.length)]!;
  }
  const allies:Ally[]=[];
  while(allies.length<5){
    const row=pick(candidates.filter(f=>!taken.has(f.id)&&f.final.some(id=>!taken.has(id))));
    const final=pick(row.final.filter(id=>!taken.has(id)));
    allies.push([row.id,final]);
    taken.add(row.id);taken.add(final);
  }
  return {key,allies};
}

export function rivalOf(run:{rivalPlan?:RivalPlan;starter?:string;guardians?:Record<number,string>}){
  if(run.rivalPlan)return run.rivalPlan;
  const key=(run.guardians?.[10]??'')+(run.starter??'');
  return planRival([...key].reduce((n,c)=>n*31+c.charCodeAt(0)|0,0));
}
export function rivalName(plan:RivalPlan){return series[plan.key].name;}

export function rivalTeam(floor:number,plan:RivalPlan):string[]{
  const team=series[plan.key];
  if(floor===8||floor===25)return [...team[floor]];
  if(floor===45||floor===65){
    const core=team[floor];
    const size=floor===45?3:4;
    return [...core,...plan.allies.slice(0,size-core.length).map(pair=>pair[0])];
  }
  if(floor!==85&&floor!==95)return [];
  const ids:string[]=[...team[85]];
  const allies=plan.allies.map(pair=>pair[1]);
  ids.push(...allies.splice(0,6-ids.length));
  if(floor===85)return ids;
  const [first,second]=team[85];
  if(second){
    const fusion=(a:string,b:string)=>species(a).links.find(link=>link.partner===b);
    const joint=fusion(first,second)??fusion(second,first);
    if(joint)return [joint.id,...ids.slice(2),...allies];
  }
  for(const id of team[85]){
    const next=species(id).links.find(link=>species(link.id).stage===4&&(!link.partner||ids.includes(link.partner)));
    if(!next)continue;
    ids[ids.indexOf(id)]=next.id;
    if(next.partner){
      ids.splice(ids.indexOf(next.partner),1);
      ids.push(allies.shift()!);
    }
  }
  return ids;
}
