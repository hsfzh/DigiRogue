import type {SupabaseClient} from '@supabase/supabase-js';
import type {Save} from '../battle/tower';
import {initialProfile,readGuest,localProgress,resetProfile} from './runStore';

export type Row={profile:Save;revision:number;updated_at:string};
export type Conflict={local:Save;server:Row};
export interface Cloud {
  read():Promise<Row|null>;
  write(profile:Save,revision?:number):Promise<Pick<Row,'revision'|'updated_at'>>;
}

export class SaveError extends Error {}

export function cloudFor(client:SupabaseClient,user:string):Cloud {
  const table=()=>client.from('digirogue_saves');
  return {
    async read(){
      const {data,error}=await table().select('profile,revision,updated_at').eq('user_id',user).maybeSingle();
      if(error)throw new SaveError(error.code==='PGRST205'?'서버 저장 테이블이 준비되지 않았어.':'서버 기록을 불러올 수 없어.');
      return data as Row|null;
    },
    async write(profile,revision){
      const query=revision===undefined?table().insert({user_id:user,profile}):
        table().update({profile}).eq('user_id',user).eq('revision',revision);
      const {data,error}=await query.select('revision,updated_at').maybeSingle();
      if(error&&error.code!=='23505')throw new SaveError('서버 저장 실패 · 연결과 로그인 상태를 확인해 줘.');
      if(!data)throw new SaveError('다른 기기에서 저장했어. 최신 기록을 다시 불러와 줘.');
      return data;
    }
  };
}

// JSONB는 객체 키 순서를 바꿀 수 있다. 파티와 기술 배열의 순서는 보존한다.
export function canonical(profile:Save){
  return JSON.stringify(profile,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
}

function normalize(raw:Save):Save {
  if(!raw||raw.version!==1||!Array.isArray(raw.unlocked)||raw.run&&!raw.run.battle?.player)
    throw new SaveError('저장 데이터 형식을 확인할 수 없어.');
  return initialProfile(structuredClone(raw));
}

export class GameSaves {
  private revision?:number;
  private timestamp?:string;
  get lastSaved(){return this.timestamp;}
  private track(row:Pick<Row,'revision'|'updated_at'>){
    this.revision=row.revision;
    this.timestamp=row.updated_at;
  }
  private ready=false;
  private conflict?:Conflict;
  private fingerprint='';
  constructor(private cloud:Cloud|null,private guest=readGuest,private marker?:Storage,private key=''){}

  async connect():Promise<Conflict|undefined>{
    this.ready=false;
    this.conflict=undefined;
    if(!this.cloud){this.ready=true;return;}
    const [row,guest]=await Promise.all([this.cloud.read(),this.guest()]);
    const local=guest===undefined?undefined:normalize(guest);
    const server=row?(local&&canonical(guest!)===canonical(row.profile)?local:normalize(row.profile)):undefined;
    this.fingerprint='';
    let resolved=false;
    if(guest&&this.marker&&globalThis.crypto?.subtle){
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(guest)));
      this.fingerprint=Array.from(new Uint8Array(hash)).join('.');
      try{resolved=this.marker.getItem(this.key)===this.fingerprint;}catch{/* 저장소 제한 시 다시 비교 */}
    }
    if(row&&server&&local&&!resolved&&canonical(local)!==canonical(server)){
      this.conflict={local,server:{...row,profile:server}};
      return this.conflict;
    }
    if(row)this.track(row);
    if(!row)this.track(await this.cloud.write(local??initialProfile()));
    else if(server&&canonical(row.profile)!==canonical(server))this.track(await this.cloud.write(server,row.revision));
    this.finish();
  }
  private finish(){
    if(this.fingerprint)try{this.marker?.setItem(this.key,this.fingerprint);}catch{/* 새로고침 시 다시 비교 */}
    this.conflict=undefined;
    this.ready=true;
  }
  async select(choice:'local'|'server'){
    if(!this.cloud||!this.conflict)throw new SaveError('다시 로그인해 줘.');
    const {local,server}=this.conflict;
    this.track(await this.cloud.write(choice==='local'?local:server.profile,server.revision));
    this.finish();
  }
  async reset():Promise<void>{
    if(!this.ready)throw new SaveError('저장 기록을 먼저 선택해 줘.');
    if(!this.cloud)return resetProfile();
    // 서버 행을 유지해 다음 접속 때 비로그인 기록이 자동 업로드되지 않도록 한다.
    await this.progress(initialProfile());
  }
  async progress(save?:Save):Promise<Save>{
    if(!this.ready)throw new SaveError('저장 기록을 먼저 선택해 줘.');
    if(!this.cloud)return localProgress(save);
    if(save){
      if(this.revision===undefined)throw new SaveError('서버 기록을 다시 불러와 줘.');
      this.track(await this.cloud.write(save,this.revision));
      return save;
    }
    const latest=await this.cloud.read();
    if(!latest)throw new SaveError('저장 기록을 다시 확인해 줘.');
    this.track(latest);
    return normalize(latest.profile);
  }
}
