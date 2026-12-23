import type { Save } from '../battle/tower';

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

export async function progress(save?:Save):Promise<Save> {
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('progress',save ? 'readwrite' : 'readonly');
    const store=tx.objectStore('progress');
    const request=save ? store.put(save,'profile') : store.get('profile');
    tx.oncomplete=()=>resolve(save ?? request.result ?? {version:1,unlocked:['agumon']});
    tx.onabort=()=>reject(tx.error);
  });
}
