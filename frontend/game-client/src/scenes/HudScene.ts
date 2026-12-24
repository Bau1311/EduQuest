import Phaser from 'phaser';
import { ApiClientError, isAbortError } from '../api/client';
import { gameplaySessionService } from '../services/gameplaySessionService';
import { runtimeState, type RuntimeUiState } from '../services/runtimeState';
import { SCENE_KEYS } from './BootScene';

export class HudScene extends Phaser.Scene {
  private titleText: Phaser.GameObjects.Text | null = null;
  private roomText: Phaser.GameObjects.Text | null = null;
  private statsText: Phaser.GameObjects.Text | null = null;
  private statusBannerText: Phaser.GameObjects.Text | null = null;
  private promptText: Phaser.GameObjects.Text | null = null;
  private unsubscribe: (() => void) | null = null;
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

    const prevRoomBtn = this.add
      .text(16, 504, '< Prev Room', {
        fontSize: '13px',
        color: '#93c5fd',
        backgroundColor: '#0f172acc',
        padding: { x: 6, y: 4 },
      })
      .setInteractive({ useHandCursor: true });

    prevRoomBtn.on('pointerdown', () => {
      void this.switchRoom(-1);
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
      void this.switchRoom(1);
    });

    const finishBtn = this.add
      .text(850, 504, '[ Finish ]', {
        fontSize: '13px',
        color: '#86efac',
        backgroundColor: '#0f172acc',
        padding: { x: 8, y: 4 },
      })
      .setInteractive({ useHandCursor: true });

    finishBtn.on('pointerdown', () => {
      void this.finishGame();
    });

    this.unsubscribe = runtimeState.subscribe((state) => {
      this.syncHud(state);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cancelPendingAction();
      this.unsubscribe?.();
      this.unsubscribe = null;
    });
  }

  private cancelPendingAction(): void {
    this.actionSeq += 1;
    if (this.pendingActionController) {
      this.pendingActionController.abort();
      this.pendingActionController = null;
    }
  }

  private async switchRoom(delta: number): Promise<void> {
    const state = runtimeState.getState();
    const targetIdx = state.currentRoomIndex + delta;
    const targetBundle = state.bundle?.rooms[targetIdx];
    if (!targetBundle) {
      return;
    }

    if (!state.session) {
      runtimeState.setRoomIndex(targetIdx);
      return;
    }

    this.cancelPendingAction();
    const seq = ++this.actionSeq;
    const controller = new AbortController();
    this.pendingActionController = controller;
    const sessionId = state.session.id;

    runtimeState.setActionStatus(`Entering ${targetBundle.room.name}...`);
    try {
      const updated = await gameplaySessionService.enterRoom(
        sessionId,
        targetBundle.room.id,
        { signal: controller.signal },
      );
      if (
        seq !== this.actionSeq ||
        controller.signal.aborted ||
        runtimeState.getState().session?.id !== sessionId
      ) {
        return;
      }
      this.pendingActionController = null;
      runtimeState.setActionStatus(null);
      runtimeState.setSession(updated);
      runtimeState.setRoomIndex(targetIdx);
    } catch (err) {
      if (seq !== this.actionSeq || controller.signal.aborted || isAbortError(err)) {
        return;
      }
      this.pendingActionController = null;
      runtimeState.setActionStatus(null);
      runtimeState.openObjectNotice({
        title: 'Room Locked',
        message: err instanceof ApiClientError ? err.message : 'Cannot enter this room yet.',
      });
    }
  }

  private async finishGame(): Promise<void> {
    const session = runtimeState.getState().session;
    if (!session) {
      return;
    }

    this.cancelPendingAction();
    const seq = ++this.actionSeq;
    const controller = new AbortController();
    this.pendingActionController = controller;
    const sessionId = session.id;

    runtimeState.setActionStatus('Finalizing escape room session...');
    try {
      const completed = await gameplaySessionService.completeSession(sessionId, {
        signal: controller.signal,
      });
      if (
        seq !== this.actionSeq ||
        controller.signal.aborted ||
        runtimeState.getState().session?.id !== sessionId
      ) {
        return;
      }
      runtimeState.setSession(completed);

      const results = await gameplaySessionService.getResults(sessionId, {
        signal: controller.signal,
      });
      if (
        seq !== this.actionSeq ||
        controller.signal.aborted ||
        runtimeState.getState().session?.id !== sessionId
      ) {
        return;
      }
      this.pendingActionController = null;
      runtimeState.setActionStatus(null);
      runtimeState.openObjectNotice({
        title: 'Escape Room Completed!',
        message: `Final Score: ${results.total_score} | Total XP: ${results.total_xp} | Challenges: ${results.challenges_completed}/${results.challenges_total}`,
      });
    } catch (err) {
      if (seq !== this.actionSeq || controller.signal.aborted || isAbortError(err)) {
        return;
      }
      this.pendingActionController = null;
      runtimeState.setActionStatus(null);
      runtimeState.openObjectNotice({
        title: 'Cannot Complete Game',
        message: err instanceof ApiClientError ? err.message : 'Complete all required challenges first.',
      });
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
    this.statsText?.setText(
      `Score: ${score} | XP: ${xp} | Challenges: ${solvedCount}/${allActiveChallenges.length}`,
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
}
