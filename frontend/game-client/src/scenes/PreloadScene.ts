import Phaser from 'phaser';
import { ASSET_MANIFEST } from '../assets/assets';
import { SCENE_KEYS } from './BootScene';

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super({ key: SCENE_KEYS.PRELOAD });
  }

  preload(): void {
    for (const entry of ASSET_MANIFEST) {
      this.load.image(entry.key, entry.path);
    }
  }

  create(): void {
    this.scene.start(SCENE_KEYS.WORLD);
  }
}
