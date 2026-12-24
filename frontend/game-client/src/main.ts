import Phaser from 'phaser';
import { gameConfig } from './config/gameConfig';
import { SCENE_KEYS } from './scenes/BootScene';
import { mountLoginOverlay } from './ui/LoginOverlay';

const game = new Phaser.Game(gameConfig);
const overlayEl = document.getElementById('auth-overlay');

if (overlayEl) {
  mountLoginOverlay(
    overlayEl,
    () => {
      if (!game.scene.isActive(SCENE_KEYS.WORLD) && !game.scene.isActive(SCENE_KEYS.PRELOAD)) {
        game.scene.start(SCENE_KEYS.PRELOAD);
      }
    },
    () => {
      game.scene.stop(SCENE_KEYS.HUD);
      game.scene.stop(SCENE_KEYS.WORLD);
      game.scene.stop(SCENE_KEYS.PRELOAD);
    },
  );
}
