import Phaser from 'phaser';
import { authState } from '../auth/authState';

export const SCENE_KEYS = {
  BOOT: 'BootScene',
  PRELOAD: 'PreloadScene',
  WORLD: 'WorldScene',
  HUD: 'HudScene',
} as const;

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: SCENE_KEYS.BOOT });
  }

  create(): void {
    if (authState.isAuthenticated()) {
      this.scene.start(SCENE_KEYS.PRELOAD);
    }
  }
}
