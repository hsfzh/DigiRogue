import Phaser from 'phaser';
import { BootScene } from '../scenes/BootScene';

export const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#153842',
  pixelArt: true,
  width: 320, height: 132,
  scale: { mode: Phaser.Scale.NONE },
  scene: [BootScene],
};

