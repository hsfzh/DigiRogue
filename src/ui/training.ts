import { multiplier, type Fighter } from '../battle/rules';
import { choices, resolveTurn, training, type Action } from '../battle/turn';
import { move } from '../content/catalog';
import { badge } from './icons';
import '../styles/training.css';
import { battlePanel, moveTags } from './battleArt';

if (import.meta.env.DEV) void import('../styles/battleArt.css');

function panel(actor: Fighter, own: boolean) {
  const ratio = actor.hp / actor.maxHp;
  const color = ratio <= .2 ? '#f05847' : ratio <= .5 ? '#f6bd3b' : '#8cf985';
  const effects = [actor.status, actor.attackStage && '공격 ' + actor.attackStage,
    actor.defenseStage && '방어 ' + actor.defenseStage].filter(Boolean);
  const body = import.meta.env.DEV ? battlePanel(actor, own) : `<div class="frame"><div class="identity">${actor.name}<b><small>Lv.</small>${actor.level}</b></div>
    <div class="line"><strong>HP</strong><div class="meter" role="meter" aria-label="${actor.name} 체력"
      aria-valuemin="0" aria-valuemax="${actor.maxHp}" aria-valuenow="${actor.hp}">
      <i style="width:${100*ratio}%;background:${color}"></i></div></div>
    ${own ? '<div class="numbers">' + actor.hp + '/' + actor.maxHp + '</div>' : ''}</div>
    <div class="emblems">${badge(actor.type)}${badge(actor.attribute)}</div>
    ${own ? '<div class="exp">EXP<i></i></div>' : ''}`;
  return body + `${effects.length ? '<div class="effects">' + effects.join(' · ') + '</div>' : ''}
    ${own ? '' : '<output id="factor"></output>'}`;
}

export function mountTraining(parent: HTMLElement, show: (swap: boolean) => void,
                              animate: (action: Action, rate: number) => Promise<void>) {
  const arena = document.getElementById('game')!;
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `<button id="speed" aria-label="연출 속도"></button><span id="turn"></span>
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
  let battle = training();
  let reversed = false;
  let selected = 0;
  let busy = false;
  let rate = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;

  function select(id: number) {
    if (busy) return;
    selected = id;
    for (const button of commands.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(Number(button.value) === id));
    }
    const skill = move(id);
    const factor = multiplier(battle.player, battle.enemy, skill);
    const output = get('#factor');
    output.textContent = factor === null ? '—' : factor + '×';
    output.style.fontSize = output.textContent.length > 4 ? '1.7cqw' : '';
    output.dataset.strength = factor === null || factor === 1 ? 'normal' : factor > 1 ? 'high' : 'low';
    const slot = battle.player.slots.find(s => s.id === id);
    const type = id === 165 ? '무타입' : skill.type;
    const tags = import.meta.env.DEV ? moveTags(type, skill.category)
      : `<span class="type" data-fire="${type === '불꽃'}">${type}</span>${badge(skill.category)}`;
    details.innerHTML = `<div class="tags">${tags}</div>
      <div>PP <b>${id === 165 ? '—' : slot?.pp + '/' + skill.pp}</b></div>
      <div>위력 <b>${skill.power > 0 ? skill.power : '—'}</b></div>
      <div>명중률 <b>${skill.accuracy < 0 ? 100 : skill.accuracy}</b></div>`;
  }

  function render() {
    const { player, enemy, result, turn } = battle;
    const done = result !== '진행';
    get('.enemy').innerHTML = panel(enemy, false);
    get('.player').innerHTML = panel(player, true);
    get('#turn').textContent = '연습전 · ' + turn + '턴';
    get('.results').hidden = !done;
    details.hidden = commands.hidden = done;
    commands.replaceChildren();
    if (done) {
      get('#factor').hidden = true;
      get('.results strong').textContent = result;
      get('#replay').focus();
      return;
    }
    const available = choices(player);
    const slots = available[0] === 165 ? [{ id: 165 }] : player.slots;
    for (const { id } of slots) {
      const skill = move(id);
      const button = document.createElement('button');
      button.value = String(id);
      button.disabled = !available.includes(id);
      button.textContent = skill.name;
      const factor = multiplier(player, enemy, skill);
      button.dataset.power = factor === null ? 'status' : factor > 1 ? 'up' : factor < 1 ? 'down' : 'normal';
      button.onfocus = () => select(id);
      button.onpointerenter = () => { if (!button.disabled) select(id); };
      button.onclick = () => { select(id); void commit(); };
      commands.append(button);
    }
    select(available.includes(selected) ? selected : available[0]!);
  }

  async function commit() {
    if (busy || battle.result !== '진행') return;
    const { next, actions } = resolveTurn(battle, selected);
    busy = true;
    commands.inert = true;
    battle = next;
    for (const action of actions) await animate(action, rate);
    if (controller.signal.aborted) return;
    busy = false;
    commands.inert = false;
    render();
  }

  function restart(swap: boolean) {
    if (busy) return;
    reversed = swap;
    battle = training();
    if (swap) [battle.player, battle.enemy] = [battle.enemy, battle.player];
    selected = 0;
    show(swap);
    render();
  }

  function speedLabel() {
    get('#speed').textContent = rate ? '▶ ' + rate + '배속' : '▶▶ 즉시';
  }
  speedLabel();
  get('#speed').onclick = () => { rate = rate === 1 ? 2 : rate === 2 ? 0 : 1; speedLabel(); };
  get('#replay').onclick = () => restart(reversed);
  get('#reverse').onclick = () => restart(!reversed);
  window.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    if (event.repeat && ['enter',' ','1','2','3','4'].includes(key)) { event.preventDefault(); return; }
    if (busy || battle.result !== '진행') return;
    if (key === 'enter' || key === ' ') {
      if (document.activeElement === get('#speed')) return;
      event.preventDefault();
      void commit();
      return;
    }
    const list = Array.from(commands.querySelectorAll('button'));
    const index = list.findIndex(b => Number(b.value) === selected);
    const number = /^[1-4]$/.test(key);
    const axis = ['arrowleft','arrowright','a','d'].includes(key) ? 1
      : ['arrowup','arrowdown','w','s'].includes(key) ? 2 : 0;
    if (!axis && !number) return;
    event.preventDefault();
    const button = list[number ? Number(key) - 1 : index ^ axis];
    if (button && !button.disabled) {
      button.focus();
      select(Number(button.value));
      if (number) button.click();
    }
  }, { signal: controller.signal });
  render();
  return () => {
    controller.abort();
    hud.remove();
    get('aside').remove();
  };
}


