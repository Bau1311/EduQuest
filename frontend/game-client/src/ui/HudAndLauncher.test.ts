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
    const retryBtn = container.querySelector('[data-testid="launcher-retry"]') as HTMLButtonElement;
    expect(retryBtn).not.toBeNull();

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            {
              id: 7,
              course_id: 1,
              title: 'Recovered Room',
              description: null,
              status: 'published',
              version: 1,
              published_at: null,
            },
          ],
          meta: { current_page: 1, last_page: 1 },
        }),
        { status: 200 },
      ),
    );

    retryBtn.click();
    await vi.waitFor(() => {
      expect(container.textContent).toContain('Recovered Room');
    });
  });

  it('cancels in-flight launcher request on hide and ignores stale responses', async () => {
    let capturedSignal: AbortSignal | undefined;
    let resolveFirst: ((res: Response) => void) | null = null;

    fetchMock.mockImplementationOnce((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>((resolve) => {
        resolveFirst = resolve;
      });
    });

    const container = document.createElement('div');
    const launcher = new GameLauncherOverlay(container, vi.fn());
    const pendingShow = launcher.show();

    launcher.hide();
    expect(capturedSignal?.aborted).toBe(true);

    resolveFirst!(
      new Response(
        JSON.stringify({
          data: [
            {
              id: 99,
              course_id: 1,
              title: 'Stale Game',
              description: null,
              status: 'published',
              version: 1,
              published_at: null,
            },
          ],
        }),
        { status: 200 },
      ),
    );

    await pendingShow;
    expect(container.style.display).toBe('none');
    expect(container.textContent).toBe('');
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
