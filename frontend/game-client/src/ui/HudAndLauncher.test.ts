// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runtimeState } from '../services/runtimeState';
import { GameLauncherOverlay } from './GameLauncherOverlay';
import { HudOverlays } from './HudOverlays';

describe('Phase 5.5: GameLauncherOverlay & HudOverlays', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    runtimeState.reset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('lists published games and launches selected game', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            {
              id: 5,
              course_id: 1,
              title: 'Cipher Room',
              description: 'Solve ciphers',
              status: 'published',
              version: 1,
              published_at: null,
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const container = document.createElement('div');
    const onSelect = vi.fn();
    const launcher = new GameLauncherOverlay(container, onSelect);
    await launcher.show();

    expect(container.textContent).toContain('Cipher Room');
    (container.querySelector('[data-testid="play-game-5"]') as HTMLButtonElement).click();
    expect(onSelect).toHaveBeenCalledWith(5);
  });

  it('shows retry button when game launcher API fails', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: 'SERVER_ERROR', message: 'Backend down' } }), {
        status: 500,
      }),
    );

    const container = document.createElement('div');
    const launcher = new GameLauncherOverlay(container, vi.fn());
    await launcher.show();

    expect(container.textContent).toContain('Backend down');
    expect(container.querySelector('[data-testid="launcher-retry"]')).not.toBeNull();
  });

  it('renders pause menu, resumes, and triggers exit callback', () => {
    const container = document.createElement('div');
    const onExit = vi.fn();
    const overlays = new HudOverlays(container, onExit);

    runtimeState.setPaused(true);
    expect(container.textContent).toContain('Game Paused');

    (container.querySelector('[data-testid="pause-resume"]') as HTMLButtonElement).click();
    expect(runtimeState.getState().isPaused).toBe(false);

    runtimeState.setPaused(true);
    (container.querySelector('[data-testid="pause-exit"]') as HTMLButtonElement).click();
    expect(onExit).toHaveBeenCalledTimes(1);

    overlays.destroy();
  });
});
