import {profileToPersist} from './runStore';
import { offlineMode, setOfflineMode } from '../offline';
import {rarity,ranks,rankColors,factionOf,factions} from '../content/rarity';
import {rareFrame} from '../content/rarePalette';
import {rivalOf,rivalName,rivalTeam} from '../battle/rivals';
import patchNotes from '../../패치노트.txt?raw';
import {version} from '../../package.json';
import {axes,labels} from '../battle/individual';
import {baseChart,ivChart} from './ivChart';
import {icons,defaultGear,defaultItem} from '../content/items';
import {dispenser,eggArt,reveal} from './eggDraw';
import {spriteUrl} from '../content/sprites';
import {canStudy,drawBatch,drawEgg,eggWins,exchange,points,researchCost,tiers,weights,weightTotal} from '../battle/eggs';
import {descriptions,traitFor,combos,activeCombos} from '../battle/traits';
import {burstLevel,options,evolve,preview,unlockRoutes,setMove} from '../battle/evolution';
import {areas,zone,regionOptions,regions,regionLegends} from '../battle/encounters';
import {crests,refreshCrests,claimEvolutionReward,evolutionRewards,partyLimit,gear,gearPool,learnedMoves} from '../battle/loot';
import {syncPartnerData,tactic,prepare,prepareGuardian,scannerProtected,levelStats,decideSkill,recordGrowth} from '../battle/tower';
import {rooms,loss,events,eventEnabled,chooseEvent,visit,rest,research,leave,specialPrice,specialBuy} from '../battle/rooms';
import {amount,migrateItems,buy,claim,count,equip,goods,grade,held,info,isGear,isScanner,items,rerollPrice,scanners,upgrades,usable,use} from '../battle/loot';
import {advance,refresh,escapeBattle} from '../battle/tower';
import { move, species } from '../content/catalog';
import { automaticAttack, canSwitch, type Action, type Battle } from '../battle/turn';
import {addStarter,cost,startingCost,starterDraft,starterBudget,endless,enter,activeMode,modeRun,selectMode,type GameMode, lead, members, recruit, starters, takeTurn,
  type Input, type Save } from '../battle/tower';
import type { Fighter } from '../battle/rules';
import { mountTraining, panel } from './training';
import {GameSaves,SaveError,type Conflict} from './cloudSaves';
import {enterMobileGame,gameUpdate,installDisplay,installGameBack} from './mobile';
import { mountAccount } from './account';
import '../styles/tower.css';

async function scanEffect(parent:HTMLElement,success:boolean,rate:number,refunded:boolean) {
  const frame=document.createElement('div');
  frame.className='scan-fx';
  frame.innerHTML='<i></i><b role="status">스캔 중</b>';
  parent.append(frame);
  const beam=frame.querySelector('i')!;
  try {
    await beam.animate([{top:'0%'},{top:'100%'},{top:'0%'}],{duration:850/rate,easing:'ease-in-out'}).finished;
    beam.remove();
    frame.classList.add(success?'hit':'miss');
    frame.querySelector('b')!.textContent=success?'스캔 성공':refunded?'스캔 실패 · 스캐너 반환':'스캔 실패';
    await frame.animate([{opacity:1},{opacity:1,offset:.8},{opacity:0}],{duration:650/rate}).finished;
  } finally { frame.remove(); }
}

function icon(k:string){
  const crest=crests.find(c=>c.name===k);
  if(crest)return `<img alt="" src="${import.meta.env.BASE_URL}icons/${crest.icon}.png">`;
  const name=icons[k]??(isGear(k)?defaultGear:defaultItem);
  return `<img alt="" src="${import.meta.env.BASE_URL}assets/reference/pokerogue-assets/images/items/${name}.png">`;
}

function art(id:string, locked=false,rare=false) {
  const url=spriteUrl(id,locked?'secret':'idle_01');
  return '<img '+(rare&&!locked?'data-rare="'+id+'" ':'')+'loading="lazy" alt="" draggable="false" src="'+url+'">';
}

function card(f:Fighter,index:number,caption:string,disabled=false) {
  return `<button class="party-card" data-slot="${index}" ${disabled ? 'disabled':''}>
    <small>${caption}</small><div class="portrait">${art(f.speciesId,false,f.rare)}</div>
    <b>${f.rare?'✦ ':''}${f.name}</b><span>Lv.${f.level} · ${f.attribute} · ${f.type}</span>
    <meter min="0" max="${f.maxHp}" value="${f.hp}"></meter>
    <span>HP ${f.hp}/${f.maxHp}${f.status?" · "+f.status:""}</span>${f.trait?'<small>'+f.trait+'</small>':''}</button>`;
}

export function mountTower(parent:HTMLElement, display:(b:Battle)=>Promise<void>,
    animate:(a:Action,rate:number,impact:(index?:number)=>void)=>Promise<void>,clearUnits:()=>void) {
  const sheet=document.createElement('div');
  sheet.className='tower';
  sheet.style.setProperty('--night',`url("${import.meta.env.BASE_URL}assets/backgrounds/night.png")`);
  parent.append(sheet);
  const controller=new AbortController();
  sheet.addEventListener('load',event=>{
    const img=event.target;
    if(!(img instanceof HTMLImageElement)||!img.hasAttribute('data-rare'))return;
    const id=img.dataset.rare!;
    img.removeAttribute('data-rare');
    img.src=rareFrame(img,id).toDataURL();
  },{capture:true,signal:controller.signal});
  installDisplay(controller.signal);
  const updateButton=gameUpdate(controller.signal);
  let storage:GameSaves|undefined;
  let signedIn=false;
  let nickname='';
  let connected=false;
  const progress=(profile?:Save)=>storage!.progress(profile);
  const account=mountAccount(controller.signal,(store,online,name)=>{
    nickname=name||'카카오 사용자';
    storage=store;
    signedIn=online;
    void synchronize();
  });
  async function reconnect(){
    if(offlineMode||!connected||!signedIn||!storage||busy)return;
    try{
      await storage.sync();
      titleState();
    }catch(err){
      if(!controller.signal.aborted&&!busy)saveFailure(err);
    }
  }
  window.addEventListener('online',reconnect,{signal:controller.signal});
  window.addEventListener('offline',()=>titleState(),{signal:controller.signal});
  const retrySync=window.setInterval(()=>{
    if(navigator.onLine&&storage?.offline)void reconnect();
  },30000);
  controller.signal.addEventListener('abort',()=>clearInterval(retrySync),{once:true});
  const modeNames={classic:'클래식 모드',endless:'무한 모드'};
  function titleState(){
    if(!sheet.classList.contains('title'))return;
    const modes=one('.game-modes');
    for(const button of modes.querySelectorAll('button'))button.disabled=!connected;
    if(connected)void storage!.preview().then(profile=>{
      if(!profile||!modes.isConnected)return;
      for(const mode of ['classic','endless'] as const){
        const run=modeRun(profile,mode);
        if(run)modes.querySelector('[data-mode="'+mode+'"] small')!.textContent=
          floorLabel(run)+'층 · '+(run.phase==='클리어'?'클리어':run.phase==='패배'?'도전 종료':'이어하기');
      }
    }).catch(()=>{/* 기록을 여는 시점에 저장 오류를 안내한다. */});
    const toggle=sheet.querySelector<HTMLButtonElement>('#offline-mode')!;
    toggle.disabled=!connected;
    toggle.textContent=offlineMode?'온라인 모드로 전환':'오프라인 모드로 플레이하기';
    toggle.dataset.active=String(offlineMode);
    account.inert=offlineMode;
    const summary=one('#account-summary');
    summary.hidden=!signedIn;
    if(signedIn){
      one('#nickname').textContent=nickname;
      const time=storage?.lastSaved;
      one('#last-saved').textContent=connected&&(offlineMode||storage?.offline||storage?.pending||!navigator.onLine)
        ?(storage?.pending?'기기 저장 · 동기화 대기 중':'오프라인 · 기기 저장')
        :connected&&time?'마지막 서버 저장 '+new Date(time).toLocaleString('ko-KR'):'서버 기록 확인 중';
    }
    const reset=sheet.querySelector<HTMLButtonElement>('#reset')!;
    reset.textContent=signedIn?'서버 데이터 초기화':'데이터 초기화';
    reset.disabled=!connected||offlineMode||signedIn&&(!navigator.onLine||!!storage?.offline||!!storage?.pending);
    one('#reset-status').textContent=offlineMode
      ?'오프라인 · 간편 연출 · 기기 저장'+(signedIn?' · 온라인 전환 시 동기화':'')
      :connected&&!signedIn?'비로그인 · 기기 저장':'';
    if(connected)focusMenu();
  }
  async function synchronize(){
    connected=false;
    titleState();
    try{
      const conflict=await storage!.connect();
      if(controller.signal.aborted)return;
      if(conflict)return compareSaves(conflict);
      connected=true;
      if(!sheet.classList.contains('title'))start();
      titleState();
    }catch(err){saveFailure(err);}
  }
  function saveFailure(err:unknown){
    connected=false;
    cleanup();
    show('<div class="box confirm"><h2>저장 연결 오류</h2><p role="alert"></p><div class="actions"><button id="retry">다시 불러오기</button></div></div>','dialog');
    one('[role=alert]').textContent=err instanceof SaveError?err.message:'기록을 저장하거나 불러오지 못했어. 연결을 확인해 줘.';
    one('.actions').append(account);
    on('#retry',()=>{start();void synchronize();});
  }
  function compareSaves({local,server}:Conflict){
    function summary(s:Save){
      const r=s.run;
      const stage=(['classic','endless'] as const).map(mode=>{
        const run=modeRun(s,mode);
        return (mode==='classic'?'클래식 ':'무한 ')+(run?Number(floorLabel(run))+'층':'—');
      }).join(' · ');
      return `<strong>${stage}</strong><span>최고 ${Number(s.best??0)}층 · 해금 ${s.unlocked.length}종</span>
        <span>클리어 ${s.clears?.length??0}회 · 뽑기권 ${Number(s.tickets??0)}장</span>
        <span>${r?'선봉 Lv.'+Number(r.battle.player.level)+' · '+Number(r.bits)+'비트':'파티 미편성'}</span>`;
    }
    show(`<div class="box save-choice"><h2>어느 기록으로 이어갈까?</h2>
      <p>선택한 기록으로 이 계정의 기기와 서버 기록을 맞춰. 비로그인 기록은 그대로 남아.</p>
      <div class="save-options"><button id="device-save"><b>기기 기록</b>${summary(local)}</button>
      <button id="server-save"><b>서버 기록</b>${summary(server.profile)}<small>${new Date(server.updated_at).toLocaleString('ko-KR')}</small></button></div>
      <div class="actions"></div></div>`,'dialog');
    one('.actions').append(account);
    const chooseSave=(source:'local'|'server')=>void guard(async()=>{
      try{
        await storage!.select(source);
        connected=true;
        start();
        one('#reset-status').textContent=(source==='local'?'기기':'서버')+' 기록 선택 완료 · 서버 저장';
      }catch(err){saveFailure(err);}
    });
    on('#device-save',()=>confirmChoice('서버 기록을 기기 기록으로 덮어쓸까?','덮어쓰기',()=>chooseSave('local'),()=>compareSaves({local,server})));
    on('#server-save',()=>chooseSave('server'));
  }
  let save:Save;
  let rewardEntry:Save|undefined;
  let clearBattle:(()=>void)|undefined;
  let busy=false;
  let modal=false;
  let selected='agumon';
  const draft=new Map<string,boolean>();
  const one=(q:string)=>sheet.querySelector<HTMLElement>(q)!;
  const on=(q:string,fn:()=>void)=>{one(q).onclick=fn;};
  function mobileScroll(tiles:HTMLElement){
    // 세로 기기에서 게임은 시계 방향으로 90도 회전한다.
    const horizontal=tiles.matches('.market-head span,.divider span');
    let drag:{x:number;y:number;start:number;axis?:'x'|'y'}|undefined;
    tiles.addEventListener('touchstart',e=>{
      const t=e.touches[0];
      drag=t && e.touches.length===1 && matchMedia('(orientation: portrait)').matches
        ? {x:t.clientX,y:t.clientY,start:horizontal?tiles.scrollLeft:tiles.scrollTop}:undefined;
    },{passive:true});
    tiles.addEventListener('touchmove',e=>{
      const t=e.touches[0];
      if(!drag || !t || e.touches.length!==1)return;
      const dx=t.clientX-drag.x,dy=drag.y-t.clientY;
      if(!drag.axis && Math.max(Math.abs(dx),Math.abs(dy))<6)return;
      drag.axis??=Math.abs(dx)>Math.abs(dy)?'x':'y';
      if(e.cancelable)e.preventDefault();
      if(horizontal)tiles.scrollLeft=drag.start+dy;
      else tiles.scrollTop=drag.start+(drag.axis==='x'?dx:dy);
    },{passive:false});
  }
  let rosterObserver:IntersectionObserver|undefined;
  function stopRoster(){
    rosterObserver?.disconnect();
    rosterObserver=undefined;
  }
  const trackBack=installGameBack(controller.signal,()=>{
    if(busy)return;
    if(!sheet.hidden){
      const cancel=sheet.querySelector<HTMLButtonElement>('#cancel:enabled');
      if(cancel){cancel.click();return;}
      if(sheet.querySelector('#continue')){start();return;}
      if(sheet.querySelector('#enter')){
        // 파티의 '다시 선택'은 현재 편성을 삭제하므로 시스템 뒤로가기로 실행하지 않는다.
        start();
        return;
      }
      const chart=sheet.querySelector<HTMLButtonElement>('.partner-head [aria-pressed=true]');
      if(chart){chart.click();return;}
      sheet.querySelector<HTMLButtonElement>('#back:enabled')?.click();
      return;
    }
    const moveBack=parent.querySelector('.move-tip:not([hidden])')?'#explain':'#return';
    const button=parent.querySelector<HTMLButtonElement>(moveBack);
    if(button){button.click();return;}
    if(clearBattle)confirmChoice('시작 화면으로 돌아갈까?<br>이 전투는 처음부터 다시 시작해.','돌아가기',start,close);
  });
  function show(html:string,kind='screen') {
    stopRoster();
    modal=kind==='dialog';
    trackBack(kind!=='title'&&connected);
    sheet.className='tower '+kind;
    sheet.hidden=false;
    sheet.innerHTML=html;
    sheet.querySelectorAll<HTMLElement>('.tiles,.station-body,.bag-grid,.growth-list,.learn-info,.market-head span,.divider span').forEach(mobileScroll);
    queueMicrotask(focusMenu);
  }
  function close() { stopRoster(); sheet.hidden=true; sheet.replaceChildren(); modal=false; }
  function cleanup() { clearBattle?.(); clearBattle=undefined; }
  function confirmChoice(text:string,ok:string,yes:()=>void,no:()=>void) {
    show(`<div class="box confirm"><h2>${text}</h2><div class="actions"><button id="cancel" autofocus>취소</button>
      <button class="go" id="accept">${ok}</button></div></div>`,'dialog');
    on('#cancel',no); on('#accept',yes);
  }

  async function guard(work:()=>Promise<void>) {
    if (busy || controller.signal.aborted) return;
    busy=true;
    sheet.inert=true;
    try { await work(); }
    catch (err) {
      if(signedIn){saveFailure(err);return;}
      console.error(err);
      cleanup();
      show('<div class="box confirm"><h2>저장 데이터 오류</h2><button id="retry">다시 시도</button></div>');
      on('#retry',start);
    } finally { busy=false; sheet.inert=false; focusMenu(); }
  }
  const floorLabel=(r:NonNullable<Save['run']>)=>r.floor+10*(r.loop??0);
  let announcedFloor=0;
  function start() {
    rewardEntry=undefined;
    announcedFloor=0;
    draft.clear();
    cleanup();
    filters.fill('');
    clearUnits();
    show(`<h1 class="game-logo" aria-label="디지로그">
      <svg viewBox="0 0 72 16" aria-hidden="true" fill="currentColor" shape-rendering="crispEdges">
        <path d="M0 1H10V4H3V11H10V14H0Z M12 0H15V16H12Z"/>
        <path transform="translate(18)" d="M0 1H11V4H7V7H8V8H9V9H10V10H11V14H10V13H9V12H8V11H7V10H6V9H5V10H4V11H3V12H2V13H1V14H0V10H1V9H2V8H3V7H4V4H0Z M13 0H16V16H13Z"/>
        <path transform="translate(37)" d="M1 0H15V6H4V7H15V10H10V13H16V16H0V13H7V10H1V4H12V3H1Z"/>
        <path transform="translate(56)" d="M1 1H15V11H12V4H1Z M0 13H16V16H0Z"/>
      </svg>
    </h1>
      <div class="game-modes" role="group" aria-label="모드 선택">
        <button id="start" data-mode="classic" autofocus>
          <svg aria-hidden="true" viewBox="0 0 20 20"><path fill="currentColor" fill-rule="evenodd" d="M2 2h4v3h2V2h4v3h2V2h4v6h-2v8h2v2H2v-2h2V8H2zM8 18h4v-6h-1v-1H9v1H8z"/></svg>
          <span>${modeNames.classic}<small>100층 도전</small></span>
        </button>
        <button id="start-endless" data-mode="endless">
          <svg aria-hidden="true" viewBox="0 0 24 20"><path d="M12 10 7 5H4L2 7v6l2 2h3L17 5h3l2 2v6l-2 2h-3z" fill="none" stroke="currentColor" stroke-width="3"/></svg>
          <span>${modeNames.endless}<small>100층 이후에도 계속</small></span>
        </button>
      </div>
      <div id="account-summary" hidden><b id="nickname"></b><span id="last-saved"></span></div>
      <div class="title-actions"><button id="offline-mode"></button><button id="reset">데이터 초기화</button></div>
      <button class="game-version" aria-label="${version} 패치 노트" title="패치 노트">${version}</button>
      <p id="reset-status" role="status"></p>`,'title');
    one('.title-actions').prepend(account);
    sheet.append(updateButton);
    titleState();
    on('#offline-mode',()=>{
      if(!connected||busy)return;
      setOfflineMode(!offlineMode);
      titleState();
      if(!offlineMode&&signedIn)void guard(synchronize);
    });
    on('.game-version',()=>{
      panelList('패치 노트','',start);
      const body=one('.station-body');
      body.tabIndex=0;
      for(const entry of patchNotes.split(/^\[/m).slice(1)){
        const [heading,...lines]=entry.trim().split(/\r?\n/);
        const section=document.createElement('section');
        section.className='release';
        const title=document.createElement('h3');
        title.textContent=heading!.replace(']','')+(body.childElementCount?'':' · 최신');
        const list=document.createElement('ul');
        for(const line of lines){
          if(!line.trim())continue;
          const item=document.createElement('li');
          item.textContent=line.replace(/^- /,'');
          list.append(item);
        }
        section.append(title,list);
        body.append(section);
      }
      body.focus();
    });
    on('#reset',()=>{
      if(!connected)return;
      const target=signedIn?'서버':'기기';
      const warning=signedIn?'이 계정의 두 모드와 수집 기록이 모든 기기에서 초기화돼.<br>비로그인 기록과 로그인 상태는 유지돼.':'이 브라우저의 비로그인 기록이 두 모드 모두 초기화돼.';
      show(`<div class="box confirm reset-confirm" role="alertdialog" aria-labelledby="reset-title" aria-describedby="reset-info">
        <h2 id="reset-title">${target} 데이터 초기화</h2>
        <p id="reset-info">${warning}<br>초기화한 기록은 복구할 수 없어.</p>
        <div class="actions"><button id="cancel" autofocus>취소</button><button id="erase" class="go">${target} 기록 초기화</button></div></div>`,'dialog');
      on('#cancel',start);
      on('#erase',()=>void guard(async()=>{
        await storage!.reset();
        selected='agumon';
        start();
        one('#reset-status').textContent=target+' 데이터 초기화 완료';
      }));
    });
    const openMode=(mode:GameMode)=>void guard(async()=>{
      if(!connected)return;
      void enterMobileGame();
      rewardEntry=undefined;
      save=await progress();
      selectMode(save,mode);
      if(save.run){
        const r=save.run;
        migrateItems(r);
        r.knownRoutes??=[...save.routes??[]];
        syncPartnerData(r);
        const end=zone(r.floor)*10;
        if(r.floor<end)prepareGuardian(r);
        if(r.phase==='정비'||r.phase==='거점')prepare(r);
      }
      if (!save.run) return pick();
      const run=save.run;
      if(run.phase==='클리어'&&mode==='classic')return render();
      if (run.phase==='패배') return result();
      show(`<div class="box confirm"><h2>${modeNames[mode]} · ${floorLabel(run)}층 · ${run.battle.player.name}</h2>
        <div class="actions"><button id="back">뒤로</button><button id="prefs">설정</button><button id="new">새 도전</button><button class="go" id="continue">이어하기</button></div></div>`);
      on('#back',start);
      on('#prefs',()=>settings(start));
      on('#continue',()=>void guard(render));
      on('#new',()=>confirmChoice(modeNames[mode]+'의 현재 도전을 포기할까?','새 도전',()=>void update(next=>{delete next.run;},pick),start));
    });
    on('#start',()=>openMode('classic'));
    on('#start-endless',()=>openMode('endless'));
  }
  async function update(change:(next:Save)=>void,then:()=>void|Promise<void>=render) {
    await guard(async()=>{
      const next=structuredClone(save);
      change(next);
      const r=next.run;
      if(r){
        if(r.phase==='선택'&&r.floor%10===9)visit(r,'안전 거점');
        if(r.phase==='정비'||r.phase==='거점')prepare(r);
        next.owned=[...new Set([...(next.owned??[]),...members(r.battle).map(f=>f.speciesId)])];
      }
      if(r && save.run && !save.run.growth && (r.phase==='정비'||r.phase==='거점') && save.run.phase===r.phase){
        const previous=members(save.run.battle);
        for(const f of members(r.battle)){
          const before=previous.find(p=>p.instance===f.instance);
          if(before)recordGrowth(r,before,f);
        }
      }
      const profile=profileToPersist(rewardEntry,save,next);
      if(profile)await progress(profile);
      if(profile===next)rewardEntry=undefined;
      save=next;
      if(r?.growth&&then!==render)return growthScreen(then);
      await then();
    });
  }
  function eggButton(){
    const hatch=save.run?.summary?.match(/부화　|연구 완료　/);
    return '<button id="eggs">디지타마 · '+(save.tickets??0)+'장'+(hatch?' !':'')+'</button>';
  }
  function nursery(back:()=>void,tab=0,notice=''){
    const waiting=save.eggs??[];
    const ids=save.unlocked.filter(id=>canStudy(save,id));
    const again=()=>nursery(back,tab);
    const tabs=['랜덤 뽑기','지정 연구','부화함 · '+waiting.length];
    const title='디지타마　·　뽑기권 '+(save.tickets??0)+'장　·　공용 조각 '+(save.fragments??0)+'개';
    const nav=`<div class="tabs hatch-tabs">${tabs.map((name,i)=>`<button aria-pressed="${i===tab}">${name}</button>`).join('')}</div>`;
    let body='';
    if(tab===0){
      body=`<div class="draw-room">${dispenser()}<div class="rates">
        <div class="egg-grid">${tiers.map((tier,i)=>`<div>${eggArt(i)}<b>${tier}</b><strong>${(weights[i]!*100/weightTotal).toFixed(2)}%</strong>
          <small>중복 ${save.duplicates?.[i]??0}/3</small></div>`).join('')}</div>
        <p>등급별 3회 중복 시 다음 신규 우선 · 같은 등급은 낮은 진화 단계 우선</p>
        <div class="tabs"><button id="random" ${save.tickets?'':'disabled'}>1회 뽑기 · 1장</button>
          <button id="ten" class="go" ${(save.tickets??0)>=10?'':'disabled'}>10연 뽑기 · 10장</button></div>
      </div></div>`;
    }else if(tab===1){
      body=`<p>1 기술 · 2 진화 공개 · 3 잠재 특성 · 4/6 비용 −1 · 5 최종 기술 · 초과 시 조각 +1</p>
        ${ids.map(id=>{
          const t=traitFor(id,true);
          return `<div class="research-row"><div><b>${species(id).name}　${points(save,id)}/6　·　${t}</b>
            <p>${descriptions[t]}</p></div>
            <button class="ticket" ${save.tickets?'':'disabled'}>1장 · 5승</button>
            <button class="shard" ${(save.fragments??0)>=3?'':'disabled'}>조각 3개 · 즉시</button></div>`;
        }).join('')||'<p>연구 대상 없음</p>'}`;
    }else{
      body=`<p>승리·스캔 5회로 부화 · 중복 부화 시 연구 +1 · 더 높은 개체값만 갱신</p>
        <div class="egg-grid">${waiting.map(e=>`<div>${eggArt(rarity(species(e.id)))}<b>${e.study?species(e.id).name+' 연구':tiers[rarity(species(e.id))]+' 알'}</b>
          <progress max="${eggWins}" value="${e.wins}"></progress>${eggWins-e.wins}승 남음</div>`).join('')}</div>
        <h3>최근 기록</h3><p>${save.hatches?.join('<br>')||'기록 없음'}</p>`;
    }
    panelList(title,nav+(notice?'<p class="egg-note" role="status">'+notice+'</p>':'')+body,back);
    when('.hatch-tabs button',i=>nursery(back,i));
    function study(id:string,swap=false){
      confirmChoice(species(id).name+' 연구 · '+(swap?'공용 조각 3개':'뽑기권 1장'),'사용',()=>{
        let message='';
        void update(next=>{message=swap?exchange(next,id):drawEgg(next,id);},()=>nursery(back,tab,message));
      },again);
    }
    when('.ticket',i=>study(ids[i]!));
    when('.shard',i=>study(ids[i]!,true));
    function random(count:1|10){
      confirmChoice('랜덤 뽑기 '+count+'회 · 뽑기권 '+count+'장','뽑기',()=>{
        let stages:number[]=[];
        void update(next=>{stages=drawBatch(next,count);},()=>{
          panelList('디지타마 '+count+'개 획득　·　남은 뽑기권 '+save.tickets+'장',reveal(stages),again,
            '<button id="skip">건너뛰기</button><button id="inbox">부화함</button>');
          const drawing=one('.drawing');
          const finish=()=>{drawing.classList.add('done');one('#skip').hidden=true;};
          on('#skip',finish);
          on('#inbox',()=>nursery(back,2));
          if(matchMedia('(prefers-reduced-motion: reduce)').matches)finish();
          else drawing.querySelector('.egg-prize:last-child')!.addEventListener('animationend',finish,{once:true});
        });
      },again);
    }
    if(tab===0){
      on('#random',()=>random(1));
      on('#ten',()=>random(10));
    }
  }
  function settings(back:()=>void){
    const opts={single:'터치 한 번으로 기술 사용',quick:'레벨업 수치 건너뛰기',repeat:'다음 턴 기술창 유지',skipBag:'장비 외 보상 수령 후 바로 이동'};
    const keys=Object.keys(opts) as (keyof typeof opts)[];
    panelList('플레이 설정',keys.map(k=>`<button class="setting">${opts[k]}　${save.settings?.[k]?'켜짐':'꺼짐'}</button>`).join(''),back);
    when('.setting',i=>void update(next=>{
      const prefs=next.settings??={};const k=keys[i]!;
      prefs[k]=!prefs[k];if(next.run)next.run.settings=prefs;
    },()=>settings(back)));
  }
  function rankTag(id:string){
    const rank=rarity(species(id));
    return `<span style="color:${rankColors[rank]}">${ranks[rank]}</span>`;
  }
  function collections(){
    const seen=new Set([...save.unlocked,...save.owned??[]].map(id=>species(id).name));
    const groups=Object.entries(factions).map(([group,names])=>
      `<h2>${group} · ${names.filter(n=>seen.has(n)).length}/${names.length}</h2>
       <p>${names.map(n=>(seen.has(n)?'◆ ':'◇ ')+n).join('　')}</p>`);
    panelList('세력 도감 · 수록 기본 형태',groups.join(''),dex);
  }
  function dex(){
    const f=species(selected),n=points(save,selected);
    panelList(f.name+' · 연구 '+n+'/6'+(save.badges?.includes(selected)?' ★':''),`
      <p>${rankTag(selected)} · ${factionOf.get(f.name)??stageLabels[f.stage]} · 종족값 ${Object.values(f.base).reduce((a,b)=>a+b,0)}</p>
      <p>${f.attribute} · ${f.type}　스캔 ${save.scannedCount?.[selected]??0}회 · 부화 ${save.hatched?.[selected]??0}회 · 클리어 문장 ${save.badges?.length??0}개</p>
      <p>최고 돌파 ${save.best??0}층 · 성장기 도전 ${save.challengeBest??0}층</p>
      <b>${traitFor(selected)} · ${descriptions[traitFor(selected)]}</b>
      <b>잠재 · ${traitFor(selected,true)} · ${descriptions[traitFor(selected,true)]}</b>
      <p>${f.links.map(l=>(save.routes?.includes(selected+'>'+l.id)?'★ ':'')+species(l.id).name+(l.partner?' + '+species(l.partner).name:'')).join(' · ')||'최종 형태'}</p>
      ${f.learn.map(t=>`<div>Lv.${t.level}　${move(t.id).name}　${move(t.id).type} · ${move(t.id).description}</div>`).join('')}`,pick,'<button id="groups">세력 도감</button>');
    on('#groups',collections);
  }
  const stageLabels=['성장기','성숙기','완전체','궁극체'];
  const fields=[
    ['진화단계',stageLabels],
    ['주 속성',[...new Set(starters.map(f=>f.attribute))].sort()],
    ['부속성',[...new Set(starters.map(f=>f.type))].sort()],
    ['희소성',ranks.slice(0,4)],
    ['해금 여부',['해금','잠금']],
  ] as const;
  const filters=fields.map(()=>'');
  function pick() {
    const view=sheet.querySelector('#iv[aria-pressed=true],#base-stats[aria-pressed=true]')?.id;
    const unlocked=new Set(save.unlocked);
    const list=starters.filter(f=>{
      const values=[stageLabels[f.stage],f.attribute,f.type,ranks[rarity(f)],unlocked.has(f.id)?'해금':'잠금'];
      return filters.every((filter,i)=>!filter||filter===values[i]);
    }).sort((a,b)=>Number(unlocked.has(b.id))-Number(unlocked.has(a.id))
      || Number(b.id==='agumon')-Number(a.id==='agumon'));
    const available=list.find(f=>unlocked.has(f.id));
    if(available&&!list.some(f=>f.id===selected&&unlocked.has(f.id)))selected=available.id;
    const controls=fields.map(([label,options],i)=>
      `<label>${label}<select aria-label="${label}"><option value="">전부</option>${options.map(value=>
        `<option ${filters[i]===value?'selected':''}>${value}</option>`).join('')}</select></label>`).join('');
    show(`<header class="partner-head"><button id="back">◀ 뒤로</button><h1><span id="budget" aria-live="polite"></span></h1><button id="dex">도감</button><button id="prefs">설정</button><button id="iv" aria-pressed="false" aria-controls="partner-info">C 개체값</button><button id="base-stats" aria-pressed="false" aria-controls="partner-info">V 종족값</button>${eggButton()}<span>해금 ${list.filter(f=>unlocked.has(f.id)).length} / ${list.length}</span></header>
      <div class="pick-wrap"><div class="roster box"><div class="partner-filters">${controls}</div><div class="tiles" tabindex="0" role="region" aria-label="시작 파트너 목록">${list.map(f=>{
        const locked=!unlocked.has(f.id);
        return `<button data-id="${f.id}" aria-label="${locked ? '잠김':f.name}" aria-current="${f.id===selected}" ${locked?'disabled':''}></button>`;
      }).join('')}</div><div class="draft-row"><div id="draft-slots"></div><button id="confirm-party" class="go"></button></div></div><div id="partner-info" class="bio box"></div></div>`);
    on('#back',save.run?party:start);
    on('#prefs',()=>settings(pick));
    on('#dex',dex);
    on('#eggs',()=>nursery(pick));
    sheet.querySelectorAll<HTMLSelectElement>('.partner-filters select').forEach((field,i)=>{
      field.onchange=()=>{
        filters[i]=field.value;
        pick();
        sheet.querySelectorAll<HTMLSelectElement>('.partner-filters select')[i]?.focus({preventScroll:true});
      };
    });
    if(!available){
      one('#iv').setAttribute('disabled','');
      one('#base-stats').setAttribute('disabled','');
      one('.bio').innerHTML=`<div class="empty-partner">${list.length?'잠긴 디지몬만 있어':'조건에 맞는 디지몬이 없어'}<button id="clear-filters">필터 초기화</button></div>`;
      on('#clear-filters',()=>{filters.fill('');pick();});
    }else if(view)one('#'+view).setAttribute('aria-pressed','true');
    const tiles=one('.tiles');
    // 버튼은 유지해 방향키 이동과 스크롤 높이를 보존한다. 그림은 표시 영역 주변만 만든다.
    rosterObserver=new IntersectionObserver((entries,observer)=>{
      if(observer!==rosterObserver)return;
      for(const entry of entries){
        const button=entry.target as HTMLButtonElement;
        if(!entry.isIntersecting){
          if(button.firstChild)button.replaceChildren();
        }else if(!button.firstChild){
          button.innerHTML=art(button.dataset.id!,button.disabled,save.rareScans?.includes(button.dataset.id!))+(button.disabled?'<i class="lock"></i>':'');
        }
      }
    },{root:tiles,rootMargin:'40% 40%'});
    for(const tile of Array.from(tiles.children))rosterObserver.observe(tile);
    tiles.querySelectorAll<HTMLButtonElement>('[data-id]:enabled').forEach(b=>{
      b.onfocus=()=>previewPartner(b);
      b.onclick=()=>{previewPartner(b);one('#pick').click();};
    });
    on('#confirm-party',()=> {
      if(!draft.size)return;
      const choices=[...draft];
      void update(next=>{
        const seed=crypto.getRandomValues(new Uint32Array(1))[0]!;
        for(const [id,latent] of choices)addStarter(next,id,latent,seed);
      });
    });
    refreshDraft();
    if(!available)return;
    details();
    one('.tiles [aria-current=true]').scrollIntoView({block:'nearest'});
  }

  function previewPartner(button:HTMLButtonElement){
    if(selected===button.dataset.id)return;
    one('.tiles [aria-current=true]').setAttribute('aria-current','false');
    selected=button.dataset.id!;
    button.setAttribute('aria-current','true');
    details();
  }

  function refreshDraft(){
    const {ids,used,remaining,blocked}=starterDraft(save,draft);
    one('#budget').innerHTML=`${modeNames[activeMode(save)]}<small>코스트 ${used}/${starterBudget} · 남은 ${remaining}</small>`;
    const confirm=one('#confirm-party') as HTMLButtonElement;
    confirm.disabled=!draft.size;
    confirm.textContent=`편성 완료 ${ids.length}/${partyLimit}`;
    one('#draft-slots').innerHTML=Array.from({length:partyLimit},(_,i)=>{
      const id=ids[i];
      if(!id)return '<span></span>';
      const removable=draft.has(id);
      return `<button data-remove="${id}" aria-label="${species(id).name} ${removable?'선택 해제':'편성 중'}" ${removable?'':'disabled'}>${art(id,false,save.rareScans?.includes(id))}${removable?'<b>×</b>':''}</button>`;
    }).join('');
    sheet.querySelectorAll<HTMLButtonElement>('[data-remove]:enabled').forEach(button=>button.onclick=()=>{
      draft.delete(button.dataset.remove!);
      refreshDraft();
      if(one('#pick'))details();
    });
    sheet.querySelectorAll<HTMLButtonElement>('.tiles button:enabled').forEach(button=>{
      const id=button.dataset.id!;
      button.dataset.cost=String(cost(save,id));
      button.setAttribute('aria-pressed',String(ids.includes(id)));
      button.setAttribute('aria-disabled',String(!!blocked(id)));
      button.setAttribute('aria-label',`${species(id).name} · 코스트 ${cost(save,id)} ${blocked(id)}`);
    });
  }

  function details(latent=draft.get(selected)??false) {
    const row=species(selected);
    const price=cost(save,selected);
    const disabled=starterDraft(save,draft).blocked(selected);
    const pickText=(disabled||(draft.has(selected)?'선택 해제':'파트너 추가'))+' · '+price+(save.badges?.includes(selected)?' ★ 회복열매':'');
    const trait=traitFor(selected,latent);
    const unlocked=points(save,selected)>=researchCost||save.rareScans?.includes(selected);
    const moves=row.learn.filter(m=>m.level<=5).slice(-4).map(m=>move(m.id));
    const links=row.links.filter(l=>!l.partner).map(l=>species(l.id).name);
    const iv=one('#iv'),base=one('#base-stats');
    const showBase=base.getAttribute('aria-pressed')==='true';
    const showChart=showBase||iv.getAttribute('aria-pressed')==='true';
    for(const button of [iv,base]){
      button.onclick=()=>{
        const enable=button.getAttribute('aria-pressed')!=='true';
        for(const tab of [iv,base])tab.setAttribute('aria-pressed',String(tab===button&&enable));
        details(latent);
      };
    }
    const bio=one('.bio');
    bio.classList.toggle('show-iv',showChart);
    bio.innerHTML=showChart?`
      <div class="iv-heading"><b>${row.name} · ${rankTag(row.id)}</b><span>${row.attribute} · ${row.type}　${showBase?'종족값 합계 '+axes.reduce((sum,k)=>sum+row.base[k],0):trait}</span></div>
      ${showBase?baseChart(row.base):ivChart(save.starterIV![selected]!)}
      <button class="go" id="pick" ${disabled?'disabled':''}>${pickText}</button>`:`<div class="summary"><div class="portrait">${art(row.id,false,save.rareScans?.includes(row.id))}</div>
      <div><h2>${save.rareScans?.includes(selected)?'✦ ':''}${row.name}</h2><span>${rankTag(row.id)} · ${stageLabels[row.stage]}<br>${row.attribute} · ${row.type}</span></div></div>
      <div class="routes" role="region" aria-label="기술과 특성, 진화 후보" tabindex="0">
      <div class="learn">${moves.map(m=>`<div><b>${m.name}</b><span>${m.type} · ${m.category}　${m.pp} PP</span></div>`).join('')}</div>
      <div class="trait-info"><button id="trait" ${unlocked?'':'disabled'}>${latent?'잠재':'기본'} · ${trait}　${unlocked?'전환 ↔':'잠재 '+points(save,selected)+'/3'}</button>
       <p>${descriptions[trait]}</p><strong>진화 후보</strong><p>${links.join(' · ') || '없음'}</p></div></div>
      <button class="go" id="pick" ${disabled?'disabled':''}>${pickText}</button>`;
    if(!showChart){
      // 상세 영역은 파트너 변경과 개체값 전환 때마다 새로 만들어진다.
      const routes=one('.routes');
      mobileScroll(routes);
      on('#trait',()=>{
        const offset=routes.scrollTop;
        if(draft.has(selected))draft.set(selected,!latent);
        details(!latent);
        one('.routes').scrollTop=offset;
      });
    }
    on('#pick',()=>{
      if(disabled)return;
      if(!draft.delete(selected))draft.set(selected,latent);
      refreshDraft();
      details(latent);
    });
  }

  function cards(mode:'교체'|'정비'|'영입') {
    const b=save.run!.battle;
    const items=members(b).map((f,i)=>card(f,i,
      !f.hp?'기절':mode==='영입'?'교체 대상':i===0?(mode==='교체'?'출전 중':'선발'):'대기 '+i,
      mode==='교체' ? !i || !canSwitch(b,i-1) : mode==='정비' && (!i || !f.hp)));
    while (items.length<partyLimit) items.push('<div class="empty">빈자리</div>');
    return '<div class="party-grid">'+items.join('')+'</div>';
  }
  function slots(fn:(n:number)=>void) {
    sheet.querySelectorAll<HTMLButtonElement>('[data-slot]:enabled').forEach(b=>b.onclick=()=>fn(Number(b.dataset.slot)));
  }
  function store(focus=0) {
    rewardEntry??=structuredClone(save);
    const r=save.run!, m=r.market!, shop=goods(r).filter(g=>g.min<=r.floor);
    refreshCrests(r);
    const entries=[...shop.map(g=>g.name),...m.cards.map(c=>c.name)];
    const price=rerollPrice(r);
    const ready=members(r.battle).some(f=>options(r,f).some(o=>!o.reason));
    const end=zone(r.floor)*10;
    const nextBoss=r.guardians?.[end];
    const rivals=rivalTeam(r.floor+1,rivalOf(r));
    const destination=r.floor%10===0?'지역 선택':rivals.length?'라이벌 · '+rivals.map(id=>species(id).name).join(' / ')+' · '+tactic(r.floor+1):rooms[(r.floor+1)%10]?((r.floor+1)%10===9?'안전 거점':'방 선택'):'전투';
    show(`<div class="market-head"><b>${floorLabel(r)}층 승리　+${r.reward}비트</b><span>경험치　${r.summary||'—'}　·　${r.loop?'레벨 제한 없음':'상한 Lv.'+r.battle.levelCap}</span><b>${r.bits}비트</b></div>
      <section class="shelf">${shop.map(g=>`<button class="offer">${icon(g.name)}<span>${g.name}</span><em>${m.stock[g.name]?g.price+'비트 · '+m.stock[g.name]+'개':'품절'}</em></button>`).join('')}</section>
      <div class="divider"><span>${nextBoss&&r.floor<end?end+10*(r.loop??0)+'층 '+species(nextBoss).name+'　·　':''}무료 보상 선택 · ${floorLabel(r)+1}층 ${destination}</span></div>
      <section class="shelf free">${m.cards.map(c=>`<button class="offer" data-grade="${c.rank}">${icon(c.name)}<span>${c.name==='비트'?c.qty+'비트':c.name+(c.qty>1?' ×'+c.qty:'')}</span><small>${grade[c.rank]}</small></button>`).join('')}</section>
      <div class="actions"><button id="roll" ${r.bits<price?'disabled':''}>재추첨　${price}비트</button>
      <button id="ev" class="${ready?'ready':''}">진화 · 기술${ready?' !':''}</button><button id="bag">도구 관리</button><button id="check">파티 확인</button>${eggButton()}</div>
      <div class="caption" aria-live="polite"></div>`,'market');
    const offers=Array.from(sheet.querySelectorAll<HTMLButtonElement>('.offer'));
    function highlight(i:number) {
      focus=i;
      offers.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
      const k=entries[i]!,g=shop[i];
      const limit=g?(!m.stock[k]?'품절':held(r,k)>=9?'보유 한도 도달':g.price>r.bits?'비트 부족':''):'';
      const stock=isGear(k)?comboHint(k):upgrades[k]?'파티 강화 · '+count(r,k)+' / '+upgrades[k]![1]+'단계':
        k==='비트'?r.bits+'비트 보유':'보유 '+amount(r,k)+'개';
      one('.caption').innerHTML=`<b>${g?'상점':'무료'}　${k}</b>　${info(k)}<p>${stock}${limit?' · '+limit:''}</p>`;
    }
    offers.forEach((b,i)=>{
      b.onfocus=b.onpointerenter=()=>highlight(i);
      b.onclick=()=>{
        highlight(i);
        const g=shop[i],k=entries[i]!;
        if(!g)return void update(next=>{
          const run=next.run!;claim(run,i-shop.length);
          if(run.settings?.skipBag&&!isGear(k)&&run.floor%10)advance(run);
        });
        if(!m.stock[k]||r.bits<g.price||held(r,k)>=9)return;
        confirmChoice(k+' · '+g.price+'비트<br><small>'+info(k)+'</small>','구매',
          ()=>void update(next=>buy(next.run!,k),()=>store(i)),()=>store(i));
      };
    });
    highlight(focus);
    on('#eggs',()=>nursery(()=>store(focus)));
    on('#ev',()=>evolution(()=>store(focus)));
    on('#roll',()=>void update(next=>refresh(next.run!),()=>store(shop.length)));
    on('#bag',()=>bag(()=>store(focus)));
    on('#check',()=>{show(`<div class="party box"><h2>선발 변경</h2>${cards('정비')}<button id="cancel">돌아가기</button></div>`,'dialog');on('#cancel',()=>store(focus));slots(i=>void update(next=>lead(next.run!,i-1),()=>store(focus)));});

    sheet.querySelectorAll<HTMLButtonElement>('.actions button').forEach(button=>{
      button.onfocus=()=>offers.forEach(b=>b.setAttribute('aria-pressed','false'));
    });
  }
  function bag(back:()=>void,afterReward=false){
    const r=save.run!;
    const keys=[...items(r),...new Set([...Object.keys(r.inventory??{}).filter(k=>isGear(k)&&count(r,k)),...members(r.battle).flatMap(f=>f.plugins??[])])];
    const acquired=afterReward?r.claimedItem:undefined;
    if(acquired && keys.includes(acquired))keys.unshift(...keys.splice(keys.indexOf(acquired),1));
    const buffs=Object.entries(r.inventory??{}).filter(([k,n])=>upgrades[k]&&n).map(([k,n])=>k+' ×'+n);
    function list(title:string,rows:string[],enabled:boolean[],pick:(i:number)=>void,cancel:()=>void,finish=false){
      show(`<div class="box bag"><div class="party-head"><h2>${title}</h2>${finish?'<button id="advance" class="go">다음 층 ▶</button>':'<button id="cancel">뒤로</button>'}</div><div class="bag-grid">${rows.map((row,i)=>`<button data-idx="${i}" ${enabled[i]?'':'disabled'}>${row}</button>`).join('')||'도구 없음'}</div></div>`,'dialog');
      on(finish?'#advance':'#cancel',cancel);
      sheet.querySelectorAll<HTMLButtonElement>('[data-idx]').forEach(b=>b.onclick=()=>pick(Number(b.dataset.idx)));
    }
    const home=()=>bag(back,afterReward);
    list(acquired?'도구 관리 · '+acquired+' 획득':'도구 관리',[
      ...keys.map(k=>icon(k)+k+' ×'+amount(r,k)+'<small>'+info(k)+(isGear(k)?'<br>'+comboHint(k):'')+'</small>'),
      '전설 코어 ×'+(r.legendaryCores??0)+' · 진화 코어 ×'+r.cores+' · 조그레스 칩 ×'+r.chips+' · 버스트 코어 ×'+(r.burstCores??0)+' · X항체 ×'+(r.xAntibodies??0),...crests.filter(c=>count(r,c.name)).map(c=>c.name+' ×'+count(r,c.name)),...buffs,
      ...teamBonuses(r.battle)
    ],keys.map(()=>true),i=>{
      const k=keys[i]!,gear=isGear(k);
      const party=members(r.battle);
      const action=(index:number,slot?:number)=>{
        void update(next=>gear?equip(next.run!,k,index):use(next.run!,k,index,slot),home);
      };
      const targets=()=>list(k,party.map(f=>f.name+'　HP '+f.hp+'/'+f.maxHp+(f.status?' · '+f.status:'')+(gear?'<small>'+(f.plugins?.includes(k)?'해제':'장착')+' · '+(f.plugins?.join(' / ')||'빈 슬롯')+'</small>':'')),
        party.map(f=>gear?!!f.plugins?.includes(k)||!!count(r,k):usable(r,k,f)),j=>{
          const f=party[j]!;
          if(k==='PP 회복 셀')list('회복할 기술',f.slots.map(t=>move(t.id).name+'　'+t.pp+'/'+move(t.id).pp),f.slots.map((_,n)=>usable(r,k,f,n)),n=>action(j,n),targets);
          else action(j);
        },home);
      targets();
    },back,afterReward);
  }

  function panelList(title:string,body:string,back?:()=>void,extra=''){
    show(`<div class="box station"><div class="party-head"><h2>${title}</h2>${extra}
      ${back?'<button id="cancel">뒤로</button>':''}</div><div class="station-body">${body}</div></div>`,'dialog');
    if(back)on('#cancel',back);
  }
  function when(selector:string,fn:(i:number)=>void){
    sheet.querySelectorAll<HTMLButtonElement>(selector).forEach((btn,i)=>btn.onclick=()=>fn(i));
  }
  function evolution(back:()=>void,index=0){
    const r=save.run!,party=members(r.battle),f=party[index]!;
    const rows=options(r,f),core=f.hp&&r.cores&&rows.some(o=>o.locked);
    const again=()=>evolution(back,members(save.run!.battle).findIndex(p=>p.instance===f.instance));
    const tabs=party.map((p,i)=>`<button class="member ${i===index?'go':''}">${p.name} · Lv.${p.level}</button>`).join('');
    const choices=rows.map(o=>`<button class="route" ${o.reason?'disabled':''}>
      <div class="portrait">${art(o.id,!!o.reason&&o.kind==='일반 진화',f.rare)}</div>
      <div><small>${rankTag(o.id)} · ${o.kind}${o.needsLegend?' · 전설 코어 1개':''}${o.kind==='X진화'?' · X항체 1개':''}${o.item&&o.kind!=='X진화'?' · '+o.item+' 1개 · Lv.'+burstLevel:''}${o.partner?' · Lv.'+o.level+' · 칩 또는 '+species(o.partner).name:''}</small>
      <b>${species(o.id).name}</b><span>${o.reason||'진화 가능 ▶'}</span></div></button>`).join('');
    panelList('진화 · 조그레스',`<div class="tabs">${tabs}</div>
      <div class="party-head"><span>${f.attribute} · ${f.type}　HP ${f.hp}/${f.maxHp}</span>
      <button id="edit">기술 교체</button><button id="core" ${core?'':'disabled'}>코어 사용 ×${r.cores}</button>
      <span>전설 ×${r.legendaryCores??0} · 칩 ×${r.chips} · 버스트 ×${r.burstCores??0} · X항체 ×${r.xAntibodies??0}</span></div>
      <div class="station-grid">${choices||(species(f.speciesId).stage>=3?'최종 형태':'진화 경로 없음')}</div>`,back);
    when('.member',i=>evolution(back,i));
    on('#core',()=>confirmChoice('일반 진화 후보 전체 개방 · 코어 1개','개방',
      ()=>void update(next=>unlockRoutes(next.run!,index),again),again));
    on('#edit',()=>editMoves(index,again));
    when('.route',i=>{
      const o=rows[i]!,unit=preview(f,o.id);
      const stats=([['최대 HP','maxHp'],['공격','attack'],['방어','defense'],['특수공격','spAttack'],['특수방어','spDefense'],['스피드','speed']] as const)
        .map(([name,key])=>`<span>${name}　${f[key]} → ${unit[key]}</span>`).join('');
      const learned=new Set(learnedMoves(f).map(t=>t.id));
      const skills=learnedMoves(unit).filter(t=>!learned.has(t.id)).map(t=>move(t.id).name);
      const links=species(o.id).links.map(l=>species(l.id).name);
      const payments=o.partner?[
        ...(r.chips>0?[{label:'조그레스 칩 1개 사용',partner:undefined}]:[]),
        ...o.partners.map(p=>({label:p.name+' Lv.'+p.level+' ('+(party.indexOf(p)?'대기 '+party.indexOf(p):'선발')+') 소모',partner:p.instance}))
      ]:[{label:o.kind+' 확정',partner:undefined}];
      panelList(o.kind+' 확인',`<div class="transform"><div class="portrait">${art(o.id,false,f.rare)}</div>
        <div><h2>${f.name} → ${unit.name} · ${rankTag(o.id)}</h2><p>${f.attribute} · ${f.type} → ${unit.attribute} · ${unit.type}　Lv.${f.level}</p></div></div>
        ${unit.trait?'<p>특성　'+f.trait+' → '+unit.trait+' · '+descriptions[unit.trait]+'</p>':''}
        <div class="stats">${stats}</div><p>추가 습득　${skills.join(' · ')||'없음'}</p>
        <p>다음 경로　${links.join(' · ')||'없음'}</p>
        ${o.needsLegend?'<p>전설 코어 1개 소모 · 이 경로는 다음부터 무료</p>':''}
        ${o.item?'<p>'+o.item+' 1개 소모 · 퇴화 불가</p>':''}
        ${o.partner&&o.partners.length?'<p>파트너를 소모하면 칩은 그대로 남고 장비는 가방으로 돌아갑니다.</p>':''}
        <div class="${o.partner&&payments.length>1?'station-grid':'tabs'}">${payments.map(p=>`<button class="go transform-ok">${p.label}</button>`).join('')}</div>`,again);
      when('.transform-ok',n=>void update(next=>evolve(next,index,o.id,payments[n]!.partner),again));
    });
  }
  function compareMoves(f:Fighter,slot:number,incoming:{id:number;pp:number},accept:()=>void,cancel:()=>void){
    const detail=(label:string,t:{id:number;pp:number})=>{
      const m=move(t.id);
      const effect=m.description.replace(/^\S+ (?:물리 공격|특수 공격|변화기)(?: · 위력 \d+)?(?: · 명중 \d+%)? — /,'');
      return `<section class="move-detail">
        <small>${label}</small><h3>${m.name}</h3><div>${m.type} · ${m.category}</div>
        <dl><div><dt>위력</dt><dd>${m.power>0?m.power:'—'}</dd></div>
          <div><dt>명중률</dt><dd>${m.accuracy<0?100:m.accuracy}</dd></div>
          <div><dt>PP</dt><dd>${t.pp}/${m.pp}</dd></div></dl>
        <p class="learn-info" tabindex="0">${effect}</p>
      </section>`;
    };
    show(`<div class="box growth compare-moves" role="dialog" aria-labelledby="compare-title">
      <h2 id="compare-title">${f.name} · 기술 교체</h2>
      <div class="move-pair">${detail('교체할 기술',f.slots[slot]!)}${detail('새 기술',incoming)}</div>
      <div class="actions"><button id="cancel">취소</button><button class="go" id="accept" autofocus>확인</button></div>
    </div>`,'dialog');
    on('#cancel',cancel);
    on('#accept',accept);
  }
  function editMoves(index:number,back:()=>void,slot=0){
    const r=save.run!,f=members(r.battle)[index]!;
    const available=learnedMoves(f).filter(t=>!f.slots.some(x=>x.id===t.id));
    panelList(f.name+' · 기술 교체',`
      <div class="tabs">${f.slots.map((t,i)=>`<button class="equipped ${i===slot?'go':''}">${move(t.id).name} · ${t.pp}PP</button>`).join('')}</div>
      <div class="station-grid">${available.map(t=>{
        const m=move(t.id);
        return `<button class="skill">${m.name}　${t.pp}/${m.pp} PP<small>${m.description}</small></button>`;
      }).join('')||'교체 기술 없음'}</div>`,back);
    when('.equipped',i=>editMoves(index,back,i));
    const again=()=>editMoves(index,back,slot);
    when('.skill',i=>compareMoves(f,slot,available[i]!,
      ()=>void update(next=>setMove(next.run!,index,slot,available[i]!.id),again),again));
  }
  function pickRegion(){
    const r=save.run!;
    const choices=regionOptions(r.battle.seed,r.region);
    panelList((floorLabel(r)+1)+'–'+(floorLabel(r)+10)+'층 · 지역 선택',`<div class="route-map">${choices.map(id=>{
      const area=regions[id]!;
      const legends=regionLegends(id,r.floor+1).map(key=>species(key).name);
      return `<button class="choose-area"><img alt="" src="${import.meta.env.BASE_URL}assets/reference/pokerogue-assets/images/arenas/${area.art}_bg.png"><b>${area.name}</b><small>${area.types.join(' · ')}</small>${legends.length?`<small style="color:#ffd362">전설 · ${legends.join(' · ')}</small>`:''}</button>`;
    }).join('')}</div>`,()=>bag(pickRegion,true));
    when('.choose-area',i=>void update(next=>advance(next.run!,choices[i])));
  }
  function teamBonuses(b:Battle){
    return members(b).flatMap(f=>activeCombos(f).map(c=>'◆ '+f.name+' · '+c.name+'<small>'+c.text+'</small>'));
  }
  function comboHint(k:string){
    const combo=combos.find(c=>c.pair.some(key=>key===k));
    return combo?'＋ '+combo.pair.find(key=>key!==k)+' → '+combo.name+' · '+combo.text:'장착 플러그인';
  }
  function chooseRoom(){
    const r=save.run!,end=zone(r.floor)*10;
    if(r.room==='사건'){
      const [title,a,b]=events[r.event!]!;
      panelList(floorLabel(r)+'층 · '+title,`<div class="station-grid">${[a,b,'떠나기'].map((k,i)=>`<button class="event" ${eventEnabled(r,i)?'':'disabled'}>${k}</button>`).join('')}</div>`);
      when('.event',i=>void update(next=>chooseEvent(next.run!,i)));
      return;
    }
    const list=rooms[r.floor%10]!;
    const notes:Record<string,string>={'일반전':'야생 디지몬과 전투','엘리트':'강한 상대 · 보상 등급 상승','특별 상점':'진화 코어와 플러그인 판매','사건':'두 가지 선택지','보물':'100비트와 고급 장비','침식된 방':'선두 HP 15% 소모 · 엘리트전과 희귀 장비'};
    panelList((regions[r.region??-1]?.name??areas[zone(r.floor)-1])+' · '+floorLabel(r)+'층',`<p>${end+10*(r.loop??0)}층 수호자　${species(r.guardians![end]!).name}　·　보유 ${r.bits}비트</p>
      <div class="tabs">${list.map(k=>`<button class="room" ${k==='침식된 방'&&r.battle.player.hp<=loss(r,15)?'disabled':''}>${k}<small>${notes[k]}</small></button>`).join('')}</div>`);
    when('.room',i=>void update(next=>visit(next.run!,list[i]!)));
  }
  function tacticText(floor:number){
    const k=tactic(floor);
    return k?k+' · '+info(k):'';
  }
  function station(){
    const r=save.run!,safe=r.room==='안전 거점',party=members(r.battle);
    if(r.room==='보물'){
      panelList(floorLabel(r)+'층 · 보물',`<p>${r.summary}</p><button id="leave">다음 층으로</button>`);
      on('#leave',()=>void update(next=>leave(next.run!)));return;
    }
    const stock=r.market!.stock;
    const shop=[...goods(r).filter(g=>g.min<=r.floor),...r.special!.map((name,i)=>({name,price:specialPrice(r,i)}))];
    const boss=r.guardians![r.floor+1];
    panelList(floorLabel(r)+'층 · '+r.room,`<div class="tabs">
      <button id="bag">도구 관리</button><button id="ev">진화 · 기술</button><button id="lineup">선발 변경</button>
      ${safe?`<button id="rest" ${r.rested?'disabled':''}>무료 휴식</button><button id="lab" ${r.exchanged||r.bits<100?'disabled':''}>연구소</button>`:''}</div>
      <p>${safe?'다음 수호자 · '+species(boss!).name+' '+tacticText(r.floor+1)+'　':''}특별 상점　${r.bits}비트</p>
      <div class="station-grid supplies">${shop.map(g=>`<button class="product" ${!stock[g.name]||r.bits<g.price||(!isGear(g.name)&&g.name!=='진화 코어'&&held(r,g.name)>=9)?'disabled':''}>
        ${icon(g.name)}${g.name} · ${g.price}비트 ×${stock[g.name]}<small>${info(g.name)}</small></button>`).join('')}</div>`,undefined,
      `<button class="go" id="leave">${floorLabel(r)+1}층 입장 ▶</button>`);
    on('#leave',()=>void update(next=>leave(next.run!)));
    on('#bag',()=>bag(station));on('#ev',()=>evolution(station));
    on('#lineup',()=>{panelList('선발 변경',cards('정비'),station);slots(i=>void update(next=>lead(next.run!,i-1)));});
    when('.product',i=>{
      const g=shop[i]!,special=r.special!.indexOf(g.name);
      confirmChoice(g.name+' · '+g.price+'비트','구매',()=>void update(next=>special<0?buy(next.run!,g.name):specialBuy(next.run!,special)),station);
    });
    if(!safe)return;
    on('#rest',()=>{
      panelList('무료 휴식 · 1회',`<button id="heal">생존자 전원 HP 50% 회복</button>
        <div class="tabs">${party.map(f=>`<button class="revive" ${f.hp?'disabled':''}>${f.name} 완전 복구</button>`).join('')}</div>`,station);
      on('#heal',()=>void update(next=>rest(next.run!,-1)));
      when('.revive',i=>void update(next=>rest(next.run!,i)));
    });
    on('#lab',lab);
  }
  function lab(){
    const r=save.run!,plan=r.lab;
    const keys=plan?.choices??Object.keys(r.inventory??{}).filter(k=>isGear(k)&&count(r,k)&&gearPool(r,gear[k]?.[0]??2).some(x=>x!==k));
    panelList('연구소 · 교환 100비트',`<p>${plan?plan.key+' 교환 후보': '첫 선택 시 교환 후보 고정'}</p>
      <div class="station-grid">${keys.map(k=>`<button class="swap">${k}<small>${info(k)}</small></button>`).join('')||'교환 장비 없음'}</div>`,station);
    when('.swap',i=>void update(next=>research(next.run!,plan?.key??keys[i]!,plan?keys[i]:undefined),plan?station:lab));
  }

  function party() {
    draft.clear();
    const r=save.run!;
    show(`<header><button id="back">◀ 다시 선택</button><h1>${modeNames[activeMode(save)]} · ${startingCost(save)}/${starterBudget}</h1><button id="challenge" ${members(r.battle).some(f=>species(f.speciesId).stage)?'disabled':''}>${r.rookie?'성장기 도전 · 진화 제한':'일반 도전'} ↔</button><span>${r.bits}비트</span></header>
      <div class="party box"><div class="party-head"><b>8층 라이벌 · ${rivalName(rivalOf(r))}　|　10층 ${species(r.guardians![10]!).name}</b><span>파티 ${members(r.battle).length} / ${partyLimit}</span></div>
      ${cards('정비')}
      <div class="actions"><button id="title">시작 화면</button><button id="add" ${members(r.battle).length>=partyLimit?'disabled':''}>+ 파트너</button>
      <button id="setup">편성 · 기술</button>
      <button id="bag">도구 관리</button>
      <button class="go" id="enter">1층 입장 ▶</button></div></div>`);
    on('#back',()=>void update(next=>{delete next.run;},pick));
    on('#title',start);
    on('#challenge',()=>void update(next=>{next.run!.rookie=!r.rookie;}));
    on('#add',()=>{
      selected=save.unlocked.find(id=>species(id).starter&&!members(r.battle).some(f=>f.speciesId===id)&&cost(save,id)+startingCost(save)<=starterBudget&&(!r.rookie||!species(id).stage))??selected;
      pick();
    });
    slots(i=>void update(next=>lead(next.run!,i-1)));
    on('#setup',()=>panelListSetup());
    function panelListSetup(){
      panelList('출발 준비',members(save.run!.battle).map((f,i)=>`<div class="tabs"><b>${f.name} · ${cost(save,f.speciesId)}</b><button class="configure">기술 교체</button><button class="drop" ${i?'':'disabled'}>제외</button></div>`).join(''),party);
      when('.configure',i=>editMoves(i,panelListSetup));
      when('.drop',i=>void update(next=>{next.run!.battle.playerBench.splice(i-1,1);}));
    }
    on('#bag',()=>bag(party));
    on('#enter',()=>void update(next=>{const r=next.run!;r.starter=r.battle.player.speciesId;enter(r);}));
  }

  function recruitment() {
    const r=save.run!, f=r.candidate!, size=members(r.battle).length;
    show(`<header><span>${floorLabel(r)}층</span><h1>스캔 성공</h1><span>파티 ${size} / ${partyLimit}</span></header>
      <div class="party box"><div class="party-head"><b>${f.name}　Lv.${f.level}　HP ${f.hp}/${f.maxHp}</b>
      <span>교체할 동료 선택</span></div>
      ${cards('영입')}
      <div class="actions"><button id="decline">영입 포기</button></div></div>`);
    const join=(i:number|null)=>void update(next=>recruit(next.run!,i));
    on('#decline',()=>confirmChoice(species(f.speciesId).starter?'영입 포기 · 스타팅 해금 유지':'영입 포기 · 스캔 기록 유지','포기',()=>join(null),recruitment));
    slots(i=>confirmChoice(members(r.battle)[i]!.name+' 방출 → '+f.name+' 영입','교체',()=>join(i),recruitment));
  }

  function result() {
    show(`<div class="box confirm"><h2>${floorLabel(save.run!)}층 · 도전 종료</h2>
      <button class="go" id="home">처음으로</button></div>`);
    on('#home',()=>void update(next=>{delete next.run;},start));
  }

  function battleItems(r:NonNullable<Save['run']>,player:Fighter){
    const buffs=Object.entries(r.inventory??{}).filter(([k,n])=>upgrades[k]&&n>0&&!(k==='백업 시스템'&&r.backupUsed));
    const worn=(player.plugins??[]).map(k=>[k,1] as [string,number]);
    let bar=parent.querySelector<HTMLButtonElement>('.battle-items');
    if(!bar){
      bar=document.createElement('button');
      bar.className='battle-items';
      bar.setAttribute('aria-label','파티 강화와 출전 장비');
      oneHud().append(bar);
    }
    const opponent=(r.battle.enemy.plugins??[]).map(k=>[k,1] as [string,number]);
    const lucky=members(r.battle).some(f=>f.rare);
    bar.hidden=!buffs.length&&!worn.length&&!opponent.length&&!lucky;
    const strip=(items:[string,number][],kind:string)=>items.length?
      '<span class="'+kind+'">'+items.map(([k,n])=>'<span title="'+k+'">'+icon(k)+(n>1?'<b>'+n+'</b>':'')+'</span>').join('')+'</span>':'';
    bar.innerHTML=strip(buffs,'party-items')+strip(worn,'worn-items')+
      (lucky?'<span class="luck-star">✦</span>':'')+
      (opponent.length?'<span class="enemy-gear">상대 '+icon(opponent[0]![0])+'</span>':'');
    bar.classList.toggle('dense',buffs.length+worn.length>13);
    const columns=Math.ceil(buffs.length/2)+Math.ceil(worn.length/2);
    bar.style.setProperty('--item-width',Math.min(3.5,(opponent.length?56:63)/Math.max(columns,1))+'cqw');
    bar.onclick=()=>{
      if(busy||modal)return;
      const list=(rows:[string,number][])=>'<div class="station-grid item-list">'+rows.map(([k,n])=>
        '<div>'+icon(k)+k+(n>1?' ×'+n:'')+'<small>'+info(k)+'</small></div>').join('')+'</div>';
      panelList('파티 강화',(lucky?'<p>✦ 희귀 동료 · 보상 등급 상승 기회 8%</p>':'')+
        (opponent.length?'<h2>상대 · '+r.battle.enemy.name+'</h2>'+list(opponent):'')+list(buffs)+'<h2>'+player.name+' · 장착 장비</h2>'+list(worn)+activeCombos(player).map(c=>'<p>◆ '+c.name+' · '+c.text+'</p>').join(''),close);
    };
  }
  function oneHud(){return parent.querySelector<HTMLElement>('.hud')!;}
  function menu(kind:'교체'|'스캔'|'도망') {
    const r=save.run!, b=r.battle;
    if(kind==='도망'){
      confirmChoice('도망 · 경험치 및 보상 없음','도망',()=>void update(next=>{escapeBattle(next.run!);advance(next.run!);}),close);
      return;
    }
    if (kind==='스캔') {
      const available=scanners.filter(k=>amount(r,k));
      const protection=scannerProtected(r)?' · 실패 시 반환':'';
      show(`<div class="box confirm"><h2>${rankTag(b.enemy.speciesId)} · ${b.enemy.name} 스캔${protection}</h2>${available.map((k,i)=>`<button id="scanner${i}">${k} ×${amount(r,k)}</button>`).join('')}<button id="cancel">취소</button></div>`,'dialog');
      available.forEach((k,i)=>on('#scanner'+i,()=>void choose({scanner:k})));
      on('#cancel',close);return;
    }
    const forced=!b.player.hp||!!b.pivot;
    const possible=b.playerBench.some((_,i)=>canSwitch(b,i));
    show(`<div class="party box"><div class="party-head"><b>${b.pivot?move(b.pivot.moveId).name+' · 교대할 디지몬 선택':forced?'다음 출전자 선택':'파티 교체'}</b>
      ${forced?'':'<button id="cancel">닫기</button>'}</div>${cards('교체')}
      <p>${forced?'교체 턴 소모 없음':possible?'교체 시 1턴 소모':'교체 불가'}</p></div>`,'dialog');
    if (!forced) on('#cancel',close);
    slots(i=>void choose({switchTo:i-1}));
  }

  async function choose(input:Input) {
    await guard(() => playTurn(input));
  }

  async function playTurn(input: Input): Promise<void> {
    const protectedScan=scannerProtected(save.run!);
    const lastPhase=save.run!.phaseNumber??1;
    const previous=save.run!.battle;
    const next=structuredClone(save);
    const actions=takeTurn(next,input);
    const r=next.run!;
    // 진행 중에는 진입 시점의 저장본을 그대로 둔다. 결과와 보상은 함께 확정한다.
    save=r.phase==='전투'?next:await progress(next);
    close();
    const hud=oneHud();
    hud.inert=true;
    parent.querySelector<HTMLElement>('.commands')!.inert=true;
    const paint=(player:Fighter,enemy:Fighter)=>{
      battleItems(r,player);
      hud.querySelector('.player')!.innerHTML=panel(player,true);
      hud.querySelector('.enemy')!.innerHTML=panel(enemy,false,r.floor);
      hud.querySelector<HTMLElement>('#factor')!.hidden=true;
    };
    if (input==='scan'||typeof input==='object'&&'scanner' in input) {
      await scanEffect(parent,r.scanned,r.rate ?? 1,protectedScan&&!r.scanned);
      if (controller.signal.aborted) return;
    }
    if (typeof input==='object'&&'switchTo' in input) {
      const incoming=previous.playerBench[input.switchTo]!;
      await display({...previous,player:incoming});
      paint(incoming,previous.enemy);
      await new Promise<void>(resolve=>window.setTimeout(resolve,220/(r.rate ?? 1)));
    }
    let before=typeof input==='object'&&'switchTo' in input
      ?{...previous,player:previous.playerBench[input.switchTo]!}:previous;
    for (const a of actions) {
      if (controller.signal.aborted) return;
      await animate(a,r.rate ?? 1,(index=0)=>{
        const strike=a.strikes?.[index];
        const target=a.side==='player'?'enemy':'player';
        const last=!strike||index===a.strikes!.length-1;
        const frame=last?a:{...before,[target]:{...before[target],hp:strike.hp}};
        paint(frame.player,frame.enemy);
        for(const side of ['player','enemy'] as const){
          const hit=side===target?strike:undefined;
          if(!hit&&!last)continue;
          const delta=hit?-hit.damage:a[side].hp-before[side].hp;
          if(!hit&&(!delta||a[side].instance!==before[side].instance))continue;
          const critical=hit?.critical??a.critical;
          const label=document.createElement('span');
          label.className='accuracy-miss over-'+side;
          label.style.color=delta>0?'#92ffa6':critical?'#ffd766':'#fff';
          if(hit)parent.querySelector('.strike.over-'+side)?.remove();
          if(hit)label.classList.add('strike');
          label.textContent=(hit?(index+1)+'타 '+(hit.shield?'분신 ':''):'')+(delta>0?'+':critical?'급소! ':'')+delta;
          parent.append(label);
          label.animate([{transform:'translate(-50%,0)'},{transform:'translate(-50%,-110%)',opacity:0}],{duration:Math.max(360,750/(r.rate??1))}).finished.then(()=>label.remove());
        }
      });
      before={...before,player:a.player,enemy:a.enemy};
    }
    if(r.phase==='전투'&&r.battle.enemy.boss&&(r.phaseNumber??1)>lastPhase){
      const label=document.createElement('div');
      label.className='accuracy-miss over-enemy';
      label.textContent=r.phaseNumber===2?'2단계':'3단계 · 방어 ↓';
      parent.append(label);await new Promise(resolve=>setTimeout(resolve,700));label.remove();
    }
    await render();

  }
  function growthScreen(done:()=>void|Promise<void>=render){
    const r=save.run!,growth=r.growth!;
    const party=members(r.battle);
    if(!growth.reviewed&&r.settings?.quick){
      if(growth.pending.length)growth.reviewed=true;
      else {delete r.growth;return done();}
    }
    if(!growth.reviewed){
      const rows=growth.rows.map(row=>{
        const unit=party.find(f=>f.instance===row.instance);
        if(!unit)return '';
        const now=levelStats(unit);
        const stats=axes.map(k=>{
          const gain=now[k]-row.before[k];
          return `<div><strong>${now[k]}</strong><em>${gain>0?'+'+gain:'—'}</em></div>`;
        }).join('');
        const added=row.added.map(id=>move(id).name).join(' · ');
        return `<div class="gain-row"><div class="gain-name"><div class="portrait">${art(unit.speciesId,false,unit.rare)}</div>
          <div>${unit.name}<small>Lv.${row.from} → ${unit.level}</small></div></div>${stats}</div>
          ${added?'<p>새 기술　'+added+'</p>':''}`;
      }).join('');
      show(`<div class="box growth"><div class="party-head"><h2>${floorLabel(r)}층　레벨 업!</h2>
        <button id="growth-next" class="go" autofocus>${growth.pending.length?'기술 확인 · '+growth.pending.length:'계속'} ▶</button></div>
        <div class="gain-row headings"><b>파티</b>${axes.map(k=>'<b>'+labels[k]+'</b>').join('')}</div>
        <div class="growth-list">${rows}</div></div>`,'dialog');
      on('#growth-next',()=>void update(next=>{
        const run=next.run!;
        if(run.growth!.pending.length)run.growth!.reviewed=true;
        else delete run.growth;
      },done));
      return;
    }
    const entry=growth.pending[0]!;
    const f=party.find(unit=>unit.instance===entry.instance)!;
    const skill=move(entry.id);
    const summary=(id:number,pp:number)=>{
      const m=move(id);
      return `<b>${m.name}</b><small>${m.type} · ${m.category}　PP ${pp}/${m.pp}</small>
        <small>위력 ${m.power>0?m.power:'—'}　명중 ${m.accuracy<0?100:m.accuracy}</small>`;
    };
    show(`<div class="box growth learn-box"><div class="party-head"><h2>${f.name}　Lv.${f.level} · 새 기술</h2>
      <div class="actions">${growth.pending.length>1?'<button id="skip-all">모두 유지</button>':''}<button id="skip-move" autofocus>기존 기술 유지</button></div></div>
      <div class="learn-pick"><div class="learn-info">${summary(entry.id,skill.pp)}<p>${skill.description}</p></div>
      <div class="learn-slots">${f.slots.map(t=>'<button class="swap-move">'+summary(t.id,t.pp)+'</button>').join('')}</div></div>
      <p>교체할 기술 선택　·　남은 기술 ${growth.pending.length}개</p></div>`,'dialog');
    if(growth.pending.length>1)on('#skip-all',()=>confirmChoice('남은 '+growth.pending.length+'개 기술 모두 보류','유지',()=>void update(next=>{delete next.run!.growth;},done),()=>growthScreen(done)));
    on('#skip-move',()=>void update(next=>decideSkill(next.run!),done));
    when('.swap-move',slot=>compareMoves(f,slot,{id:entry.id,pp:skill.pp},
      ()=>void update(next=>decideSkill(next.run!,slot),done),()=>growthScreen(done)));
  }

  async function announceEncounter(r:NonNullable<Save['run']>){
    const floor=floorLabel(r);
    const foe=r.battle.enemy;
    const rank=rarity(species(foe.speciesId));
    if((!r.rival?.length&&(foe.boss||rank<3))||r.battle.turn!==1||announcedFloor===floor)return;
    announcedFloor=floor;
    const banner=document.createElement('button');
    banner.className='rival-entry';
    banner.type='button';
    banner.innerHTML=r.rival?.length?`<span class="rival-band">
      <span class="rival-title"><small>${floor}층　/　${rivalName(rivalOf(r))}</small><strong>라이벌전</strong></span>
      <span class="rival-versus">VS</span>
      <span class="rival-lineup">${r.rival.map(id=>art(id)).join('')}</span>
    </span>`:`<span class="rival-band legend-band">
      <span class="rival-title"><small>${floor}층 · ${factionOf.get(foe.name)??'특수 데이터'} · ${ranks[rank]} 출현</small>
      <strong>${foe.rare?'✦ ':''}${foe.name}</strong></span>
      <span class="rival-lineup">${art(foe.speciesId,false,foe.rare)}</span>
    </span>`;
    parent.append(banner);
    await new Promise<void>(resolve=>{
      const done=()=>{
        clearTimeout(timer);
        controller.signal.removeEventListener('abort',done);
        banner.remove();
        resolve();
      };
      const timer=window.setTimeout(done,Math.max(950,1800/(r.rate??1)));
      banner.onclick=done;
      controller.signal.addEventListener('abort',done,{once:true});
    });
  }
  async function render() {
    cleanup();
    const r=save.run!;
    if(r.scanReport){
      const {before}=r.scanReport;
      const f=r.battle.enemy;
      const best=save.starterIV![f.speciesId]!;
      const changed=axes.filter(k=>before && best[k]>before[k]);
      const updates=before?changed.map(k=>labels[k]+' '+before[k]+' → '+best[k]).join('<br>')||'변동 없음':'신규 등록';
      show(`<div class="box iv-panel">${ivChart(f.iv)}
        <div class="iv-info"><h2>${f.rare?'✦ 희귀 개체 스캔':'스캔 성공'}</h2><b>${f.name} · Lv.${f.level}</b>
        ${f.rare?'<p>잠재 · '+f.trait+'　보상 승급 기회 8%</p>':''}<strong>${species(f.speciesId).starter?'스타팅 기록':'개체값 기록 · 스타팅 제외'}</strong><p>${updates}</p>
        <button id="cancel" class="go" autofocus>${r.phase==='영입'?'영입 선택':'확인'}</button></div></div>`,'dialog');
      on('#cancel',()=>void update(next=>{delete next.run!.scanReport;}));
      return;
    }
    if (r.phase==='영입') {
      const size=members(r.battle).length;
      if (size>=partyLimit) return recruitment();
      // 이전 버전에서 합류를 기다리던 저장 기록
      const next=structuredClone(save);
      recruit(next.run!,size);
      save=await progress(next);
      return render();
    }
    if(r.growth)return growthScreen();
    if(r.phase==='선택')return chooseRoom();
    if(r.phase==='거점')return station();
    if(r.phase==='클리어'){
      const infinite=activeMode(save)==='endless';
      const first=species(r.starter??r.battle.player.history?.[0]??r.battle.player.speciesId);
      panelList(floorLabel(r)+'층 클리어',`<p>${species(r.battle.enemy.speciesId).name} 격파　·　출발 ${first.name}　·　${r.bits}비트　·　누적 ${save.clears?.length??0}회</p>
        ${r.summary?.match(/뽑기권 [+]\d+/)?.[0]??''}
        ${r.newBadges?.length?`<b>첫 클리어 ★ ${r.newBadges.map(id=>species(id).name).join(' · ')}</b>`:''}
        ${cards('정비')}`,undefined,eggButton()+(infinite?'<button id="endless" class="go">'+(floorLabel(r)+1)+'층 계속 ▶</button>':'')+'<button id="home">처음으로</button>');
      if(infinite)on('#endless',()=>void update(next=>endless(next.run!)));
      on('#eggs',()=>nursery(()=>void render()));
      on('#home',infinite?start:()=>void update(next=>{delete next.run;},start));return;
    }
    if(r.evolutionReward){
      panelList('80층 · 진화 보상 선택',`<div class="station-grid supplies">${evolutionRewards(r).map(name=>
        `<button class="product evolution-reward">${icon(name)}<b>${name} ×1</b><br><span>보유 ${amount(r,name)}</span></button>`).join('')}</div>
        <p>조그레스 칩 · 파트너 대신 1개를 소모해 조그레스</p>
        <p>버스트 코어 · Lv.${burstLevel} 이상 버스트 진화</p>
        <p>Lv.${burstLevel} 이상 유대 진화 · 아구몬은 용기의 문장, 파피몬은 우정의 문장 1개 소모</p>
        <p>X항체 · Lv.${burstLevel} 이상에서 X진화 경로가 있는 디지몬을 초궁극체로 진화</p>`);
      when('.evolution-reward',i=>void update(next=>claimEvolutionReward(next.run!,i)));
      return;
    }
    if(r.market){await display(r.battle);return store();}
    if (r.phase==='패배') return result();
    if (r.phase==='준비') return party();
    if (r.phase==='정비'){
      // 보상 수령이 저장된 상태에서는 재접속해도 장착을 마친 뒤 이동한다.
      const leaveReward=()=>r.floor%10?void update(next=>advance(next.run!)):pickRegion();
      if(!r.floor||r.floor%10||!r.settings?.skipBag||!r.claimedItem||isGear(r.claimedItem))return bag(leaveReward,true);
      return pickRegion();
    }
    await display(r.battle);
    if (controller.signal.aborted) return;
    close();
    clearBattle=mountTraining(parent,()=>{},animate,{run:r,menu,choose,blocked:()=>busy||modal});
    battleItems(r,r.battle.player);
    if (!r.battle.player.hp||r.battle.pivot) menu('교체');
    const label=parent.querySelector<HTMLElement>('#turn')!;
    const [turn,...statuses]=(label.textContent ?? '').split(' · ');
    label.textContent=turn!;
    if (statuses.length) {
      const conditions=document.createElement('span');
      conditions.className='conditions';
      conditions.textContent=statuses.join(' · ');
      label.append(conditions);
    }
    await announceEncounter(r);
    const attack = automaticAttack(r.battle);
    if (attack && !controller.signal.aborted) {
      // 직전 턴의 입력 잠금을 유지한 채 다음 턴을 처리한다.
      if (busy) await playTurn(attack);
      else await choose(attack);
    }
  }
  function focusMenu(){
    if(busy||sheet.hidden||sheet.contains(document.activeElement))return;
    const initial=sheet.querySelector<HTMLButtonElement>('[autofocus]:enabled,.offer[aria-pressed=true]');
    const first=sheet.querySelector<HTMLButtonElement>('.bag-grid button:enabled,.party-grid button:enabled,#scanner0,#enter,#continue');
    const fallback=modal?sheet.querySelector<HTMLButtonElement>('button:enabled'):null;
    (initial??first??fallback)?.focus({preventScroll:true});
  }

  function menuKey(e:KeyboardEvent){
    const key=e.key;
    if(key==='Escape'){
      e.preventDefault();
      if(e.repeat)return;
      const cancel=sheet.querySelector<HTMLButtonElement>('#cancel,#back,#skip-move,#growth-next');
      if(cancel)cancel.click();
      else sheet.querySelector<HTMLButtonElement>('.free .offer')?.focus();
      return;
    }
    const buttons=Array.from(sheet.querySelectorAll<HTMLButtonElement>('button:enabled')).filter(b=>b.getClientRects().length);
    const current=sheet.querySelector<HTMLButtonElement>('.offer[aria-pressed=true]')??
      buttons.find(b=>b===document.activeElement)??buttons[0];
    if(!current)return;
    if(key==='Enter'||key===' '){
      e.preventDefault();
      if(!e.repeat)current.click();
      return;
    }
    const horizontal=['ArrowLeft','ArrowRight','a','d'].includes(key);
    if(!horizontal&&!['ArrowUp','ArrowDown','w','s'].includes(key))return;
    e.preventDefault();
    const sign=['ArrowLeft','ArrowUp','a','w'].includes(key)?-1:1;
    const rotated=matchMedia('(orientation: portrait)').matches;
    // 모바일에서 회전된 게임 화면도 게임 기준의 행과 열로 비교한다.
    function center(button:HTMLButtonElement){
      const r=button.getBoundingClientRect();
      const x=r.left+r.width/2,y=r.top+r.height/2;
      return rotated?{x:y,y:-x}:{x,y};
    }
    const origin=center(current);
    let best:HTMLButtonElement|undefined,score=Infinity;
    for(const button of buttons){
      const pos=center(button);
      const dx=pos.x-origin.x,dy=pos.y-origin.y;
      const along=sign*(horizontal?dx:dy);
      if(along<1)continue;
      if(horizontal && Math.abs(dy)>current.offsetHeight/2)continue;
      const distance=horizontal?along:along*4+Math.abs(dx);
      if(distance<score){best=button;score=distance;}
    }
    if(!best && (buttons.every(b=>Math.abs(center(b).y-origin.y)<1)||buttons.every(b=>Math.abs(center(b).x-origin.x)<1)))
      best=buttons[buttons.indexOf(current)+sign];
    const target=best??current;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  window.addEventListener('keydown',e=>{
    if(busy||e.ctrlKey||e.metaKey||e.altKey||e.target instanceof HTMLSelectElement)return;
    if(!sheet.hidden && (modal||sheet.classList.contains('title')||sheet.classList.contains('market')||sheet.querySelector('.party'))){
      menuKey(e);
      return;
    }
    if(!sheet.hidden && e.key.startsWith('Arrow') && sheet.querySelector('.tiles')){
      e.preventDefault();
      const tiles=one('.tiles');
      const buttons=Array.from(tiles.querySelectorAll<HTMLButtonElement>('button:enabled'));
      const index=buttons.findIndex(b=>b.dataset.id===selected);
      const cols=getComputedStyle(tiles).gridTemplateColumns.split(' ').length;
      const next=e.key==='ArrowDown' ? (Math.floor(index/cols)<Math.floor((buttons.length-1)/cols)?Math.min(index+cols,buttons.length-1):index)
        :e.key==='ArrowUp'?index-cols:index+(e.key==='ArrowLeft'?-1:1);
      const target=buttons[next]??buttons[index];
      if(target){
        previewPartner(target);
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'nearest',inline:'nearest'});
      }
      return;
    }
    if(e.repeat)return;
    if(!sheet.hidden && (e.code==='KeyC'||e.code==='KeyV') && sheet.querySelector('#iv')){
      e.preventDefault();
      one(e.code==='KeyV'?'#base-stats':'#iv').click();
      return;
    }
    if (e.key==='Escape' && !sheet.hidden) sheet.querySelector<HTMLButtonElement>('#cancel,#back,#skip-move,#growth-next')?.click();
  },{signal:controller.signal});
  start();
  return ()=>{ controller.abort(); stopRoster(); cleanup(); sheet.remove(); };
}
