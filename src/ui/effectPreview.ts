import { move } from '../content/catalog';

export function mountEffectPreview(parent: HTMLElement, moves: Record<number, string[]>,
                                   play: (id: number, variant: number, left: boolean) => Promise<void>) {
  const form = document.createElement('form');
  form.style.cssText = 'height:26.667%;display:flex;align-items:center;justify-content:center;gap:2cqw;background:#332e3e;font-size:2cqw';
  form.innerHTML = `<label>기술 연출 <select aria-label="기술"></select></label>
    <select aria-label="연출 종류"></select><select aria-label="사용 진영"><option>아군</option><option>적군</option></select>
    <button type="submit">▶ 재생</button><a style="color:#9aeaff" href="?setup=1">기술 시험전</a>`;
  parent.append(form);
  const selects = form.querySelectorAll('select');
  selects.forEach(s => { s.style.cssText = 'font:inherit;max-width:30cqw;padding:1cqw'; });
  const skill = selects[0]!, variant = selects[1]!, side = selects[2]!;
  const button = form.querySelector('button')!;
  for (const id of Object.keys(moves)) skill.add(new Option(id + ' ' + move(Number(id)).name, id));
  function refresh() {
    variant.replaceChildren();
    for (const [i, key] of moves[Number(skill.value)]!.entries()) {
      variant.add(new Option(!i ? '기본' : key.endsWith('-charging') ? '준비' :
        key.endsWith('-shiny') ? '색상 변형' : '일반 변형', String(i)));
    }
  }
  refresh();
  skill.onchange = refresh;
  form.onsubmit = async event => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = '재생 중';
    try {
      await play(Number(skill.value), variant.selectedIndex, side.selectedIndex === 0);
    } finally {
      button.disabled = false;
      button.textContent = '▶ 재생';
    }
  };
  return () => form.remove();
}
