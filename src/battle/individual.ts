import type {Stats} from '../content/catalog';
import type {Save} from './tower';

export const axes=['hp','attack','defense','speed','spDefense','spAttack'] as const;
export const labels:Record<keyof Stats,string>={
  hp:'HP',attack:'공격',defense:'방어',speed:'스피드',spDefense:'특수방어',spAttack:'특수공격'
};
export const firstAgumon:Stats={hp:20,attack:20,defense:20,spAttack:20,spDefense:20,speed:20};

export function recordScan(save:Save,id:string,iv:Stats){
  const table=save.starterIV??={};
  const before=table[id]??(id==='agumon'?firstAgumon:undefined);
  const best={...iv};
  if(before)for(const key of axes)best[key]=Math.max(before[key],iv[key]);
  table[id]=best;
  return before;
}

export function registerStarter(save:Save,id:string){
  const table=save.starterIV??={};
  if(table[id])return;
  if(id==='agumon'){table[id]={...firstAgumon};return;}
  // 부화 해금 또는 개체값이 남아 있지 않은 구버전 기록에 한 번만 부여한다.
  const roll=()=>Math.floor(Math.random()*32);
  table[id]={hp:roll(),attack:roll(),defense:roll(),spAttack:roll(),spDefense:roll(),speed:roll()};
}

export function migrateStarters(save:Save){
  if(!save.starterIV && save.run){
    const {battle,candidate}=save.run;
    // 구버전에서 실제 스캔이 확인되는 개체만 복원한다.
    for(const unit of [battle.player,...battle.playerBench,candidate]){
      if(unit && unit.instance>0 && save.unlocked.includes(unit.speciesId) && unit.history?.length===1)
        recordScan(save,unit.speciesId,unit.iv);
    }
    if(save.run.scanned)recordScan(save,battle.enemy.speciesId,battle.enemy.iv);
  }
  for(const id of save.unlocked)registerStarter(save,id);
}
