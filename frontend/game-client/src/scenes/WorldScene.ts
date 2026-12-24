import Phaser from 'phaser';
import { SCENE_KEYS } from './BootScene';

export class WorldScene extends Phaser.Scene {
  constructor() {
    super({ key: SCENE_KEYS.WORLD });
  }

  create(): void {
    if (!this.scene.isActive(SCENE_KEYS.HUD)) {
      this.scene.launch(SCENE_KEYS.HUD);
    }
  }
}
