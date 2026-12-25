import { authState } from './auth/authState';
import { phaserRuntime } from './runtime/PhaserRuntimeManager';
import { ChallengeModal } from './ui/ChallengeModal';
import { GameLauncherOverlay } from './ui/GameLauncherOverlay';
import { HudOverlays } from './ui/HudOverlays';
import { mountLoginOverlay } from './ui/LoginOverlay';

const authEl = document.getElementById('auth-overlay');
const launcherEl = document.getElementById('launcher-overlay');
const hudOverlayEl = document.getElementById('hud-overlay');
const challengeOverlayEl = document.getElementById('challenge-overlay');

let launcher: GameLauncherOverlay | null = null;
let challengeModal: ChallengeModal | null = null;
let hudOverlays: HudOverlays | null = null;

function returnToLauncher(): void {
  phaserRuntime.destroy();
  void launcher?.show();
}

if (challengeOverlayEl) {
  challengeModal = new ChallengeModal(challengeOverlayEl);
}

if (launcherEl) {
  launcher = new GameLauncherOverlay(launcherEl, (gameId) => {
    phaserRuntime.start('game-root', gameId, (reason) => {
      if (reason === 'game-unavailable' && hudOverlays) {
        phaserRuntime.destroy();
        hudOverlays.showGameUnavailable();
        return;
      }
      returnToLauncher();
    });
  });
}

if (hudOverlayEl) {
  hudOverlays = new HudOverlays(hudOverlayEl, returnToLauncher);
}

if (authEl) {
  mountLoginOverlay(
    authEl,
    () => {
      if (!phaserRuntime.isRunning()) {
        void launcher?.show();
      }
    },
    () => {
      phaserRuntime.destroy();
      launcher?.hide();
    },
  );
}

window.addEventListener('beforeunload', () => {
  phaserRuntime.destroy();
  challengeModal?.destroy();
  hudOverlays?.destroy();
});

export { authState, phaserRuntime };
