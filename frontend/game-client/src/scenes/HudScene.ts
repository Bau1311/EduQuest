import Phaser from 'phaser';
import { runtimeState, type RuntimeUiState } from '../services/runtimeState';
import { SCENE_KEYS } from './BootScene';

export class HudScene extends Phaser.Scene {
  private titleText: Phaser.GameObjects.Text | null = null;
  private roomText: Phaser.GameObjects.Text | null = null;
  private statsText: Phaser.GameObjects.Text | null = null;
  private statusBannerText: Phaser.GameObjects.Text | null = null;
  private promptText: Phaser.GameObjects.Text | null = null;
  private unsubscribe: (() => void) | null = null;
  private timerEvent: Phaser.Time.TimerEvent | null = null;
  private pendingActionController: AbortController | null = null;
  private actionSeq = 0;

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

    this.statsText = this.add.text(16, 68, 'Score: 0 | XP: 0 | Challenges: 0/0', {
      fontSize: '13px',
      color: '#86efac',
      backgroundColor: '#0f172acc',
      padding: { x: 8, y: 3 },
    });

    this.statusBannerText = this.add
      .text(480, 44, '', {
        fontSize: '13px',
        color: '#bae6fd',
        backgroundColor: '#0f172add',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    this.promptText = this.add
      .text(480, 504, '', {
        fontSize: '14px',
        color: '#fde047',
        backgroundColor: '#0f172add',
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    const questBtn = this.add
      .text(645, 12, '[ Quests ]', {
        fontSize: '14px',
        color: '#fde68a',
        backgroundColor: '#0f172acc',
        padding: { x: 8, y: 4 },
      })
      .setInteractive({ useHandCursor: true });

    questBtn.on('pointerdown', () => {
      const current = runtimeState.getState().isQuestLogOpen;
      runtimeState.setQuestLogOpen(!current);
    });

    const invBtn = this.add
      .text(742, 12, '[ Inventory ]', {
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

    this.unsubscribe = runtimeState.subscribe((state) => {
      this.syncHud(state);
    });

    this.timerEvent = this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        this.syncHud(runtimeState.getState());
      },
    });

    const cleanup = () => {
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
      this.unsubscribe?.();
      this.unsubscribe = null;
      this.cancelPendingAction();
      this.timerEvent?.remove(false);
      this.timerEvent = null;
      runtimeState.setActionStatus(null);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }

  private cancelPendingAction(): void {
    this.actionSeq += 1;
    if (this.pendingActionController) {
      this.pendingActionController.abort();
      this.pendingActionController = null;
    }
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
    const completedIds = new Set(state.session?.completed_challenge_ids ?? []);
    const allActiveChallenges =
      state.bundle?.rooms.flatMap((r) => r.challenges.filter((c) => c.status === 'active')) ?? [];
    const solvedCount = allActiveChallenges.filter((c) => completedIds.has(c.id)).length;
    const elapsedText = this.formatElapsed(state.session?.started_at ?? null, state.session?.completed_at ?? null);
    this.statsText?.setText(
      `Score: ${score} | XP: ${xp} | Challenges: ${solvedCount}/${allActiveChallenges.length} | Time: ${elapsedText}`,
    );

    if (state.actionStatusMessage) {
      this.statusBannerText?.setText(state.actionStatusMessage).setVisible(true);
    } else {
      this.statusBannerText?.setVisible(false);
    }

    if (state.nearbyObject && !runtimeState.isInputBlocked()) {
      this.promptText?.setText(`[E] Interact with ${state.nearbyObject.name}`).setVisible(true);
    } else {
      this.promptText?.setVisible(false);
    }
  }

  private formatElapsed(startedAt: string | null, completedAt: string | null): string {
    if (!startedAt) return '00:00';
    const startMs = Date.parse(startedAt);
    if (!Number.isFinite(startMs)) return '00:00';
    const endMs = completedAt ? Date.parse(completedAt) : Date.now();
    const totalSec = Math.max(0, Math.floor(((Number.isFinite(endMs) ? endMs : Date.now()) - startMs) / 1000));
    const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const secs = String(Math.floor(totalSec % 60)).padStart(2, '0');
    return `${mins}:${secs}`;
  }
}
