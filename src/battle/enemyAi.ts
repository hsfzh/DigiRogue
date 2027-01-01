import {move} from '../content/catalog';
import {secondary,terrain,traps,walls,weather} from './effects';
import {has} from './power';
import {boost,stages} from './stages';
import type {Battle} from './turn';

// 공격 점수는 상대의 남은 HP 대비 예상 피해율이다. 변화기도 같은 단위로 비교한다.
export function statusBenefit(s:Battle,id:number,targeted:boolean){
  const {enemy:a,player:b}=s;
  if(targeted&&b.substitute&&!has(id,'소리')&&!has(id,'분신 무시'))return 0;
  if(id===86&&(b.type==='땅'||b.extraType==='땅'))return 0;
  const hp=a.hp/a.maxHp;
  if([105,135,156,208,234,235,236,303,355,456,659,666].includes(id)){
    if(a.effects.healBlock||hp>.65||id===156&&a.effects.awake)return 0;
    return Math.min(70,(1-hp)*90);
  }
  if(id===164||id===880)return !a.substitute&&hp>(id===164 ? .5 : .75)?25:0;
  if(id===187&&hp<=.5||id===775&&hp<=1/3)return 0;
  if(id===73)return b.effects.seed||b.type==='풀'?0:38;
  if(id===281)return b.status||b.effects.drowsy?0:42;
  if(id===694&&!['눈','싸라기눈'].includes(s.weather))return 0;
  const wall=walls[id],trap=traps[id];
  if(wall)return a.team[wall]?0:30;
  if(trap)return s.playerBench.some(f=>f.hp)&&!b.team[trap]?20:0;
  if(weather[id]){
    if(s.weather===weather[id])return 0;
    const type=weather[id]==='비'?'물':weather[id]==='쾌청'?'불꽃':weather[id]==='모래바람'?'바위':'얼음';
    return a.slots.some(t=>t.pp&&move(t.id).type===type&&move(t.id).category!=='변화')?28:0;
  }
  if(terrain[id])return s.terrain===terrain[id]?0:18;
  if([215,312,740].includes(id))return [a,...s.enemyBench].some(f=>f.hp&&f.status)?35:0;
  if(id===116)return a.effects.focus?0:22;
  // 실제 면역, 상태 이상, 능력 단계 제한을 복사본에서 판정한다.
  const user={...a,effects:{...a.effects}},target={...b,effects:{...b.effects}};
  const fixed=(n:number)=>Math.floor(n/2);
  if(!secondary(s,user,target,id,fixed))return 0;
  if(target.status&&!b.status)return target.status==='잠듦'?55:36;
  if(target.effects.confusion&&!b.effects.confusion)return 30;
  boost(id,user,target,s,fixed);
  let gain=0;
  for(const key of stages){
    const category=key==='attackStage'||key==='defenseStage'?'물리':
      key==='spAttackStage'||key==='spDefenseStage'?'특수':undefined;
    const attacks=(key==='defenseStage'||key==='spDefenseStage')?b:a;
    const relevant=!category||attacks.slots.some(t=>t.pp&&move(t.id).category===category);
    if(relevant)gain+=(user[key]-a[key])/(1+Math.max(0,a[key]));
    const other=attacks===a?b:a;
    if(!category||other.slots.some(t=>t.pp&&move(t.id).category===category))
      gain+=(b[key]-target[key])/(1+Math.max(0,-b[key]));
  }
  return Math.min(52,22*gain)*hp*(a.last===id ? .35 : 1);
}

// PokéRogue EnemyPokemon.getNextMove의 SMART_RANDOM / SMART 선택 방식.
// 전투 RNG는 소모하지 않아 같은 턴의 미리보기와 실제 선택이 일치한다.
export function chooseRanked(options:{id:number;value:number}[],s:Battle,smart:boolean){
  const ranked=options.sort((a,b)=>b.value-a.value);
  let seed=s.seed^Math.imul(s.turn,0x9e3779b9);
  for(let i=0;i<ranked.length-1;i++){
    const current=ranked[i]!,next=ranked[i+1]!;
    if(next.value<=0||current.value>100&&next.value<=100)return current.id;
    seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
    const roll=(seed>>>0)/4294967296;
    if(smart?roll>=Math.round(50*next.value/current.value)/100:roll<5/8)return current.id;
  }
  return ranked.at(-1)!.id;
}
