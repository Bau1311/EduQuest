import Phaser from 'phaser';
import { ApiClientError } from '../api/client';
import { ASSET_MANIFEST, generatePlaceholderTextures } from '../assets/assets';
import { gameDataService } from '../services/gameDataService';
import { gameplaySessionService } from '../services/gameplaySessionService';
import { runtimeState } from '../services/runtimeState';
import { SCENE_KEYS } from './BootScene';

export class PreloadScene extends Phaser.Scene {
  private statusText: Phaser.GameObjects.Text | null = null;
  private gameId: number | null = null;

  constructor() {
    super({ key: SCENE_KEYS.PRELOAD });
  }

  init(data?: { gameId?: number }): void {
    this.gameId = data?.gameId ?? (this.game.registry.get('gameId') as number | null) ?? null;
  }

  preload(): void {
    this.statusText = this.add
      .text(480, 270, 'Loading EduQuest assets & room data...', {
        fontSize: '18px',
        color: '#e2e8f0',
      })
      .setOrigin(0.5);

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

    if (this.gameId === null) {
      runtimeState.setError('No game selected.');
      return;
    }

    void this.loadGameData(this.gameId);
  }

  private async loadGameData(gameId: number): Promise<void> {
    try {
      const [bundle, session] = await Promise.all([
        gameDataService.loadGameBundle(gameId),
        gameplaySessionService.startOrResume(gameId),
      ]);
      if (!this.scene.isActive(SCENE_KEYS.PRELOAD)) {
        return;
      }

      runtimeState.setBundle(bundle, session);
      this.scene.start(SCENE_KEYS.WORLD);
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : 'Unable to load game data from server.';
      runtimeState.setError(message);
      this.statusText?.setText(`Load Error: ${message}`).setColor('#fca5a5');
    }
  }
}
