import Phaser from 'phaser';
import { authState } from '../auth/authState';
import { SCENE_KEYS } from './BootScene';

export class HudScene extends Phaser.Scene {
  constructor() {
    super({ key: SCENE_KEYS.HUD });
  }

  create(): void {
    const user = authState.getUser();
    const label = user ? `${user.name} (${user.role})` : 'Guest';

    this.add.text(16, 16, `EduQuest — ${label}`, {
      fontSize: '16px',
      color: '#e2e8f0',
    });

    const logoutText = this.add
      .text(16, 44, '[ Sign Out ]', {
        fontSize: '14px',
        color: '#93c5fd',
      })
      .setInteractive({ useHandCursor: true });

    logoutText.on('pointerdown', () => {
      void authState.logout();
    });
  }
}
