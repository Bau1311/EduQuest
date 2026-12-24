import Phaser from 'phaser';
import { SCENE_KEYS } from './BootScene';

export class HudScene extends Phaser.Scene {
  constructor() {
    super({ key: SCENE_KEYS.HUD });
  }

  create(): void {
    this.add.text(16, 16, 'EduQuest — Game Client (Phase 1 Shell)', {
      fontSize: '16px',
      color: '#e2e8f0',
    });
  }
}
