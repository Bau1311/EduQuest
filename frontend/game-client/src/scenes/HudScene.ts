import Phaser from 'phaser';
import { runtimeState, type RuntimeUiState } from '../services/runtimeState';
import { SCENE_KEYS } from './BootScene';

export class HudScene extends Phaser.Scene {
  private titleText: Phaser.GameObjects.Text | null = null;
  private roomText: Phaser.GameObjects.Text | null = null;
  private statsText: Phaser.GameObjects.Text | null = null;
  private promptText: Phaser.GameObjects.Text | null = null;
  private unsubscribe: (() => void) | null = null;

  constructor() {
    super({ key: SCENE_KEYS.HUD });
  }

  create(): void {
    this.titleText = this.add.text(16, 12, 'EduQuest', {
      fontSize: '16px',
      fontStyle: 'bold',
      color: '#f8fafc',
      backgroundColor: '#0f172acc',
      padding: { x: 8, y: 4 },
    });

    this.roomText = this.add.text(16, 42, '', {
      fontSize: '13px',
      color: '#cbd5e1',
      backgroundColor: '#0f172acc',
      padding: { x: 8, y: 3 },
    });

    this.statsText = this.add.text(16, 68, 'Score: 0 | XP: 0', {
      fontSize: '13px',
      color: '#86efac',
      backgroundColor: '#0f172acc',
      padding: { x: 8, y: 3 },
    });

    this.promptText = this.add
      .text(480, 504, '', {
        fontSize: '14px',
        color: '#fde047',
        backgroundColor: '#0f172add',
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    const invBtn = this.add
      .text(750, 12, '[ Inventory ]', {
        fontSize: '14px',
        color: '#93c5fd',
        backgroundColor: '#0f172acc',
        padding: { x: 8, y: 4 },
      })
      .setInteractive({ useHandCursor: true });

    invBtn.on('pointerdown', () => {
      const current = runtimeState.getState().isInventoryOpen;
      runtimeState.setInventoryOpen(!current);
    });

    const pauseBtn = this.add
      .text(865, 12, '[ Pause ]', {
        fontSize: '14px',
        color: '#fca5a5',
        backgroundColor: '#0f172acc',
        padding: { x: 8, y: 4 },
      })
      .setInteractive({ useHandCursor: true });

    pauseBtn.on('pointerdown', () => {
      const current = runtimeState.getState().isPaused;
      runtimeState.setPaused(!current);
    });

    const prevRoomBtn = this.add
      .text(16, 504, '< Prev Room', {
        fontSize: '13px',
        color: '#93c5fd',
        backgroundColor: '#0f172acc',
        padding: { x: 6, y: 4 },
      })
      .setInteractive({ useHandCursor: true });

    prevRoomBtn.on('pointerdown', () => {
      const idx = runtimeState.getState().currentRoomIndex;
      runtimeState.setRoomIndex(idx - 1);
    });

    const nextRoomBtn = this.add
      .text(118, 504, 'Next Room >', {
        fontSize: '13px',
        color: '#93c5fd',
        backgroundColor: '#0f172acc',
        padding: { x: 6, y: 4 },
      })
      .setInteractive({ useHandCursor: true });

    nextRoomBtn.on('pointerdown', () => {
      const idx = runtimeState.getState().currentRoomIndex;
      runtimeState.setRoomIndex(idx + 1);
    });

    this.unsubscribe = runtimeState.subscribe((state) => {
      this.syncHud(state);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubscribe?.();
      this.unsubscribe = null;
    });
  }

  private syncHud(state: RuntimeUiState): void {
    const gameTitle = state.bundle?.game.title ?? 'EduQuest';
    this.titleText?.setText(gameTitle);

    const roomBundle = runtimeState.getCurrentRoomBundle();
    const totalRooms = state.bundle?.rooms.length ?? 0;
    if (roomBundle) {
      this.roomText?.setText(
        `Room ${state.currentRoomIndex + 1}/${totalRooms}: ${roomBundle.room.name}`,
      );
    } else {
      this.roomText?.setText('');
    }

    const score = state.session?.total_score ?? 0;
    const xp = state.session?.total_xp ?? 0;
    this.statsText?.setText(`Score: ${score} | XP: ${xp}`);

    if (state.nearbyObject && !runtimeState.isInputBlocked()) {
      this.promptText?.setText(`[E] Interact with ${state.nearbyObject.name}`).setVisible(true);
    } else {
      this.promptText?.setVisible(false);
    }
  }
}
