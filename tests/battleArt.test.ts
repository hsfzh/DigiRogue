import { expect, it } from 'vitest';
import { training } from '../src/battle/turn';
import { battlePanel, moveTags } from '../src/ui/battleArt';
import labels from '../assets/reference/pokerogue-assets/images/types_ko.json';
import enemy from '../assets/reference/pokerogue-assets/images/ui/text_images/ko/battle_ui/pbinfo_enemy_type1_ko.json';
import player from '../assets/reference/pokerogue-assets/images/ui/text_images/ko/battle_ui/pbinfo_player_type1_ko.json';

it('한국어 기술과 양측 타입 아이콘의 행 순서가 일치한다', () => {
  const rows = labels.textures[0]!.frames.map(f => f.filename);
  for (const sheet of [player, enemy]) {
    expect(sheet.textures[0]!.frames.map(f => f.filename)).toEqual(rows);
  }
  expect(moveTags('불꽃', '특수')).toContain('--offset:' + 100 * rows.indexOf('fire') / (rows.length-1) + '%');
});

it.each([[21,0],[11,0],[10,50],[5,50],[4,100],[1,100],[0,100]])(
  '체력 %i/21에서 바의 색상과 잔량을 반영한다', (hp, offset) => {
    const unit = training().player;
    const html = battlePanel({ ...unit, hp }, true);
    expect(html).toContain('background-position-y:' + offset + '%');
    expect(html).toContain('aria-valuenow="' + hp + '"');
    if (!hp) expect(html).toContain('inset(0 100%');
    if (hp === 1) expect(html).not.toContain('inset(0 100%');
  },
);
