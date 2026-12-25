import Phaser from 'phaser';
import { ApiClientError, isAbortError } from '../api/client';
import {
  ASSET_MANIFEST,
  generatePlaceholderTextures,
  queueManifestAssets,
} from '../assets/assets';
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
  private isShuttingDown = false;

  constructor() {
    super({ key: SCENE_KEYS.PRELOAD });
  }

  init(data?: { gameId?: number }): void {
    this.isShuttingDown = false;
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

    queueManifestAssets(this, ASSET_MANIFEST);
  }

  create(): void {
    try {
      generatePlaceholderTextures(this);
    } catch {
      // Continue with fallback textures if procedural sheet generation fails
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.isShuttingDown = true;
      this.cancelPendingLoad();
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.isShuttingDown = true;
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

    const timeoutId = globalThis.setTimeout(() => {
      controller.abort();
      if (seq === this.loadSeq && this.scene.isActive(SCENE_KEYS.PRELOAD)) {
        this.loadController = null;
        this.showErrorState('Loading timed out. Please retry.', true);
      }
    }, 15_000);

    try {
      const [session, bundle] = await Promise.all([
        gameplaySessionService.startOrResume(gameId, {
          signal: controller.signal,
        }),
        gameDataService.loadGameBundle(gameId, {
          signal: controller.signal,
        }),
      ]);
      globalThis.clearTimeout(timeoutId);
      if (this.isShuttingDown || seq !== this.loadSeq || controller.signal.aborted) {
        return;
      }

      this.loadController = null;
      this.statusText?.setText('Entering game world...');
      runtimeState.setBundle(bundle, session);
      this.scene.start(SCENE_KEYS.WORLD);
    } catch (err) {
      globalThis.clearTimeout(timeoutId);
      if (this.isShuttingDown || seq !== this.loadSeq) {
        return;
      }

      this.loadController = null;
      if (controller.signal.aborted || isAbortError(err)) {
        this.showErrorState('Loading was interrupted. Please retry.', true);
        return;
      }

      const message =
        err instanceof ApiClientError ? err.message : 'Unable to load game data from server.';
      this.showErrorState(message, true);
    }
  }
}
