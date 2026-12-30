import {axes,labels,recordScan,registerStarter,rollStarterIV} from './individual';
import data from '../../data/game.json';
import { species } from '../content/catalog';
import type { Save } from './tower';

import {ranks,rarity} from '../content/rarity';
export const tiers=ranks.slice(0,4);
export const weights=[600,300,85,15];
export const weightTotal=weights.reduce((a,b)=>a+b,0);
export const eggWins=5;
export const researchCost=3;
export const maxResearch=6;
const fusion=new Set(data.species.flatMap(f=>f.links.filter(l=>l.partner).map(l=>l.id)));
const pools=tiers.map((_,i)=>data.species.filter(f=>rarity(f)===i && f.starter && !f.boss &&
  f.id!==data.finalBoss && !fusion.has(f.id) && !f.id.startsWith('imperialdramon-')).map(f=>f.id));
export const researchable=new Set(pools.flat());
export function eggTier(random:number){
  let roll=Math.floor(random*weightTotal);
  for(const [i,w] of weights.entries())if((roll-=w)<0)return i;
  throw new Error('잘못된 등급 추첨');
}

export function points(save:Save,id:string){return save.research?.[id]??0;}
export function canStudy(save:Save,id:string){
  return researchable.has(id)&&save.unlocked.includes(id)&&points(save,id)<maxResearch;
}
function addPoint(save:Save,id:string){
  const n=points(save,id)+1;
  const name=species(id).name;
  if(n>maxResearch){
    save.fragments=(save.fragments??0)+1;
    return name+' · 공용 조각 +1';
  }
  (save.research??={})[id]=n;
  return name+(n===researchCost?' · 잠재 특성 해금':' · 연구 '+n+'/'+maxResearch);
}
export function exchange(save:Save,id:string){
  if(!canStudy(save,id)||(save.fragments??0)<3)throw new Error('교환 불가');
  save.fragments!-=3;
  return addPoint(save,id);
}

export function drawEgg(save:Save,target?:string,random=Math.random){
  if(!save.tickets || save.tickets<1)throw new Error('뽑기권 부족');
  const eggs=save.eggs??=[];
  let id:string;
  if(target!==undefined){
    if(!canStudy(save,target))throw new Error('연구 불가');
    id=target;
  }else{
    const tier=eggTier(random());
    const pool=pools[tier]!;
    const known=new Set([...save.unlocked,...eggs.map(e=>e.id)]);
    const missing=pool.filter(k=>!known.has(k));
    // 먼저 등급을 확정하고, 그 등급 안에서만 신규 보정을 적용한다.
    const streaks=save.duplicates??={};
    const misses=streaks[tier]??0;
    const choices=misses>=3 && missing.length?missing:pool;
    // 같은 희소성에서도 초반부터 궁극체가 쏟아지지 않도록 낮은 단계에 가중치를 둔다.
    const weight=(key:string)=>[16,6,2,1][species(key).stage]!;
    let ticket=random()*choices.reduce((sum,key)=>sum+weight(key),0);
    id=choices.find(key=>(ticket-=weight(key))<0)??choices.at(-1)!;
    streaks[tier]=!known.has(id)||pool.every(k=>save.unlocked.includes(k))?0:Math.min(3,misses+1);
  }
  save.tickets--;
  eggs.push({id,wins:0,study:!!target});
  return tiers[rarity(species(id))]+(target?' · '+species(id).name+' 연구 시작':' 디지타마 획득');
}

export function incubate(save:Save,report:string[],random=Math.random){
  save.eggs=(save.eggs??[]).filter(egg=>{
    if(++egg.wins<eggWins)return true;
    if(!egg.study){const counts=save.hatched??={};counts[egg.id]=(counts[egg.id]??0)+1;}
    let result:string;
    if(!save.unlocked.includes(egg.id)){
      save.unlocked.push(egg.id);
      registerStarter(save,egg.id);
      result=species(egg.id).name+' · 신규 해금';
    }else{
      result=addPoint(save,egg.id);
      if(!egg.study){
        const iv=rollStarterIV(random);
        const before=recordScan(save,egg.id,iv);
        if(before){
          const gains=axes.filter(k=>iv[k]>before[k]).map(k=>labels[k]+' '+before[k]+'→'+iv[k]);
          if(gains.length)result+=' · 개체값 '+gains.join(', ');
        }
      }
    }
    if(!egg.study && !save.owned?.includes(egg.id))(save.owned??=[]).push(egg.id);
    const message=(egg.study?'연구 완료　':'부화　')+result;
    report.push(message);
    save.hatches=[message,...(save.hatches??[])].slice(0,12);
    return false;
  });
}

export function drawBatch(save:Save,count:1|10,random=Math.random){
  if((save.tickets??0)<count)throw new Error('뽑기권 부족');
  return Array.from({length:count},()=>{
    drawEgg(save,undefined,random);
    return rarity(species(save.eggs!.at(-1)!.id));
  });
}
