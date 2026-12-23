import Phaser from 'phaser';
import type { Action } from '../battle/turn';

type EffectAction = Pick<Action, 'moveId' | 'side' | 'hit' | 'missed'>;
type Unit = Phaser.GameObjects.Container;
type Image = Phaser.GameObjects.Image;
interface Index {
  moves: Record<number, string[]>;
  paths: Record<string, string>;
}
interface Cell {
  target: number;
  x: number;
  y: number;
  visible?: boolean;
  opacity?: number;
  graphicFrame: number;
  zoomX?: number;
  zoomY?: number;
  mirror?: boolean;
  angle?: number;
  blendType?: number;
  priority?: number;
  color?: number[];
  tone?: number[];
}
interface Cue {
  resourceName: string;
  pitch: number;
  volume: number;
  eventType: string;
  bgX: number;
  bgY: number;
  opacity: number;
  duration: number;
}
interface Clip {
  graphic: string;
  frames: Cell[][];
  frameTimedEvents: Record<number, Cue[]>;
}

const base = import.meta.env.BASE_URL+'assets/effects/';
const frameMs = 50;
const impactFrame: Record<number, number> = { 52: 5, 98: 6, 129: 8, 165: 2 };
const soundEvent = 'AnimTimedSoundEvent';
const addBg = 'AnimTimedAddBgEvent';
const roar = 'PRSFX- Roar.wav';
const fallback = new Map<number, string>([
  [45, roar], [46, roar], [304, roar], [336, roar], [574, roar],
  [119, 'stat_up.wav'],
  [383, 'stat_up.wav'], [756, 'stat_up.wav'], [803, 'hit.wav'],
]);

// 세 원본 파일은 프레임 배열이 비어 있다.
const replacements: Record<string, string> = {
  rest: 'recover', 'nature-power': 'focus-energy', 'secret-power': 'tackle',
};

function substituteSound(clip: Clip, id: number) {
  if (id === 13 && clip.graphic === 'PRAS- Gust') return 'PRSFX- Gust.wav';
  return fallback.get(id);
}

export function effectKeys(scene: Phaser.Scene, id: number): string[] {
  return scene.cache.json.get('effect-index')?.moves[id] ?? [];
}

const url = (path: string) => encodeURI(path).replaceAll('#', '%23').replaceAll('?', '%3F');
function resources(scene: Phaser.Scene, clip: Clip, id: number) {
  const index: Index = scene.cache.json.get('effect-index');
  const path = (file: string) => url(index.paths[file] ? import.meta.env.BASE_URL+index.paths[file].slice(1) : base+file);
  const items = new Map<string, () => void>();
  const sheet = clip.graphic;
  if (sheet && !scene.textures.exists(sheet)) {
    items.set(sheet, () => scene.load.spritesheet(sheet, path('images/battle_anims/' + sheet + '.png'),
      { frameWidth: 96, frameHeight: 96 }));
  }
  function audio(name: string, common = false) {
    if (!scene.cache.audio.exists(name)) items.set(name, () => scene.load.audio(name,
      common ? import.meta.env.BASE_URL+'assets/reference/pokerogue-assets/audio/se/' + name : path('audio/battle_anims/' + name)));
  }
  for (const cue of Object.values(clip.frameTimedEvents).flat()) {
    const name = cue.resourceName;
    if (!name) continue;
    if (cue.eventType === soundEvent) audio(name);
    if (cue.eventType === addBg && !scene.textures.exists('bg:' + name)) {
      items.set('bg:' + name, () => scene.load.image('bg:' + name, path('images/battle_anims/' + name + '.png')));
    }
  }
  const substitute = substituteSound(clip, id);
  if (substitute) audio(substitute, !substitute.startsWith('PRSFX- '));
  return items;
}

export function preloadEffects(scene: Phaser.Scene) {
  scene.load.once('filecomplete-json-effect-index', (_: string, __: string, index: Index) => {
    const queued = new Set<string>();
    for (const id of [10, 33, 43, 52, 98, 129, 165, 336]) {
      const key = index.moves[id]?.[0];
      if (!key) continue;
      scene.load.once('filecomplete-json-' + key, (_: string, __: string, data: Clip | Clip[]) => {
        for (const clip of Array.isArray(data) ? data : [data]) {
          for (const [name, load] of resources(scene, clip, id)) {
            if (!queued.has(name)) load();
            queued.add(name);
          }
        }
      });
      scene.load.json(key, base + 'battle-anims/' + key + '.json');
    }
  });
  scene.load.json('effect-index', base + 'playback.json');
}

// 연습전 이외의 자료는 재생 직전에만 읽고 재생 후 해제한다.
function loadQueue(scene: Phaser.Scene) {
  return new Promise<void>(resolve => {
    scene.load.once('complete', () => resolve());
    scene.load.start();
  });
}

export async function playEffect(scene: Phaser.Scene, action: EffectAction, rate: number,
                                 player: Unit, enemy: Unit, impact: () => void, variant = 0) {
  const original = effectKeys(scene, action.moveId)[variant];
  if (!original || action.missed) return false;
  const key = replacements[original] ?? original;
  const temporary = !scene.cache.json.exists(key);
  if (temporary) {
    scene.load.json(key, base + 'battle-anims/' + key + '.json');
    await loadQueue(scene);
  }
  const data: Clip | Clip[] | undefined = scene.cache.json.get(key);
  const left = action.side === 'player';
  let clip = Array.isArray(data) ? data[left ? 0 : 1] ?? data[0] : data;
  // 비상식량은 적군 시점에만 씹는 소리가 기록되어 있다.
  if (action.moveId === 747 && left && Array.isArray(data) && clip && data[1]) {
    clip = { ...clip, frameTimedEvents: data[1].frameTimedEvents };
  }
  if (!clip?.frames.length) return false;
  const items = resources(scene, clip, action.moveId);
  if (items.size) {
    for (const load of items.values()) load();
    await loadQueue(scene);
  }
  try {
    await render(scene, action, rate, player, enemy, impact, clip, !left && !Array.isArray(data));
    return true;
  } finally {
    if (temporary) scene.cache.json.remove(key);
    for (const name of items.keys()) {
      if (scene.textures.exists(name)) scene.textures.remove(name);
      else scene.cache.audio.remove(name);
    }
  }
}

// 일부 시트는 끝의 투명 여백이 잘려 96의 배수가 아니다.
function effectFrame(sheet: Phaser.Textures.Texture, n: number) {
  const source = sheet.getSourceImage();
  const columns = Math.ceil(source.width / 96);
  if (source.width % 96 === 0 && sheet.has(String(n))) return n;
  const x = n % columns * 96;
  const y = Math.floor(n / columns) * 96;
  if (y >= source.height) return 0;
  const key = 'crop-' + n;
  if (!sheet.has(key)) sheet.add(key, 0, x, y, Math.min(96, source.width - x), Math.min(96, source.height - y));
  return key;
}

function tint(cell: Cell) {
  const a = (cell.color?.[3] ?? 0) / 255;
  return [0, 1, 2].reduce((rgb, i) => (rgb << 8) + Phaser.Math.Clamp(Math.round(
    (255 + (cell.tone?.[i] ?? 0)) * (1 - a) + (cell.color?.[i] ?? 0) * a), 0, 255), 0);
}

function render(scene: Phaser.Scene, action: EffectAction, rate: number,
                player: Unit, enemy: Unit, impact: () => void, clip: Clip, reverse: boolean) {
  const target = action.side === 'player' ? enemy : player;
  const pool: Image[] = [];
  const sheet = scene.textures.exists(clip.graphic) ? scene.textures.get(clip.graphic) : null;
  const cues = clip.frameTimedEvents;
  const hitAt = (impactFrame[action.moveId] ?? Math.floor(clip.frames.length * .45)) * frameMs;
  let end = Math.max(clip.frames.length, ...Object.keys(cues).map(i => Number(i) + 1)) * frameMs;
  let previous = -1;
  let applied = false;
  let bg: Image | undefined;
  let transition: Phaser.Tweens.Tween | undefined;

  function background(cue: Cue) {
    const key = 'bg:' + cue.resourceName;
    if (cue.eventType === addBg && scene.textures.exists(key)) {
      bg?.destroy();
      bg = scene.add.image(0, 0, key).setOrigin(0).setAlpha(0)
        .setDepth(key.includes(' FG') ? 5 : 1);
    }
    if (!bg) return;
    const scale = Math.max(scene.scale.width / 256, scene.scale.height / 192);
    bg.setScale(scale);
    transition?.stop();
    transition = scene.tweens.add({ targets: bg, duration: Math.max(1, cue.duration * frameMs / rate),
      alpha: cue.opacity / 255, x: -cue.bgX * scale, y: -cue.bgY * scale });
  }

  function draw(row: Cell[], elapsed: number) {
    const scale = Math.max(1, Math.round(scene.scale.width / 320));
    const py = player.y - 17 * player.scaleY;
    const ey = enemy.y - 17 * enemy.scaleY;
    let used = 0;
    const seen = new Set<Unit>();
    if (bg) {
      player.setDepth(3);
      enemy.setDepth(3);
    }
    for (const cell of row) {
      if (cell.visible === false) continue;
      const x = reverse ? 128 - cell.x : cell.x;
      const y = reverse ? -64 - cell.y : cell.y;
      const px = player.x + x * (enemy.x - player.x) / 128;
      const cy = py + y * (py - ey) / 64;
      const unit = cell.target < 2 ? ((cell.target === 0) !== reverse ? player : enemy) : null;
      const source = unit?.list[0];
      if (unit && !(source instanceof Phaser.GameObjects.Image)) continue;
      if (!unit && !sheet) continue;
      const image = source as Image | undefined;
      if (unit) seen.add(unit);
      const texture = image?.texture.key ?? clip.graphic;
      const sprite = pool[used++] ??= scene.add.image(0, 0, texture);
      const size = unit?.scaleX ?? scale;
      const blink = action.hit && unit === target && elapsed >= hitAt && elapsed < hitAt + 150
        ? .22 + .78 * Math.abs(elapsed - hitAt - 75) / 75 : 1;
      const frame = image?.frame.name ?? effectFrame(sheet!, cell.graphicFrame);
      sprite.setVisible(true).setTexture(texture, frame)
        .setDepth(unit ? 3 : cell.priority === 0 ? 2 : 4)
        .setPosition(Math.round(px), Math.round(cy))
        .setOrigin(.5, image ? 50 / 72 : .5)
        .setScale(size * (cell.zoomX ?? 100) / 100, size * (cell.zoomY ?? 100) / 100)
        .setFlipX(Boolean(cell.mirror) !== (image ? image.flipX : reverse))
        .setAngle(-(cell.angle ?? 0)).setTint(tint(cell))
        .setAlpha(blink * (cell.opacity ?? 255) / 255)
        .setBlendMode(cell.blendType === 1 ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    }
    for (const unit of [player, enemy]) unit.setVisible(!seen.has(unit));
    for (; used < pool.length; used++) pool[used]!.setVisible(false);
  }

  return new Promise<void>(resolve => {
    let elapsed = 0;
    function audio(name: string, pitch: number, volume: number) {
      const buffer = scene.cache.audio.get(name);
      if (!buffer) return;
      scene.sound.play(name, { volume: volume / 250, rate: rate * pitch });
      if (Number.isFinite(buffer.duration)) end = Math.max(end, elapsed + buffer.duration * 1000 / pitch);
    }
    function update(_time: number, delta: number) {
      elapsed += delta * rate;
      const frame = Math.floor(elapsed / frameMs);
      for (let i = previous + 1; i <= frame; i++) {
        const substitute = substituteSound(clip, action.moveId);
        if (i === 0 && substitute) audio(substitute, 1, 90);
        for (const cue of cues[i] ?? []) {
          if (cue.eventType !== soundEvent) background(cue);
          else if (cue.resourceName) audio(cue.resourceName, cue.pitch / 100, cue.volume);
        }
      }
      previous = frame;
      draw(clip.frames[frame] ?? [], elapsed);
      if (!applied && elapsed >= hitAt) {
        applied = true;
        impact();
      }
      if (elapsed < end) return;
      scene.events.off(Phaser.Scenes.Events.UPDATE, update);
      transition?.stop();
      bg?.destroy();
      for (const sprite of pool) sprite.destroy();
      player.setVisible(true).setDepth(0);
      enemy.setVisible(true).setDepth(0);
      resolve();
    }
    scene.events.on(Phaser.Scenes.Events.UPDATE, update);
    update(0, 0);
  });
}
