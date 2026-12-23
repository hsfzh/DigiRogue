import data from '../../data/game.json';
import { move } from '../content/catalog';
import { training } from '../battle/turn';

export function customBattle() {
  const state = training();
  const params = new URLSearchParams(location.search);
  for (const side of ['player','enemy'] as const) {
    const f = state[side];
    const ids = [...new Set(params.get(side)?.split(',').map(Number))].slice(0,4);
    if (ids.length && ids.every(id => data.moves.some(m => m.id===id)))
      f.slots = ids.map(id => ({id,pp:move(id).pp}));
    if (params.has('berry')) f.item = '열매';
    if (params.has('bench')) {
      const ally = training()[side];
      if (f.slots.some(t => t.id===863)) ally.hp=0;
      state[side==='player' ? 'playerBench':'enemyBench'].push(ally);
    }
  }
  return state;
}

export function mountBattleSetup(parent:HTMLElement) {
  const form = document.createElement('form');
  form.style.cssText = 'position:absolute;inset:0;padding:3cqw 6cqw;display:grid;gap:2cqw;background:#211f30f5;font-size:2.1cqw;color:white';
  form.innerHTML = `<header style="display:flex;justify-content:space-between;align-items:center">
    <strong style="font-size:3cqw;color:#96eaff">기술 시험전</strong>
    <a style="color:#eee" href="./">기본 연습전</a></header>
    <div>양쪽에 기술을 최대 4개씩 장착해. 상대 기술을 하나만 고르면 매 턴 그 기술을 시도해.</div>
    <div class="sides" style="display:grid;grid-template-columns:1fr 1fr;gap:4cqw"></div>
    <div style="display:flex;gap:3cqw;align-items:center">
      <label><input type="checkbox" name="berry"> 양쪽 열매 지급</label>
      <label><input type="checkbox" name="bench"> 각 진영에 같은 종 대기 1마리 추가</label>
    </div>
    <button style="background:#963d32;border:.35cqw solid #e57553">전투 시작</button>`;
  const state = customBattle();
  for (const side of ['player','enemy'] as const) {
    const field = document.createElement('div');
    field.style.cssText='display:grid;gap:.6cqw';
    field.textContent=(side==='player' ? '아군 · ' : '상대 · ')+state[side].name;
    const select = document.createElement('select');
    select.name=side;
    select.style.cssText='font:inherit;font-size:1.9cqw;background:#413e55;color:white;padding:.6cqw';
    select.add(new Option('빈칸',''));
    for (const m of data.moves) select.add(new Option(m.id+'  '+m.name+' · '+m.type, String(m.id)));
    for (let i=0;i<4;i++) {
      const slot=select.cloneNode(true) as HTMLSelectElement;
      slot.value=String(state[side].slots[i]?.id ?? '');
      slot.setAttribute('aria-label',state[side].name+' 기술 '+(i+1));
      field.append(slot);
    }
    form.querySelector('.sides')!.append(field);
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const values = new FormData(form);
    const params = new URLSearchParams();
    for (const side of ['player','enemy']) {
      const ids=values.getAll(side).filter(Boolean);
      if (ids.length) params.set(side,ids.join(','));
    }
    for (const key of ['berry','bench']) if (values.has(key)) params.set(key,'1');
    location.search=params.toString();
  };
  parent.append(form);
  return ()=>form.remove();
}
