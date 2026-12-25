import Phaser from 'phaser';
import { createGameConfig } from '../config/gameConfig';
import { runtimeState } from '../services/runtimeState';

export class PhaserRuntimeManager {
  private game: Phaser.Game | null = null;
  private activeGameId: number | null = null;

  isRunning(): boolean {
    return this.game !== null;
  }

  getActiveGameId(): number | null {
    return this.activeGameId;
  }

  start(parent: string | HTMLElement, gameId: number, onExitToLauncher?: () => void): void {
    if (this.game !== null) {
      this.destroy();
    }

    this.activeGameId = gameId;
    if (typeof parent === 'string' && typeof document !== 'undefined') {
      const host = document.getElementById(parent);
      if (host) host.innerHTML = '';
    } else if (typeof parent !== 'string') {
      parent.innerHTML = '';
    }
    const config = createGameConfig(parent);
    this.game = new Phaser.Game(config);
    this.game.registry.set('gameId', gameId);
    if (onExitToLauncher && this.game.events) {
      this.game.events.once('exit-to-launcher', onExitToLauncher);
    }
  }

  destroy(): void {
    if (this.game !== null) {
      this.game.destroy(true);
      this.game = null;
    }
    this.activeGameId = null;
    runtimeState.reset();
  }
}

export const phaserRuntime = new PhaserRuntimeManager();
