import Phaser from 'phaser';
import { ApiClientError, isAbortError } from '../api/client';
import { ASSET_MANIFEST, generatePlaceholderTextures } from '../assets/assets';
import { gameDataService } from '../services/gameDataService';
import { gameplaySessionService } from '../services/gameplaySessionService';
import { runtimeState } from '../services/runtimeState';
import { SCENE_KEYS } from './BootScene';

export class PreloadScene extends Phaser.Scene {
  private statusText: Phaser.GameObjects.Text | null = null;
  private retryButton: Phaser.GameObjects.Text | null = null;
  private backButton: Phaser.GameObjects.Text | null = null;
  private gameId: number | null = null;
  private loadController: AbortController | null = null;
  private loadSeq = 0;

  constructor() {
    super({ key: SCENE_KEYS.PRELOAD });
  }

  init(data?: { gameId?: number }): void {
    this.gameId = data?.gameId ?? (this.game.registry.get('gameId') as number | null) ?? null;
  }

  preload(): void {
    this.statusText = this.add
      .text(480, 250, 'Loading EduQuest assets & room data...', {
        fontSize: '18px',
        color: '#e2e8f0',
        align: 'center',
        wordWrap: { width: 720 },
      })
      .setOrigin(0.5);

    this.retryButton = this.add
      .text(410, 320, '[ Retry ]', {
        fontSize: '16px',
        color: '#ffffff',
        backgroundColor: '#2563eb',
        padding: { x: 14, y: 8 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    this.retryButton.on('pointerdown', () => {
      if (this.gameId !== null) {
        void this.loadGameData(this.gameId);
      }
    });

    this.backButton = this.add
      .text(550, 320, '[ Back to Games ]', {
        fontSize: '16px',
        color: '#f8fafc',
        backgroundColor: '#334155',
        padding: { x: 14, y: 8 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    this.backButton.on('pointerdown', () => {
      this.cancelPendingLoad();
      this.game.events.emit('exit-to-launcher');
    });

    for (const entry of ASSET_MANIFEST) {
      if (!entry.path.startsWith('/')) {
        continue;
      }
      this.load.image(entry.key, entry.path);
    }

    this.load.on('loaderror', () => {
      runtimeState.setError('Failed to load one or more game assets.');
    });
  }

  create(): void {
    generatePlaceholderTextures(this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cancelPendingLoad();
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.cancelPendingLoad();
    });

    if (this.gameId === null) {
      this.showErrorState('No game selected.', false);
      return;
    }

    void this.loadGameData(this.gameId);
  }

  private cancelPendingLoad(): void {
    this.loadSeq += 1;
    if (this.loadController) {
      this.loadController.abort();
      this.loadController = null;
    }
  }

  private showErrorState(message: string, allowRetry: boolean): void {
    runtimeState.setError(message);
    this.statusText?.setText(`Load Error: ${message}`).setColor('#fca5a5');
    this.retryButton?.setVisible(allowRetry);
    this.backButton?.setVisible(true);
  }

  private async loadGameData(gameId: number): Promise<void> {
    this.cancelPendingLoad();
    const seq = ++this.loadSeq;
    const controller = new AbortController();
    this.loadController = controller;

    runtimeState.setError(null);
    this.statusText?.setText('Loading EduQuest assets & room data...').setColor('#e2e8f0');
    this.retryButton?.setVisible(false);
    this.backButton?.setVisible(false);

    try {
      const [bundle, session] = await Promise.all([
        gameDataService.loadGameBundle(gameId, { signal: controller.signal }),
        gameplaySessionService.startOrResume(gameId, { signal: controller.signal }),
      ]);
      if (
        seq !== this.loadSeq ||
        controller.signal.aborted ||
        !this.scene.isActive(SCENE_KEYS.PRELOAD)
      ) {
        return;
      }

      this.loadController = null;
      runtimeState.setBundle(bundle, session);
      this.scene.start(SCENE_KEYS.WORLD);
    } catch (err) {
      if (
        seq !== this.loadSeq ||
        controller.signal.aborted ||
        isAbortError(err) ||
        !this.scene.isActive(SCENE_KEYS.PRELOAD)
      ) {
        return;
      }

      this.loadController = null;
      const message =
        err instanceof ApiClientError ? err.message : 'Unable to load game data from server.';
      this.showErrorState(message, true);
    }
  }
}
