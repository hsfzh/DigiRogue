import { setOfflineMode } from '../src/offline';
import {expect,it,vi} from 'vitest';
import {GameSaves,SaveError,type Row} from '../src/ui/cloudSaves';
import {initialProfile} from '../src/ui/runStore';
import type {Save} from '../src/battle/tower';

const profile=(tickets:number)=>({...initialProfile(),tickets});
function fixture(local?:Save,server?:Save){
  let row:Row|null=server?{profile:server,revision:3,updated_at:'2026-01-01T00:00:00Z'}:null;
  const read=vi.fn(async()=>row);
  const write=vi.fn(async(p:Save,rev?:number)=>{
    if(rev!==row?.revision)throw new SaveError('충돌');
    row={profile:p,revision:(rev??0)+1,updated_at:'2026-01-02T00:00:00Z'};
    return row;
  });
  const store=new GameSaves({read,write},async()=>local);
  return {store,read,write};
}

it('서버가 비어 있으면 기기 기록을 한 번만 등록한다',async()=>{
  const {store,write}=fixture(profile(7));
  await store.connect();
  expect((await store.progress()).tickets).toBe(7);
  await store.connect();
  expect(write).toHaveBeenCalledTimes(1);
});
it('양쪽에 기록이 없으면 시작 보상을 한 번만 지급한다',async()=>{
  const {store,write}=fixture();
  await store.connect();
  await store.connect();
  expect((await store.progress()).tickets).toBe(20);
  expect(write).toHaveBeenCalledTimes(1);
});
it('기기 기록이 없으면 서버를 읽고 이후 변경만 저장한다',async()=>{
  const {store,write}=fixture(undefined,profile(9));
  expect(await store.connect()).toBeUndefined();
  expect((await store.progress()).tickets).toBe(9);
  expect(store.lastSaved).toBe('2026-01-01T00:00:00Z');
  expect(write).not.toHaveBeenCalled();
  await store.progress(profile(8));
  expect(store.lastSaved).toBe('2026-01-02T00:00:00Z');
  await store.progress(profile(7));
  expect(write).toHaveBeenLastCalledWith(profile(7),4);
});
it('JSON 키 순서만 다르면 선택을 건너뛴다',async()=>{
  const a=profile(5);
  const {store,write}=fixture(a,{...{starterTicketsGranted:true},...a});
  expect(await store.connect()).toBeUndefined();
  expect(write).not.toHaveBeenCalled();
});
it.each(['local','server'] as const)('%s 선택 전에는 저장하지 않고 선택본으로 이어간다',async choice=>{
  const a=profile(5),b=profile(18);
  const {store,write}=fixture(a,b);
  expect(await store.connect()).toBeDefined();
  await expect(store.progress(a)).rejects.toThrow(SaveError);
  expect(write).not.toHaveBeenCalled();
  await store.select(choice);
  expect(write).toHaveBeenCalledWith(choice==='local'?a:b,3);
  expect(await store.progress()).toEqual(choice==='local'?a:b);
  expect(a.tickets).toBe(5);
});
it('다른 기기에서 변경한 기록은 이전 버전으로 덮지 않는다',async()=>{
  const {store,write,read}=fixture(undefined,profile(9));
  await store.connect();
  await write(profile(4),3);
  await expect(store.progress(profile(6))).rejects.toThrow(SaveError);
  expect((await read())?.profile.tickets).toBe(4);
});
it('조회 오류를 빈 서버로 간주하지 않는다',async()=>{
  const {store,read,write}=fixture(profile(7));
  read.mockRejectedValueOnce(new Error('network'));
  await expect(store.connect()).rejects.toThrow();
  await expect(store.progress(profile(2))).rejects.toThrow();
  expect(write).not.toHaveBeenCalled();
});

it('서버 초기화는 기기 기록을 남기고 계정만 신규 상태로 되돌린다',async()=>{
  const guest=profile(7);
  const {store,write}=fixture(guest,{...profile(49),best:80});
  await store.connect();
  await expect(store.reset()).rejects.toThrow(SaveError);
  await store.select('server');
  await store.reset();
  expect(write).toHaveBeenLastCalledWith(initialProfile(),4);
  expect(await store.progress()).toEqual(initialProfile());
  expect(guest).toEqual(profile(7));
});
it('초기화 확인 중 다른 기기에서 저장하면 초기화를 중단한다',async()=>{
  const {store,write,read}=fixture(undefined,profile(49));
  await store.connect();
  await write(profile(50),3);
  await expect(store.reset()).rejects.toThrow(SaveError);
  expect((await read())?.profile.tickets).toBe(50);
});

function device(){
  const cloud=fixture(undefined,profile(9));
  const files=new Map<string,string>();
  const storage={
    getItem:(key:string)=>files.get(key)??null,
    setItem:(key:string,value:string)=>files.set(key,value)
  };
  const open=(user='a')=>new GameSaves(cloud,async()=>undefined,storage,user);
  return {...cloud,open};
}

it('연결이 끊기면 계정별 기록을 읽고 재시작 후 마지막 변경만 동기화한다',async()=>{
  const {open,read,write}=device();
  const first=open();
  await first.connect();
  write.mockRejectedValueOnce(new TypeError('network'));
  await first.progress(profile(8));
  expect(first.pending).toBe(true);
  const offline=open();
  read.mockRejectedValueOnce(new TypeError('network'));
  await offline.connect();
  expect((await offline.progress()).tickets).toBe(8);
  write.mockRejectedValueOnce(new TypeError('network'));
  await offline.progress(profile(7));
  read.mockRejectedValueOnce(new TypeError('network'));
  await expect(open('b').connect()).rejects.toThrow();
  await offline.sync();
  expect(offline.pending).toBe(false);
  expect(write).toHaveBeenLastCalledWith(profile(7),3);
  expect((await read())?.profile.tickets).toBe(7);
});

it('오프라인 진행과 다른 기기 변경이 겹치면 선택 전 양쪽을 보존한다',async()=>{
  const {open,write,read}=device();
  const first=open();
  await first.connect();
  write.mockRejectedValueOnce(new TypeError('network'));
  await first.progress(profile(8));
  await write(profile(5),3);
  const next=open();
  const conflict=await next.connect();
  expect(conflict?.local.tickets).toBe(8);
  expect(conflict?.server.profile.tickets).toBe(5);
  expect(write).toHaveBeenCalledTimes(2);
  await next.select('local');
  expect((await read())?.profile.tickets).toBe(8);
});

it('저장 응답만 유실된 경우 다시 업로드하지 않는다',async()=>{
  const {open,write}=device();
  const first=open();
  await first.connect();
  write.mockRejectedValueOnce(new TypeError('network'));
  await first.progress(profile(8));
  await write(profile(8),3);
  const next=open();
  expect(await next.connect()).toBeUndefined();
  expect(next.pending).toBe(false);
  expect(write).toHaveBeenCalledTimes(2);
});

it('다른 탭의 미동기화 진행을 오래된 탭에서 덮어쓰지 않는다',async()=>{
  const {open,write}=device();
  const first=open(),second=open();
  await first.connect();
  await second.connect();
  write.mockRejectedValueOnce(new TypeError('network'));
  await first.progress(profile(8));
  await expect(second.progress(profile(7))).rejects.toThrow(SaveError);
  await first.sync();
  expect(write).toHaveBeenLastCalledWith(profile(8),3);
});

it('수동 오프라인 모드에서는 연결 중에도 기기에만 저장하고 해제 후 최신 기록을 동기화한다',async()=>{
  const {open,read,write}=device();
  const store=open();
  await store.connect();
  setOfflineMode(true);
  try {
    await store.progress(profile(8));
    await store.progress(profile(7));
    await store.sync();
    const cached=open();
    await cached.connect();
    expect((await cached.progress()).tickets).toBe(7);
    expect(read).toHaveBeenCalledTimes(1);
    expect(write).not.toHaveBeenCalled();
    expect(store.pending).toBe(true);
  } finally {
    setOfflineMode(false);
  }
  await store.connect();
  expect(write).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenCalledWith(profile(7),3);
  expect(store.pending).toBe(false);
});
