import {move} from '../content/catalog';
import {advance,enter,roll,prepare,type Room,type Run} from './tower';
import {count,gear,gearPool,goods,grant,held,team,scanners} from './loot';

export const rooms:Record<number,Room[]>={
  3:['일반전','특별 상점','사건'],5:['일반전','엘리트'],7:['일반전','보물','침식된 방'],9:['안전 거점']
};
const trades=[
  ['전력 중계소',60,'PP 회복 셀'],['분실물 센터',60,'복구 키트'],['방치된 실험실',120,'진화 코어'],
  ['융합 연구소',200,'조그레스 칩'],['보안 단말',80,'좋은 패치'],['서버 복원',150,'고급 패치'],
  ['기술자 구조',100,'레벨업 데이터'],['야전 진료소',180,'완전 복구 디스크']
] as const;
const caches=[
  ['방전된 터널','속공'],['무너진 돔','완충재'],['고장 난 드론','정밀 조준'],['폐쇄 발전소','예비 전원'],
  ['침식된 회로','연쇄 회로'],['오염된 샘','약점 추적'],['폭주 실험체','가속 변환'],['안개 협곡','마무리']
] as const;
const contracts=[
  ['감시탑','충격파','터보'],['탈출 신호','긴급 전송','아머'],['동기화 오류','학습 플러그인','마인드'],
  ['의문의 증폭기','흡수','생명'],['생존 훈련','불굴','아머'],['정비 로봇','재생','배리어'],
  ['검은 거래','버서크','파워'],['중장갑 창고','관통','터보']
] as const;
export const events=[
  ['고장 난 단말기','40비트로 기본 스캐너 2개','30비트 받기'],
  ['길 잃은 동료','기본 패치 1개로 복구 키트 1개','선두 HP 20% 회복'],
  ['데이터 샘','전원 HP 20% 회복','PP 회복 셀 2개'],
  ['위험한 전송','선두 HP 25%로 희귀 장비 1개','60비트 받기'],
  ['연구원의 제안','80비트로 고급 장비 1개','고급 패치 1개'],
  ['낡은 창고','기본 패치 2개','최고 등급 스캐너 1개'],
  ...trades.map(([title,n,k],i)=>[title,n+'비트로 '+k, i%2?'선두 HP 35% 회복':'기본 스캐너 1개'] as const),
  ...caches.map(([title,k])=>[title,'선두 HP 20%로 '+k,'80비트 받기'] as const),
  ...contracts.map(([title,k,alt])=>[title,'진화 코어 1개로 '+k,alt+' 획득'] as const),
  ['빛나는 발자국','120비트로 다음 야생을 희귀 개체로','정밀 스캐너 1개'],
  ['잊힌 과수원','회복열매와 정화열매','힘의열매와 질풍열매'],
  ['저격수의 시험','선두 HP 25%로 급소렌즈','정밀 조준'],
  ['폐쇄된 훈련실','80비트로 연쇄 회로','연격밴드'],
  ['피뢰침 수리','진화 코어 1개로 방탄조끼와 방진망토','아머 1개'],
  ['동기화 장치','선두 HP 25%로 파티 PP 전부 회복','충전열매 2개']
] as const;
const draw=(r:Run,list:string[])=>list[Math.floor(roll(r.battle,list.length))]!;
export const loss=(r:Run,percent:number)=>Math.ceil(r.battle.player.maxHp*percent/100);
export function visit(r:Run,k:Room){
  if(r.phase!=='선택'||r.room==='사건'||!rooms[r.floor%10]?.includes(k))throw new Error('진입 불가');
  if(k==='침식된 방'){
    if(r.battle.player.hp<=loss(r,15))throw new Error('체력 부족');
    r.battle.player.hp-=loss(r,15);
  }
  r.room=k;
  if(k==='사건'){delete r.leadStages;r.event=Math.floor(roll(r.battle,events.length));return;}
  if(k==='보물'){
    const key=draw(r,gearPool(r,1));
    grant(r,key,1);r.bits+=100;r.summary='100비트 · '+key+' 획득';r.phase='거점';return;
  }
  if(k==='특별 상점'||k==='안전 거점'){
    r.phase='거점';prepare(r);
    r.special=['진화 코어',draw(r,gearPool(r,1)),draw(r,gearPool(r,2))];
    r.market={cards:[],rolls:0,stock:Object.fromEntries([...goods(r).filter(g=>g.min<=r.floor).map(g=>[g.name,g.stock]),...r.special.map(key=>[key,1])])};
    return;
  }
  enter(r);
}
export function leave(r:Run){
  if(r.phase!=='거점')throw new Error('거점 밖');
  delete r.market;delete r.special;
  r.phase='정비';advance(r);
}
export function rest(r:Run,index:number){
  if(r.phase!=='거점'||r.room!=='안전 거점'||r.rested)throw new Error('휴식 불가');
  const party=team(r),f=party[index];
  if(index===-1){
    for(const unit of party)if(unit.hp)unit.hp=Math.min(unit.maxHp,unit.hp+Math.ceil(unit.maxHp/2));
  }else if(f&&!f.hp){f.hp=f.maxHp;f.status=null;f.counter=0;}
  else throw new Error('복구 불가');
  r.rested=true;
}
export const specialPrice=(r:Run,i:number)=>Math.ceil([300,180,360][i]!*(10-count(r,'할인 프로그램'))/10);
export function specialBuy(r:Run,i:number){
  const key=r.special?.[i],price=specialPrice(r,i);
  if(r.phase!=='거점'||!key||!r.market?.stock[key]||r.bits<price)throw new Error('구매 불가');
  r.bits-=price;r.market.stock[key]=0;grant(r,key,1);
}
export function research(r:Run,key:string,result?:string){
  if(r.phase!=='거점'||r.room!=='안전 거점'||r.exchanged||r.bits<100||!count(r,key)||(!gear[key]&&!key.endsWith(' 코어')))throw new Error('교환 불가');
  if(!r.lab){
    const pool=gearPool(r,gear[key]?.[0]??2).filter(k=>k!==key);
    const choices:string[]=[];
    while(pool.length&&choices.length<2)choices.push(...pool.splice(Math.floor(roll(r.battle,pool.length)),1));
    if(!choices.length)throw new Error('교환 후보 없음');
    r.lab={key,choices};
  }
  if(result){
    if(r.lab.key!==key||!r.lab.choices.includes(result))throw new Error('교환 불가');
    grant(r,key,-1);grant(r,result,1);r.bits-=100;r.exchanged=true;
  }
}
const scanner=(r:Run)=>scanners[r.floor>=31?2:r.floor>=11?1:0];
export function eventEnabled(r:Run,i:number){
  if(i===2)return true;
  if(i!==0&&i!==1)return false;
  const n=r.event!;
  if(n>=30)return [
    [r.bits>=120&&!r.guaranteedRare,held(r,'정밀 스캐너')<9],
    [true,true],[r.battle.player.hp>loss(r,25),true],[r.bits>=80,true],[r.cores>0,true],[r.battle.player.hp>loss(r,25),true]
  ][n-30]?.[i]??false;
  if(n>=22)return i===1||r.cores>0;
  if(n>=14)return i===1||r.battle.player.hp>loss(r,20);
  if(n>=6){
    const [,price,key]=trades[n-6]!;
    return i===0?r.bits>=price&&held(r,key)<9:n%2===1||r.scans<9;
  }
  return [
    [r.bits>=40&&r.scans<=7,true],
    [r.patches>0&&held(r,'복구 키트')<9,true],
    [true,held(r,'PP 회복 셀')<=7],
    [r.battle.player.hp>loss(r,25),true],
    [r.bits>=80,held(r,'고급 패치')<9],
    [r.patches<=7,held(r,scanner(r))<9]
  ][r.event!]![i];
}
export function chooseEvent(r:Run,i:number){
  if(r.phase!=='선택'||r.room!=='사건'||!eventEnabled(r,i))throw new Error('선택 불가');
  const p=r.battle.player;
  const n=r.event!;
  if(i!==2&&n>=30){
    switch(n){
      case 30:if(i)grant(r,'정밀 스캐너',1);else{r.bits-=120;r.guaranteedRare=true;}break;
      case 31:for(const k of i?['힘의열매','질풍열매']:['회복열매','정화열매'])grant(r,k,1);break;
      case 32:if(!i)p.hp-=loss(r,25);grant(r,i?'정밀 조준':'급소렌즈',1);break;
      case 33:if(!i)r.bits-=80;grant(r,i?'연격밴드':'연쇄 회로',1);break;
      case 34:if(i)grant(r,'아머',1);else{r.cores--;grant(r,'방탄조끼',1);grant(r,'방진망토',1);}break;
      case 35:if(i)grant(r,'충전열매',2);else{
        p.hp-=loss(r,25);
        for(const f of team(r))for(const slot of f.slots)slot.pp=move(slot.id).pp;
      }break;
    }
  }else if(i!==2&&n>=22){
    const [,key,alt]=contracts[n-22]!;
    if(!i)r.cores--;
    grant(r,i?alt:key,1);
  }else if(i!==2&&n>=14){
    if(i)r.bits+=80;
    else {p.hp-=loss(r,20);grant(r,caches[n-14]![1],1);}
  }else if(i!==2&&n>=6){
    const [,price,key]=trades[n-6]!;
    if(!i){r.bits-=price;grant(r,key,1);}
    else if(n%2)p.hp=Math.min(p.maxHp,p.hp+Math.ceil(p.maxHp*.35));
    else r.scans++;
  }else if(i!==2)switch(r.event){
    case 0:if(!i){r.bits-=40;r.scans+=2;}else r.bits+=30;break;
    case 1:if(!i){r.patches--;grant(r,'복구 키트',1);}else p.hp=Math.min(p.maxHp,p.hp+Math.ceil(p.maxHp/5));break;
    case 2:if(!i){for(const f of team(r))if(f.hp)f.hp=Math.min(f.maxHp,f.hp+Math.ceil(f.maxHp/5));}else grant(r,'PP 회복 셀',2);break;
    case 3:if(!i){p.hp-=loss(r,25);grant(r,draw(r,gearPool(r,2)),1);}else r.bits+=60;break;
    case 4:if(!i){r.bits-=80;grant(r,draw(r,gearPool(r,1)),1);}else grant(r,'고급 패치',1);break;
    case 5:if(!i)r.patches+=2;else grant(r,scanner(r),1);break;
  }
  delete r.event;r.phase='정비';advance(r);
}
