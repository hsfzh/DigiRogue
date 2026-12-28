import {regions} from '../battle/encounters';
import { canEscape, canScan, type Run, type Input } from '../battle/tower';
import { type Fighter } from '../battle/rules';
import { automaticAttack, choices, fixedAction, resolveTurn, training, type Action, type Battle } from '../battle/turn';
import { move } from '../content/catalog';
import { customBattle } from './battleSetup';
import { names, stages } from '../battle/stages';
import { accuracy, currentMove, previewFactor } from '../battle/power';

import '../styles/training.css';
import { battlePanel, moveTags } from './battleArt';

import '../styles/battleArt.css';

// 레벨과 등급 표시를 제외한 폭과 글꼴 로딩 후의 이름 폭을 각각 측정한다.
// transform은 레이아웃 폭을 바꾸지 않아 화면 회전 후에도 원래 크기로 비교할 수 있다.
if (!customElements.get('battle-name')) customElements.define('battle-name', class extends HTMLElement {
  private available = 0;
  private natural = 0;
  private observer = new ResizeObserver(entries => {
    for (const {target, contentRect} of entries) {
      if (target === this) this.available = contentRect.width;
      else this.natural = contentRect.width;
    }
    const label = this.firstElementChild as HTMLElement;
    if (this.available && this.natural) {
      label.style.transform = this.natural > this.available
        ? `scale(${this.available / this.natural})` : '';
    }
  });
  connectedCallback() {
    this.observer.observe(this);
    this.observer.observe(this.firstElementChild!);
  }
  disconnectedCallback() { this.observer.disconnect(); }
});

export function panel(actor: Fighter, own: boolean,floor=0) {
  const effects = [actor.trait, actor.status, actor.effects.confusion && '혼란', actor.team.tailwind && '순풍',
    actor.charge && '충전', actor.effects.recharge && '반동', actor.substitute && '분신',
    ...stages.map((k,i) => actor[k] && names[i] + (actor[k]>0 ? '+' : '') + actor[k])].filter(Boolean);
  const body = battlePanel(actor, own,floor);
  return body + `${effects.length ? '<div class="effects">' + effects.join(' · ') + '</div>' : ''}
    ${own ? '' : '<output id="factor"></output>'}`;
}

export interface TowerControls {
  run:Run;
  menu: (action:'교체'|'스캔'|'도망')=>void;
  choose:(input:Input)=>Promise<void>;
  blocked:()=>boolean;
}

export function mountTraining(parent: HTMLElement, show: (swap: boolean) => void,
                              animate: (action: Action, rate: number, impact: () => void) => Promise<void>, live?:TowerControls,
                              syncVisibility?: (battle: Battle) => void) {
  const arena = document.getElementById('game')!;
  const hud = document.createElement('div');
  hud.className = 'hud';
  if (live) hud.classList.add('adventure');
  const run = live?.run ?? { floor: 1, bits: 100 };
  hud.innerHTML = `<span id="turn"></span>
    <div class="run-info">
      <span id="floor">${live?.run.region!==undefined&&!live.run.rival&&!live.run.battle.enemy.boss?regions[live.run.region]!.name+' · ':''}${live?.run.rival?'라이벌 ×'+(1+live.run.battle.enemyBench.filter(f=>f.hp).length)+' · ':live?.run.battle.enemy.boss?(run.floor===100&&!live.run.loop?'최종전 ':'수호자 ')+(live.run.phaseNumber??1)+' · ':live?.run.elite?'엘리트 · ':''}${run.floor+10*(live?.run.loop??0)}층</span>
      <span id="bits">${run.bits.toLocaleString("ko-KR")}비트</span>
      <button id="speed" type="button"></button>
    </div>
    <section class="enemy"></section><section class="player"></section>`;
  arena.append(hud);
  parent.insertAdjacentHTML('beforeend', `<aside>
    <div class="commands"></div>
    <div class="details" aria-live="polite"></div>
    <div class="results" hidden><strong></strong><button id="replay">다시 도전</button>
      <button id="reverse">진영 바꾸기</button></div>
    </aside>`);
  const get = (selector: string) => parent.querySelector<HTMLElement>(selector)!;
  const commands = get('.commands');
  const details = get('.details');
  const controller = new AbortController();
  function freshBattle() {
    return import.meta.env.DEV ? customBattle() : training();
  }
  let battle = live?.run.battle ?? freshBattle();
  let main=!!live;
  let help=false;
  let pendingTap:number|undefined;
  const tapHint=document.createElement('span');
  tapHint.className='tap-hint';
  tapHint.textContent='한 번 더 탭하면 사용';
  tapHint.hidden=true;
  hud.append(tapHint);
  function resetTap(){
    pendingTap=undefined;
    tapHint.hidden=true;
  }
  function toggleHelp(){
    resetTap();
    help=!help;
    if(document.activeElement===parent.querySelector('#explain'))commands.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();
    explain();
  }
  const aside=get('aside');
  const tip=document.createElement('div');
  tip.className='move-tip';tip.hidden=true;
  aside.append(tip);
  function explain(){
    tip.hidden=!help||main;
    const toggle=parent.querySelector('#explain');
    if(toggle)toggle.textContent=help?'C 닫기':'C 설명';
    if(!tip.hidden){
      const m=currentMove(battle,battle.player,battle.enemy,selected);
      tip.textContent=m.name+'　·　우선도 '+m.priority+'　'+m.description;
    }
  }
  function rootMenu(){
    if(!live)return;
    resetTap();
    main=true;help=false;explain();
    aside.classList.add('main-menu');
    get('#factor').hidden=true;
    const name=battle.player.name;
    const last=name.charCodeAt(name.length-1);
    details.innerHTML='<span>'+name+(last>=44032&&last<=55203&&(last-44032)%28?'은':'는')+'<br>무엇을 할까?</span>';
    commands.innerHTML='<button id="fight">전투</button><button id="scan">스캔</button><button id="switch">교체</button><button id="escape">도망</button>';
    (get('#scan') as HTMLButtonElement).disabled=!canScan(live.run);
    (get('#escape') as HTMLButtonElement).disabled=!canEscape(live.run);
    const buttons=Array.from(commands.querySelectorAll('button'));
    buttons.forEach((b,i)=>{
      const mark=()=>buttons.forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
      if(!b.disabled)b.onfocus=b.onpointerenter=mark;
      if(!i)mark();
    });
    const fixed=fixedAction(battle.player);
    if(fixed)details.textContent=battle.player.effects.recharge?'반동으로 한 턴 휴식':move(fixed).name+' 계속';
    get('#fight').onclick=()=>{
      if(fixed){
        if(!battle.pivot&&battle.player.hp&&!live.blocked()){
          selected=fixed;
          void commit();
        }
        return;
      }
      main=false;aside.classList.remove('main-menu');get('#factor').hidden=false;render();
      const tools=document.createElement('div');
      tools.className='tower-controls';
      tools.innerHTML='<button id="return">◀ 뒤로</button><button id="explain">C 설명</button>';
      get('.run-info').append(tools);
      get('#return').onclick=()=>{tools.remove();rootMenu();};
      get('#explain').onclick=toggleHelp;
    };
    get('#switch').onclick=()=>live.menu('교체');
    get('#scan').onclick=()=>live.menu('스캔');
    get('#escape').onclick=()=>live.menu('도망');
  }
  let reversed = false;
  let selected = 0;
  let busy = false;
  let rate: 1 | 2 | 3 | 4 = live?.run.rate ?? 1;

  function select(id: number) {
    if (busy) return;
    if(id!==selected)resetTap();
    selected = id;explain();
    for (const button of commands.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(Number(button.value) === id));
    }
    const skill = currentMove(battle,battle.player,battle.enemy,id);
    const factor = previewFactor(battle,battle.player,battle.enemy,skill);
    const chance=accuracy(battle,battle.player,battle.enemy,skill);
    const output = get('#factor');
    output.textContent = factor === null ? '—' : factor + '×';
    output.style.fontSize = output.textContent.length > 4 ? '1.7cqw' : '';
    output.dataset.strength = factor === null || factor === 1 ? 'normal' : factor > 1 ? 'high' : 'low';
    const slot = battle.player.slots.find(s => s.id === id);
    const type = id === 165 ? '무타입' : skill.type;
    const tags = moveTags(type, skill.category);
    details.innerHTML = `<div class="tags">${tags}</div>
      <div>PP <b>${id === 165 ? '—' : slot?.pp + '/' + skill.pp}</b></div>
      <div>위력 <b>${skill.power>0?skill.power:'—'}</b></div>
      <div>명중률 <b>${chance < 0 ? 100 : Math.min(100,Math.ceil(chance))}</b></div>`;
  }

  function render() {
    resetTap();
    const { player, enemy, result, turn } = battle;
    const done = result !== '진행';
    get('.enemy').innerHTML = panel(enemy, false,run.floor);
    get('.player').innerHTML = panel(player, true);
    const field = [battle.field.trickRoom && '뒤틀린 시공 ' + battle.field.trickRoom,
      battle.weather && battle.weather + ' ' + battle.field.weather, battle.terrain && battle.terrain + ' 지형 ' + battle.field.terrain,
      battle.field.gravity && '중력 ' + battle.field.gravity].filter(Boolean);
    get('#turn').textContent = [live ? '' : '연습전',turn+'턴',...field].filter(Boolean).join(' · ');
    get('.results').hidden = !done;
    details.hidden = commands.hidden = done;
    commands.replaceChildren();
    if (done) {
      get('#factor').hidden = true;
      get('.results strong').textContent = result;
      get('#replay').focus();
      return;
    }
    const attack = automaticAttack(battle);
    if (attack) {
      commands.hidden = true;
      get('#factor').hidden = true;
      details.textContent = move(attack).name + ' 계속';
      if (!live) {
        selected = attack;
        void commit();
      }
      return;
    }
    if(main)return rootMenu();
    const available = choices(player,battle);
    const slots = available[0] === 165 || !player.slots.some(t=>available.includes(t.id))
      ? [{id:available[0]!}] : player.slots;
    for (const { id } of slots) {
      const skill = currentMove(battle,battle.player,battle.enemy,id);
      const button = document.createElement('button');
      button.value = String(id);
      button.disabled = !available.includes(id);
      button.textContent = skill.name;
      const factor = previewFactor(battle,player,enemy,skill);
      button.dataset.power = factor === null ? 'status' : factor > 1 ? 'up' : factor < 1 ? 'down' : 'normal';
      button.onfocus = () => select(id);
      // 터치에서도 클릭 전에 포커스가 이동하므로 실제 탭은 별도로 기록한다.
      let touchDown=false;
      button.onpointerdown=e=>{touchDown=e.pointerType==='touch';};
      button.onpointercancel=()=>{touchDown=false;};
      button.onpointerenter=e=>{if(!button.disabled&&e.pointerType!=='touch')select(id);};
      button.onclick=e=>{
        const touch=e.pointerType==='touch'||(!e.pointerType&&e.detail>0&&touchDown);
        touchDown=false;
        if(busy||live?.blocked())return;
        select(id);
        if(touch&&!live?.run.settings?.single&&pendingTap!==id){
          pendingTap=id;
          tapHint.hidden=false;
          return;
        }
        void commit();
      };
      commands.append(button);
    }
    select(available.includes(selected) ? selected : available[0]!);
  }

  async function commit() {
    if (busy || battle.result !== '진행') return;
    if(help)toggleHelp();
    resetTap();
    if (live) {
      if (!live.blocked()){await live.choose(selected);}
      return;
    }
    const { next, actions } = resolveTurn(battle, selected);
    busy = true;
    commands.inert = true;
    battle = next;
    for (const action of actions) {
      if (controller.signal.aborted) return;
      await animate(action, rate, () => {
        get('.player').innerHTML = panel(action.player, true);
        get('.enemy').innerHTML = panel(action.enemy, false,run.floor);
        get('#factor').hidden = true;
      });
    }
    if (controller.signal.aborted) return;
    syncVisibility?.(battle);
    busy = false;
    commands.inert = false;
    render();
  }

  function restart(swap: boolean) {
    if (busy) return;
    reversed = swap;
    battle = freshBattle();
    if (swap) {
      [battle.player,battle.enemy]=[battle.enemy,battle.player];
      [battle.playerBench,battle.enemyBench]=[battle.enemyBench,battle.playerBench];
    }
    selected = 0;
    show(swap);
    render();
  }

  function speedLabel() {
    const button = get('#speed');
    button.textContent = (rate >= 2 ? '▶▶ ' : '▶ ') + rate + '배속';
    button.setAttribute('aria-label', '현재 ' + rate + '배속, 누르면 ' + (rate%4+1) + '배속');
  }
  speedLabel();
  get('#speed').onclick = () => { rate = rate===1?2:rate===2?3:rate===3?4:1; if (live) live.run.rate=rate; speedLabel(); };
  get('#replay').onclick = () => restart(reversed);
  get('#reverse').onclick = () => restart(!reversed);
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || live?.blocked()) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    if (event.repeat && ['enter',' ','1','2','3','4'].includes(key)) { event.preventDefault(); return; }
    if (busy || battle.result !== '진행') return;
    if(event.code==='KeyC'&&!main){if(!event.repeat)toggleHelp();return;}
    if(key==='escape'&&!main&&live){
      event.preventDefault();
      if(!event.repeat)get(help?'#explain':'#return').click();
      return;
    }
    if (key === 'enter' || key === ' ') {
      if (document.activeElement === get('#speed') || document.activeElement?.closest('.tower-controls')) return;
      event.preventDefault();
      if(main)commands.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.click();
      else void commit();
      return;
    }
    const list = Array.from(commands.querySelectorAll('button'));
    const index = main?list.findIndex(b=>b.getAttribute("aria-pressed")==="true"):list.findIndex(b => Number(b.value) === selected);
    const number = /^[1-4]$/.test(key);
    const axis = ['arrowleft','arrowright','a','d'].includes(key) ? 1
      : ['arrowup','arrowdown','w','s'].includes(key) ? 2 : 0;
    if (!axis && !number) return;
    event.preventDefault();
    const button = number ? list[Number(key)-1] :
      [index^axis,index^3,index^(3-axis)].map(i=>list[i]).find(b=>b&&!b.disabled);
    if (button && !button.disabled) {
      button.focus();
      if(main)list.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      else select(Number(button.value));
      if (number) button.click();
    }
  }, { signal: controller.signal });
  render();
  if(live?.run.settings?.repeat&&!fixedAction(battle.player)&&!battle.pivot&&battle.turn>1&&battle.player.hp)get('#fight').click();
  return () => {
    controller.abort();
    hud.remove();
    get('aside').remove();
  };
}
