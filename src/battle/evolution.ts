import type {Run,Save} from './tower';
import {species} from '../content/catalog';
import {count,team,learnedMoves,rebuild} from './loot';
import type {Fighter} from './rules';

export const mode='imperialdramon-fighter-mode';
const threshold=(id:string)=>[0,15,32,55][species(id).stage]??Infinity;
export const regular=(id:string)=>species(id).links.filter(l=>!l.partner&&l.id!==mode&&!species(l.id).boss);
export function prepareRoutes(r:Run,random:()=>number){
  for(const f of team(r)){
    const id=f.speciesId;
    const order=regular(id).map(l=>l.id).sort();
    if(f.routes?.[id]||!order.some(t=>threshold(t)<=f.level))continue;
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
    const kind=l.partner?'조그레스':l.id===mode?'모드 체인지':'일반 진화';
    const partners=team(r).filter(p=>p.instance!==f.instance&&p.speciesId===l.partner);
    const level=threshold(l.id);
    const next=level+interval*(Math.floor((f.level-level)/interval)+1);
    const open=plan&&(plan.core||plan.order.indexOf(l.id)<Math.ceil(plan.order.length/2)+Math.floor((f.level-level)/interval));
    const reason=!f.hp?'기절 상태':l.partner?
      [!partners.length?'파트너 없음':'',!r.chips?'칩 부족':''].filter(Boolean).join(' · '):
      l.id===mode?'':f.level<level?'Lv.'+level:open?'':'다음 공개 Lv.'+next;
    return {...l,kind,partners,reason,locked:kind==='일반 진화'&&f.level>=level&&!open};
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
  if(link.partner&&!link.partners.some(p=>p.instance===partner))throw new Error('파트너 불일치');
  const unit=preview(f,id);
  if(link.partner){
    r.chips--;
    (r.jogress??=[]).push({instance:f.instance,partner:partner!,from:f.speciesId,to:id,mate:link.partner});
  }
  Object.assign(f,unit);
  const owned=save.owned??=[];
  if(!owned.includes(id))owned.push(id);
}
export function setMove(r:Run,index:number,slot:number,id:number){
  const f=target(r,index);
  const bank=learnedMoves(f),skill=bank.find(t=>t.id===id);
  if(!skill||!f.slots[slot]||f.slots.some(t=>t.id===id))throw new Error('기술 교체 불가');
  f.learned=bank;
  f.slots[slot]={...skill};
}
