import { hiddenDuringCharge } from './effectPlacement';
import {rareFrame} from '../content/rarePalette';
import {regions} from '../battle/encounters';
import {spriteUrl} from '../content/sprites';
import { mountTower } from '../ui/tower';
import type { Battle } from '../battle/turn';
import { mountBattleSetup } from '../ui/battleSetup';
import { mountEffectPreview } from '../ui/effectPreview';
import { move } from '../content/catalog';
import { playEffect, preloadEffects } from './moveEffects';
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
    preloadEffects(this);
    for (const layer of ['grass_bg', 'grass_a', 'grass_b']) {
      this.load.image(layer, import.meta.env.BASE_URL+'assets/reference/pokerogue-assets/images/arenas/'+layer+'.png');
    }
    if (import.meta.env.DEV) {
      for (const id of ['agumon', 'bokomon']) {
        for (const n of [1, 2]) this.load.image(id + n, spriteUrl(id,n===1?'idle_01':'idle_02'));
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
    let current='';
    // 현재 전투에서 직접 불러온 두 프레임만 관리한다. 배경과 공용 텍스처는 그대로 둔다.
    const frames=new Set<string>();
    const releaseFrames=(keep:Set<string>)=>{
      for(const key of frames){
        if(keep.has(key))continue;
        if(this.textures.exists(key))this.textures.remove(key);
        frames.delete(key);
      }
    };
    const clearUnits=()=>{
      for(const unit of this.units.values())unit.destroy();
      this.units.clear();
      releaseFrames(new Set());
      current='';
    };
    const show = (swap: boolean,battle?:Battle) => {

      for (const side of sides) {
        this.units.get(side)?.destroy();
        const left = side === 'player';
        const id = battle?.[side].speciesId ?? (left !== swap ? 'agumon' : 'bokomon');
        const unit = this.add.container();
        const key=battle?.[side].rare?'rare:'+id:id;
        this.units.set(side, unit);
        if (this.textures.exists(key + 1) && this.textures.exists(key + 2)) {
          const sprite = this.add.image(0, 0, key + 1).setOrigin(.5, 67 / 72).setFlipX(left);
          unit.add(sprite);
          const timer = this.time.addEvent({ delay: 500, loop: true, callback: () => {
            sprite.setTexture(sprite.texture.key === key + 1 ? key + 2 : key + 1);
          } });
          unit.once('destroy', () => timer.remove());
        } else {
          unit.add(this.add.rectangle(0, -16, 22, 22, left ? 0x86ffe3 : 0xffca71).setAngle(45));
          unit.add(this.add.rectangle(0, -16, 10, 10, 0x154054).setAngle(45));
        }
      }
      place();
    };
    let landscape='grass';
    const display=async (battle:Battle)=>{
      const art=regions[battle.region??-1]?.art??'grass';
      if(art!==landscape){
        const layers=['bg','b','a'].map(k=>art+'_'+k);
        const missing=layers.filter(key=>!this.textures.exists(key));
        if(missing.length){
          for(const key of missing)this.load.image(key,import.meta.env.BASE_URL+'assets/reference/pokerogue-assets/images/arenas/'+key+'.png');
          await new Promise<void>(resolve=>{this.load.once('complete',()=>resolve());this.load.start();});
        }
        if(layers.every(key=>this.textures.exists(key))&&field.length===3){
          layers.forEach((key,i)=>(field.getAt(i) as Phaser.GameObjects.Image).setTexture(key));
          if(landscape!=='grass')for(const suffix of ['bg','a','b'])this.textures.remove(landscape+'_'+suffix);
          landscape=art;
        }
      }
      const ids=sides.map(side=>battle[side].speciesId);
      const visible=ids.join('/')+sides.map(side=>battle[side].rare?'★':'-').join('');
      if (visible===current) return this.syncVisibility(battle);
      const active=new Set<string>();
      let pending=false;
      for (const id of new Set(ids)) for (const n of [1,2]) {
        active.add(id+n);
        if (this.textures.exists(id+n)) continue;
        frames.add(id+n);
        this.load.image(id+n,spriteUrl(id,n===1?'idle_01':'idle_02'));
        pending=true;
      }
      if (pending) await new Promise<void>(resolve=>{
        this.load.once('complete',()=>resolve());
        this.load.start();
      });
      for(const side of sides){
        const f=battle[side];
        if(!f.rare)continue;
        for(const n of [1,2]){
          const source=f.speciesId+n,key='rare:'+source;
          active.add(key);
          if(this.textures.exists(key)||!this.textures.exists(source))continue;
          const image=this.textures.get(source).getSourceImage();
          if(image instanceof HTMLImageElement||image instanceof HTMLCanvasElement){
            this.textures.addCanvas(key,rareFrame(image,f.speciesId))?.setFilter(Phaser.Textures.FilterMode.NEAREST);
            frames.add(key);
          }
        }
      }
      show(false,battle);
      this.syncVisibility(battle);
      releaseFrames(active);
      current=visible;
    };
    const params=new URLSearchParams(location.search);
    const test=import.meta.env.DEV && ['setup','effects','player','enemy','training'].some(k=>params.has(k));
    if (test) show(false);

    const preview = import.meta.env.DEV && new URLSearchParams(location.search).has('effects')
      && this.cache.json.get('effect-index');
    const cleanup = import.meta.env.DEV && new URLSearchParams(location.search).has('setup')
      ? mountBattleSetup(arena.parentElement!)
      : preview
      ? mountEffectPreview(arena.parentElement!, preview.moves, async (moveId, variant, left) => {
          await this.resumeAudio();
          await playEffect(this, { moveId, side: left ? 'player' : 'enemy', missed: false,
            hit: !variant && move(moveId).category !== '변화' }, 1,
            this.units.get('player')!, this.units.get('enemy')!, () => {}, variant);
        })
      : test ? mountTraining(arena.parentElement!, show, this.animate.bind(this), undefined, battle => this.syncVisibility(battle))
      : mountTower(arena.parentElement!,display,this.animate.bind(this),clearUnits);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {

      clearUnits();
      observer.disconnect();
      window.removeEventListener('resize', resize);
      cleanup();
    });
  }

  private async resumeAudio() {
    if (this.sound instanceof Phaser.Sound.WebAudioSoundManager && this.sound.context.state === 'suspended') {
      // 브라우저가 재생을 막더라도 턴을 멈추지 않는다.
      await Promise.race([
        this.sound.context.resume().catch(() => {}),
        new Promise<void>(resolve => window.setTimeout(resolve, 300)),
      ]);
    }
  }

  private async showMiss(action:Action,rate:number){
    if(!action.accuracyMiss)return;
    const text=document.createElement('div');
    text.className='accuracy-miss '+(action.side==='player'?'over-enemy':'over-player');
    text.setAttribute('role','status');
    text.textContent=action.hit?'후속타 빗나감!':'빗나감!';
    document.getElementById('game')!.append(text);
    try {
      await text.animate([
        {transform:'translate(-50%,40%)',opacity:0},
        {transform:'translate(-50%,0)',opacity:1,offset:.14},
        {transform:'translate(-50%,0)',opacity:1,offset:.82},
        {transform:'translate(-50%,-30%)',opacity:0}
      ],{duration:Math.max(520,850/rate),easing:'ease-out'}).finished;
    } finally {text.remove();}
  }

  private syncVisibility(state: Pick<Battle, 'player' | 'enemy'>) {
    for (const side of sides) {
      this.units.get(side)?.setVisible(!hiddenDuringCharge(state[side].charge));
    }
  }

  private async animate(action: Action, rate: number, impact: (index?:number) => void) {
    // 행동 스냅샷은 기술 사용 후 상태다. 준비 동작 중에는 시전자가 보여야 한다.
    this.syncVisibility(action);
    if (action.charging) this.units.get(action.side)?.setVisible(true);
    try {
      await this.animateHits(action, rate, impact);
    } finally {
      this.syncVisibility(action);
    }
  }

  private async animateHits(action: Action, rate: number, impact: (index?:number) => void) {
    const hits=action.strikes?.length??0;
    if(!hits)return this.playAction(action,rate,impact);
    let started=false;
    const first=()=>{if(!started){started=true;impact(0);}};
    await this.playAction({...action,accuracyMiss:false},rate,first);
    first();
    const target=this.units.get(action.side==='player'?'enemy':'player')!;
    const step=Math.max(135,245/(rate||1));
    for(let i=1;i<hits;i++){
      if(!target.active)return;
      await new Promise(resolve=>setTimeout(resolve,step*.4));
      impact(i);
      await new Promise<void>(resolve=>this.tweens.add({targets:target,alpha:.16,duration:step*.3,yoyo:true,onComplete:()=>resolve()}));
    }
    await this.showMiss(action,rate);
  }

  private async playAction(action: Action, rate: number, impact: () => void) {
    if (!rate) return;
    await this.resumeAudio();
    if (await playEffect(this, action, rate, this.units.get('player')!, this.units.get('enemy')!, impact, action.charging ? 1 : 0)) return this.showMiss(action,rate);
    const left = action.side === 'player';
    const actor = this.units.get(action.side)!;
    const target = this.units.get(left ? 'enemy' : 'player')!;
    const tween = (targets: Phaser.GameObjects.GameObject[], duration: number, props: object) =>
      new Promise<void>(resolve => this.tweens.add({ targets, duration: duration / rate, round: true, ...props, onComplete: () => resolve() }));
    await tween(actor.list, 100, { x: left ? 10 : -10 });
    impact();
    await Promise.all([
      this.showMiss(action,rate),
      tween(actor.list, 120, { x: 0 }),
      action.hit && tween([target], 75, { alpha: .22, yoyo: true }),
    ]);
  }
}



