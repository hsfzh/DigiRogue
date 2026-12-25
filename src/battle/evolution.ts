import type {Run,Save} from './tower';
import {species} from '../content/catalog';
import {partyLimit,grant,count,team,learnedMoves,rebuild} from './loot';
import {traitFor} from './traits';
import {fighter} from './turn';
import type {Fighter} from './rules';

export const mode='imperialdramon-fighter-mode';
const threshold=(id:string)=>[0,15,32,55][species(id).stage]??Infinity;
export const burstLevel=75;
export const regular=(id:string)=>species(id).links.filter(l=>!l.partner&&l.id!==mode&&species(l.id).stage<4&&!species(l.id).boss);
export function prepareRoutes(r:Run,random:()=>number){
  for(const f of team(r)){
    const id=f.speciesId;
    const order=regular(id).map(l=>l.id).sort();
    const existing=f.routes?.[id];
    if(existing)existing.order=existing.order.filter(t=>order.includes(t));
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
    const burst=!l.partner&&species(l.id).stage===4;
    const kind=l.partner?'조그레스':burst?'버스트 진화':l.id===mode?'모드 체인지':'일반 진화';
    const partners=team(r).filter(p=>p.instance!==f.instance&&p.speciesId===l.partner);
    const level=threshold(l.id);
    const next=level+interval*(Math.floor((f.level-level)/interval)+1);
    const open=plan&&((r.research?.[f.speciesId]??0)>=2||plan.core||plan.order.indexOf(l.id)<Math.ceil(plan.order.length/2)+Math.floor((f.level-level)/interval));
    const reason=r.rookie?'성장기 도전':!f.hp?'기절 상태':l.partner?
      [!partners.length?'파트너 없음':'',!r.chips?'칩 부족':''].filter(Boolean).join(' · '):
      burst?[f.level<burstLevel?'Lv.'+burstLevel:'',!r.burstCores?'버스트 코어 부족':''].filter(Boolean).join(' · '):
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
  if(link.kind==='버스트 진화')r.burstCores=(r.burstCores??0)-1;
  if(link.partner){
    const mate=link.partners.find(p=>p.instance===partner)!;
    for(const item of mate.plugins??[])grant(r,item,1);
    const b=r.battle;
    if(b.player===mate)b.player=f;
    b.playerBench=b.playerBench.filter(p=>p!==mate&&p!==b.player);
    r.chips--;
    (r.jogress??=[]).push({instance:f.instance,partner:partner!,from:f.speciesId,to:id,mate:link.partner});
  }
  const key=f.speciesId+'>'+id;
  if(!(save.routes??=[]).includes(key))save.routes.push(key);
  Object.assign(f,unit);
  const owned=save.owned??=[];
  if(!owned.includes(id))owned.push(id);
}
export function partners(r:Run){
  const group=team(r);
  return [...new Set(group.flatMap(f=>species(f.speciesId).links.map(l=>l.partner)
    .filter((p):p is string=>!!p&&species(p).stage<4&&!group.some(g=>g.speciesId===p&&g!==f))))];
}
export function callPartner(r:Run,id:string,slot:number){
  const group=team(r);
  if(r.phase!=='거점'||r.room!=='안전 거점'||!partners(r).includes(id)||r.rookie||r.bits<300||
    r.recruitedAt===r.floor||slot<1||!Number.isInteger(slot)||slot>=partyLimit||(group.length<partyLimit&&slot!==group.length))throw new Error('호출 불가');
  const source=group.filter((_,i)=>i!==slot).find(f=>species(f.speciesId).links.some(l=>l.partner===id));
  if(!source)throw new Error('조그레스 대상이 파티에 남아야 합니다');
  const unit=fighter(id,Math.min(r.battle.levelCap,source.level),{hp:10,attack:10,defense:10,spAttack:10,spDefense:10,speed:10});
  unit.instance=100000+r.floor+100*(r.loop??0);unit.trait=traitFor(id);
  for(const key of group[slot]?.plugins??[])grant(r,key,1);
  r.battle.playerBench[slot-1]=unit;r.bits-=300;r.recruitedAt=r.floor;
}
export function setMove(r:Run,index:number,slot:number,id:number){
  const f=r.phase==='준비'?team(r)[index]!:target(r,index);
  const bank=learnedMoves(f),skill=bank.find(t=>t.id===id);
  if(!skill||!f.slots[slot]||f.slots.some(t=>t.id===id))throw new Error('기술 교체 불가');
  f.learned=bank;
  f.slots[slot]={...skill};
}
