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
class Unavailable extends SaveError {}
type Snapshot={profile:Save;revision?:number;updated_at?:string;pending:boolean};


export function cloudFor(client:SupabaseClient,user:string):Cloud {
  const table=()=>client.from('digirogue_saves');
  return {
    async read(){
      const {data,error}=await table().select('profile,revision,updated_at').eq('user_id',user)
        .abortSignal(AbortSignal.timeout(6000)).maybeSingle();
      if(error&&!error.code)throw new Unavailable('서버에 연결할 수 없어.');
      if(error)throw new SaveError(error.code==='PGRST205'?'서버 저장 테이블이 준비되지 않았어.':'서버 기록을 불러올 수 없어.');
      return data as Row|null;
    },
    async write(profile,revision){
      const query=revision===undefined?table().insert({user_id:user,profile}):
        table().update({profile}).eq('user_id',user).eq('revision',revision);
      const {data,error}=await query.select('revision,updated_at')
        .abortSignal(AbortSignal.timeout(6000)).maybeSingle();
      if(error&&!error.code)throw new Unavailable('서버에 연결할 수 없어.');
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
  if(!raw||raw.version!==1||!Array.isArray(raw.unlocked)||[raw.run,raw.otherRun].some(r=>r&&!r.battle?.player))
    throw new SaveError('저장 데이터 형식을 확인할 수 없어.');
  return initialProfile(structuredClone(raw));
}

export class GameSaves {
  private snapshot?:Snapshot;
  private ready=false;
  private conflict?:Conflict;
  private fingerprint='';
  private syncing?:Promise<void>;
  offline=false;
  get pending(){return !!this.snapshot?.pending;}
  get lastSaved(){return this.snapshot?.updated_at;}
  constructor(private cloud:Cloud|null,private guest=readGuest,private marker?:Pick<Storage,'getItem'|'setItem'>,private key=''){}

  async preview(){
    return this.cloud?this.snapshot?.profile:this.guest();
  }

  private stored?:string|null;
  private assertCurrent(){
    if(this.marker?.getItem(this.slot)!==this.stored)
      throw new SaveError('다른 탭에서 기록을 변경했어. 최신 기록을 다시 불러와 줘.');
  }
  private get slot(){return this.key+'.profile';}
  private load(){
    const raw=this.stored=this.marker?.getItem(this.slot);
    if(!raw)return;
    const data:Snapshot=JSON.parse(raw);
    return {...data,profile:normalize(data.profile)};
  }
  private cache(profile:Save,row?:Partial<Pick<Row,'revision'|'updated_at'>>,pending=false){
    const data={profile:structuredClone(profile),revision:row?.revision,updated_at:row?.updated_at,pending};
    this.assertCurrent();
    if(this.marker){
      const raw=JSON.stringify(data);
      this.marker.setItem(this.slot,raw);
      this.stored=raw;
    }
    this.snapshot=data;
  }
  private unavailable(error:unknown){
    return error instanceof Unavailable||error instanceof TypeError||
      error instanceof DOMException&&['AbortError','TimeoutError'].includes(error.name);
  }
  async connect():Promise<Conflict|undefined>{
    this.ready=false;
    this.conflict=undefined;
    this.fingerprint='';
    if(!this.cloud){this.ready=true;return;}
    const cached=this.snapshot=this.load();
    let row:Row|null;
    try{
      if(globalThis.navigator?.onLine===false)throw new Unavailable('처음 로그인할 때는 인터넷 연결이 필요해.');
      row=await this.cloud.read();
      this.offline=false;
    }catch(error){
      if(!cached||!this.unavailable(error))throw error;
      this.offline=true;
      this.ready=true;
      return;
    }
    if(cached?.pending){
      if(row&&canonical(cached.profile)===canonical(row.profile)){
        this.cache(cached.profile,row);
      }else if(row&&row.revision!==cached.revision){
        return this.conflict={local:cached.profile,server:{...row,profile:normalize(row.profile)}};
      }else{
        await this.flush();
      }
      this.finish();
      return;
    }
    const guest=await this.guest();
    const local=guest===undefined?undefined:normalize(guest);
    const server=row?(local&&canonical(guest!)===canonical(row.profile)?local:normalize(row.profile)):undefined;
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
    const profile=server??cached?.profile??local??initialProfile();
    this.cache(profile,row??undefined,!row||canonical(row.profile)!==canonical(profile));
    if(this.pending)await this.flush();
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
    this.assertCurrent();
    const profile=choice==='local'?local:server.profile;
    this.cache(profile,await this.cloud.write(profile,server.revision));
    this.offline=false;
    this.finish();
  }
  async reset():Promise<void>{
    if(!this.ready)throw new SaveError('저장 기록을 먼저 선택해 줘.');
    if(!this.cloud)return resetProfile();
    // 서버 행을 유지해 다음 접속 때 비로그인 기록이 자동 업로드되지 않도록 한다.
    await this.syncing;
    if(this.pending||this.offline)throw new SaveError('동기화 후 초기화해 줘.');
    this.assertCurrent();
    const profile=initialProfile();
    this.cache(profile,await this.cloud.write(profile,this.snapshot?.revision));
  }
  async progress(save?:Save):Promise<Save>{
    if(!this.ready)throw new SaveError('저장 기록을 먼저 선택해 줘.');
    if(!this.cloud)return localProgress(save);
    await this.syncing;
    const current=this.snapshot!;
    if(!save)return structuredClone(current.profile);
    this.cache(save,current,true);
    await this.sync();
    return save;
  }
  sync():Promise<void>{
    if(!this.ready||!this.cloud)return Promise.resolve();
    return this.syncing??=this.flush().finally(()=>{this.syncing=undefined;});
  }
  private async flush(){
    const data=this.snapshot!;
    if(globalThis.navigator?.onLine===false){
      if(!this.marker)throw new SaveError('기기 저장 공간을 사용할 수 없어. 다시 연결해 줘.');
      this.offline=true;
      return;
    }
    if(!data.pending){this.offline=false;return;}
    this.assertCurrent();
    let result;
    try{
      result=await this.cloud!.write(data.profile,data.revision);
    }catch(error){
      if(!this.marker||!this.unavailable(error))throw error;
      this.offline=true;
      return;
    }
    this.offline=false;
    this.cache(data.profile,result);
  }
}
