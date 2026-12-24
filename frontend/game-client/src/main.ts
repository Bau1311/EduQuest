import { authState } from './auth/authState';
import { phaserRuntime } from './runtime/PhaserRuntimeManager';
import { mountLoginOverlay } from './ui/LoginOverlay';

const overlayEl = document.getElementById('auth-overlay');

if (overlayEl) {
  mountLoginOverlay(
    overlayEl,
    () => {
      // Game selection & launcher UI will be wired in Phase 5.5
    },
    () => {
      phaserRuntime.destroy();
    },
  );
}

window.addEventListener('beforeunload', () => {
  phaserRuntime.destroy();
});

export { authState, phaserRuntime };
