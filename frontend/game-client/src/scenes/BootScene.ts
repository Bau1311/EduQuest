import Phaser from 'phaser';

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
    this.scene.start(SCENE_KEYS.PRELOAD);
  }
}
