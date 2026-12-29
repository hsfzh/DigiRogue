import { migrateStarters } from '../battle/individual';
import type { Save } from '../battle/tower';

// 무료 보상 확정 전에는 도전 상태를 처음 열린 보상 화면에 고정한다.
// 디지타마 뽑기와 연구는 공용 자원을 쓰므로 해당 기록만 별도로 반영한다.
export function profileToPersist(entry:Save|undefined,previous:Save,next:Save):Save|undefined {
  if(!entry||!next.run?.market||next.run.phase!=='정비')return next;
  if(next.tickets===previous.tickets&&next.fragments===previous.fragments)return;
  const {tickets,fragments,eggs,duplicates,research}=next;
  return {...entry,tickets,fragments,eggs,duplicates,research};
}

let database: Promise<IDBDatabase> | undefined;
async function open() {
  database ??= new Promise((resolve,reject) => {
    const request=indexedDB.open('digilog-tower',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('progress');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  return database;
}

export function initialProfile(profile:Save={version:1,unlocked:['agumon']}):Save {
  migrateStarters(profile);
  if(profile.starterTicketsGranted)return profile;
  return {...profile,tickets:(profile.tickets??0)+20,starterTicketsGranted:true};
}

export async function resetProfile():Promise<void> {
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('progress','readwrite');
    tx.objectStore('progress').delete('profile');
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error);
  });
}

export async function readGuest():Promise<Save|undefined>{
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('progress','readonly');
    const request=tx.objectStore('progress').get('profile');
    tx.oncomplete=()=>resolve(request.result);
    tx.onabort=()=>reject(tx.error);
  });
}

export async function localProgress(save?:Save):Promise<Save> {
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('progress','readwrite');
    const store=tx.objectStore('progress');
    let profile:Save;
    if(save){
      profile=save;
      store.put(save,'profile');
    }else{
      // 시작 보상 확인과 지급 기록을 같은 트랜잭션에서 처리한다.
      const request=store.get('profile');
      request.onsuccess=()=>{
        profile=initialProfile(request.result);
        store.put(profile,'profile');
      };
    }
    tx.oncomplete=()=>resolve(profile);
    tx.onabort=()=>reject(tx.error);
  });
}
