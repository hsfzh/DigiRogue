import {rarity} from '../content/rarity';
import type {Run,Save} from './tower';
import {species} from '../content/catalog';
import {crests,grant,amount,count,team,learnedMoves,rebuild} from './loot';
import type {Fighter} from './rules';

export const mode='imperialdramon-fighter-mode';
export const burstLevel=75;
const threshold=(id:string)=>[0,15,32,55,burstLevel][species(id).stage]??Infinity;
const isX=(id:string)=>id.endsWith('-x');
export const regular=(id:string)=>species(id).links.filter(l=>!l.partner&&l.id!==mode&&species(l.id).stage<4&&!species(l.id).boss);
export function prepareRoutes(r:Run,random:()=>number){
  for(const f of team(r)){
    const id=f.speciesId;
    const order=regular(id).map(l=>l.id).filter(t=>!isX(t)).sort();
    const existing=f.routes?.[id];
    if(existing){
      // 이전에 공개된 X형 후보는 기본형으로 바꾸고 기존 공개 순서를 유지한다.
      existing.order=[...new Set(existing.order.map(t=>isX(t)?t.slice(0,-2):t).filter(t=>order.includes(t)))];
    }
    if(existing||!order.some(t=>threshold(t)<=f.level))continue;
    for(let i=order.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [order[i],order[j]]=[order[j]!,order[i]!];
    }
    (f.routes??={})[id]={order,core:false};
  }
}
export function options(r:Run,f:Fighter){
  const plan=f.routes?.[f.speciesId];
  const links=species(f.speciesId).links;
  const interval=count(r,'진화 가속')?1:2;
  return links.map(l=>{
    const x=isX(l.id);
    const special=!l.partner&&species(l.id).stage===4;
    const kind=l.partner?'조그레스':x?'X진화':l.id.includes('-bond-of-')?'유대 진화':special?'버스트 진화':l.id===mode?'모드 체인지':'일반 진화';
    const item=x?'X항체':special?(crests.find(c=>c.form===l.id)?.name??'버스트 코어'):undefined;
    const partners=team(r).filter(p=>p.instance!==f.instance&&p.speciesId===l.partner);
    const level=threshold(l.id);
    const next=level+interval*(Math.floor((f.level-level)/interval)+1);
    const open=plan&&((r.research?.[f.speciesId]??0)>=2||plan.core||plan.order.indexOf(l.id)<Math.ceil(plan.order.length/2)+Math.floor((f.level-level)/interval));
    const needsLegend=kind==='일반 진화'&&rarity(species(l.id))===3&&
      !r.knownRoutes?.includes(f.speciesId+'>'+l.id);
    const reason=r.rookie?'성장기 도전':!f.hp?'기절 상태':l.partner?
      [f.level<level?'Lv.'+level:'',!partners.length&&!r.chips?'칩 또는 파트너 필요':''].filter(Boolean).join(' · '):
      item?[f.level<level?'Lv.'+level:'',amount(r,item)<1?item+' 부족':''].filter(Boolean).join(' · '):
      l.id===mode?'':f.level<level?'Lv.'+level:!open?'다음 공개 Lv.'+next:needsLegend&&!r.legendaryCores?'전설 코어 부족':'';
    return {...l,kind,item,partners,level,reason,needsLegend,locked:kind==='일반 진화'&&f.level>=level&&!open};
  });
}
function target(r:Run,index:number){
  const f=team(r)[index];
  if(!f?.hp||!['정비','거점'].includes(r.phase)||r.floor===100)throw new Error('진화 불가');
  return f;
}
export function unlockRoutes(r:Run,index:number){
  const f=target(r,index);
  const plan=f.routes?.[f.speciesId];
  if(!plan||!r.cores||!options(r,f).some(o=>o.locked))throw new Error('코어 사용 불가');
  plan.core=true;r.cores--;
}
export function preview(f:Fighter,id:string){
  const history=[...(f.history??[f.speciesId]),id];
  return rebuild({...f,speciesId:id,history,learned:learnedMoves(f)});
}
export function evolve(save:Save,index:number,id:string,partner?:number){
  const r=save.run!;
  const f=target(r,index);
  const link=options(r,f).find(o=>o.id===id);
  if(!link||link.reason||species(id).boss)throw new Error('진화 조건 불충족');
  const mate=link.partners.find(p=>p.instance===partner);
  if(partner!==undefined&&!mate)throw new Error('파트너 불일치');
  if(link.partner&&!mate&&!r.chips)throw new Error('조그레스 칩 부족');
  const unit=preview(f,id);
  if(link.needsLegend)r.legendaryCores=r.legendaryCores!-1;
  if(link.item)grant(r,link.item,-1);
  if(link.partner){
    if(mate){
      for(const item of mate.plugins??[])grant(r,item,1);
      const b=r.battle;
      if(b.player===mate){
        b.player=f;
        delete r.leadStages;
      }
      b.playerBench=b.playerBench.filter(p=>p!==mate&&p!==b.player);
    }else{
      r.chips--;
    }
    (r.jogress??=[]).push({instance:f.instance,partner:mate?.instance,from:f.speciesId,to:id,mate:link.partner});
  }
  const key=f.speciesId+'>'+id;
  if(!(save.routes??=[]).includes(key))save.routes.push(key);
  r.knownRoutes=[...save.routes];
  Object.assign(f,unit);
  const owned=save.owned??=[];
  if(!owned.includes(id))owned.push(id);
}
export function setMove(r:Run,index:number,slot:number,id:number){
  const f=r.phase==='준비'?team(r)[index]!:target(r,index);
  const bank=learnedMoves(f),skill=bank.find(t=>t.id===id);
  if(!skill||!f.slots[slot]||f.slots.some(t=>t.id===id))throw new Error('기술 교체 불가');
  f.learned=bank;
  f.slots[slot]={...skill};
}
