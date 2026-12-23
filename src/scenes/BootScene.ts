import { pixelLayout } from './pixelLayout';
import { drawField } from './field';
import Phaser from 'phaser';
import { mountTraining } from '../ui/training';
import type { Action } from '../battle/turn';

const sides = ['player', 'enemy'] as const;
type Side = typeof sides[number];

export class BootScene extends Phaser.Scene {
  private units = new Map<Side, Phaser.GameObjects.Container>();


  constructor() {
    super('BootScene');
  }

  preload() {
    // 공개 범위가 확정되지 않은 원본은 개발 서버에서만 사용한다.
    if (import.meta.env.DEV) {

      for (const layer of ['grass_bg', 'grass_a', 'grass_b']) {
        this.load.image(layer, '/assets/reference/pokerogue-assets/images/arenas/' + layer + '.png');
      }
      for (const id of ['agumon', 'bokomon']) {
        for (const n of [1, 2]) this.load.image(id + n, '/assets/digimon/' + id + '/idle_0' + n + '.png');
      }
    }
  }

  create() {
    const arena = document.getElementById('game')!;
    const field = this.add.container(0, 0);
    if (['grass_bg', 'grass_a', 'grass_b'].every(key => this.textures.exists(key))) {
      const layer = (key: string, x: number, y: number) =>
        this.add.image(x, y, key).setOrigin(0).setTint(0x9184a8);
      field.add([layer('grass_bg', 0, 0), layer('grass_b', 21, -3), layer('grass_a', 0, 0)]);
    } else {
      const fallback = this.add.graphics();
      drawField(fallback);
      field.add(fallback);
    }
    const place = () => {
      const { width, height } = this.scale;
      field.setScale(width / 320, height / 132);
      for (const [side, unit] of this.units) {
        const { x, y, scale } = pixelLayout(width, height, side === 'player');
        unit.setPosition(x, y).setScale(scale);
      }
    };
    const resize = () => {
      // CSS 회전 전 크기 기준. 브라우저 확대와 고밀도 화면의 픽셀 비율도 반영한다.
      const style = getComputedStyle(arena);
      const width = Math.round(parseFloat(style.width) * window.devicePixelRatio);
      const height = Math.round(parseFloat(style.height) * window.devicePixelRatio);
      if (!width || !height) return;
      if (this.scale.width !== width || this.scale.height !== height) this.scale.resize(width, height);
      place();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(arena);
    window.addEventListener('resize', resize);
    resize();
    const show = (swap: boolean) => {

      for (const side of sides) {
        this.units.get(side)?.destroy();
        const left = side === 'player';
        const id = left !== swap ? 'agumon' : 'bokomon';
        const unit = this.add.container();
        this.units.set(side, unit);
        if (this.textures.exists(id + 1) && this.textures.exists(id + 2)) {
          const sprite = this.add.image(0, 0, id + 1).setOrigin(.5, 67 / 72).setFlipX(left);
          unit.add(sprite);
          const timer = this.time.addEvent({ delay: 500, loop: true, callback: () => {
            sprite.setTexture(sprite.texture.key === id + 1 ? id + 2 : id + 1);
          } });
          unit.once('destroy', () => timer.remove());
        } else {
          unit.add(this.add.rectangle(0, -16, 22, 22, left ? 0x86ffe3 : 0xffca71).setAngle(45));
          unit.add(this.add.rectangle(0, -16, 10, 10, 0x154054).setAngle(45));
        }
      }
      place();
    };
    show(false);

    const cleanup = mountTraining(arena.parentElement!, show, this.animate.bind(this));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {

      observer.disconnect();
      window.removeEventListener('resize', resize);
      cleanup();
    });
  }

  private async animate(action: Action, rate: number) {
    if (!rate) return;
    const left = action.side === 'player';
    const actor = this.units.get(action.side)!;
    const target = this.units.get(left ? 'enemy' : 'player')!;
    const tween = (targets: Phaser.GameObjects.GameObject[], duration: number, props: object) =>
      new Promise<void>(resolve => this.tweens.add({ targets, duration: duration / rate, round: true, ...props, onComplete: () => resolve() }));
    await tween(actor.list, 100, { x: left ? 10 : -10 });
    await Promise.all([
      tween(actor.list, 120, { x: 0 }),
      action.hit && tween([target], 75, { alpha: .22, yoyo: true }),
    ]);
  }
}



