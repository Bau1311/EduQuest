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
    const gameId = this.game.registry.get('gameId') as number | undefined;
    if (authState.isAuthenticated() && typeof gameId === 'number') {
      this.scene.start(SCENE_KEYS.PRELOAD, { gameId });
    }
  }
}
