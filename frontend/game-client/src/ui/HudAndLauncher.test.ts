// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authState } from '../auth/authState';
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

  it('lists published games, shows student name, and launches selected game', async () => {
    vi.spyOn(authState, 'getUser').mockReturnValue({
      id: 3,
      name: 'Nguyen Van A',
      email: 'student@eduquest.test',
      role: 'student',
      status: 'active',
      last_login_at: null,
    });

    fetchMock.mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      if (path.startsWith('/sessions')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 10,
                user_id: 3,
                game_id: 5,
                current_room_id: 1,
                status: 'completed',
                total_score: 250,
                total_xp: 120,
                started_at: null,
                expires_at: null,
                completed_at: null,
                completed_challenge_ids: [],
                inventory_items: [],
                unlocks: [],
                reward_grants: [],
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(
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
      );
    });

    const container = document.createElement('div');
    const onSelect = vi.fn();
    const launcher = new GameLauncherOverlay(container, onSelect);
    await launcher.show();

    expect(container.textContent).toContain('Nguyen Van A');
    expect(container.textContent).toContain('250');
    expect(container.textContent).toContain('120');
    expect(container.textContent).toContain('Cipher Room');

    fetchMock.mockImplementationOnce(async () =>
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
            {
              id: 9,
              course_id: 1,
              title: 'Newly Published Room',
              description: 'Fresh game',
              status: 'published',
              version: 1,
              published_at: null,
            },
          ],
        }),
        { status: 200 },
      ),
    ).mockImplementationOnce(async () => new Response(JSON.stringify({ data: [] }), { status: 200 }));
    (container.querySelector('[data-testid="launcher-refresh"]') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(container.textContent).toContain('Newly Published Room');
    });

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

  it('shows a room closure notice and returns to the game list on request', () => {
    const container = document.createElement('div');
    const onExit = vi.fn(() => runtimeState.reset());
    const overlays = new HudOverlays(container, onExit);

    overlays.showGameUnavailable();
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Giảng viên có thể đã đóng phòng để chỉnh sửa');
    const button = dialog?.querySelector('button');
    expect(button?.textContent).toBe('Về trang chủ');
    expect(onExit).not.toHaveBeenCalled();

    button?.click();
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(container.style.display).toBe('none');

    overlays.destroy();
  });

  it('renders Quest Tracker with authoritative solved/pending status and toggles cleanly with Inventory', () => {
    const container = document.createElement('div');
    const overlays = new HudOverlays(container, vi.fn());

    runtimeState.setBundle(
      {
        game: {
          id: 1,
          course_id: 1,
          title: 'Lab Escape',
          description: null,
          status: 'published',
          version: 1,
          published_at: null,
        },
        rooms: [
          {
            room: { id: 10, game_id: 1, name: 'Atrium', description: null, sort_order: 1, layout: null },
            objects: [],
            challenges: [
              {
                id: 100,
                room_id: 10,
                game_object_id: null,
                type: 'text_answer',
                title: 'Unlock Terminal',
                description: null,
                public_config: { prompt: 'Enter code' },
                sort_order: 1,
                status: 'active',
              },
              {
                id: 101,
                room_id: 10,
                game_object_id: null,
                type: 'multiple_choice',
                title: 'Inspect Plaque',
                description: null,
                public_config: { prompt: 'Pick one', options: ['A', 'B'] },
                sort_order: 2,
                status: 'active',
              },
            ],
          },
        ],
      },
      {
        id: 50,
        user_id: 1,
        game_id: 1,
        current_room_id: 10,
        status: 'active',
        total_score: 120,
        total_xp: 60,
        started_at: null,
        expires_at: null,
        completed_at: null,
        completed_challenge_ids: [100],
        inventory_items: [],
        unlocks: [],
        rewards: [],
      },
    );

    runtimeState.setQuestLogOpen(true);
    expect(container.querySelector('[data-testid="quest-tracker"]')).not.toBeNull();
    expect(container.textContent).toContain('[Solved] Unlock Terminal');
    expect(container.textContent).toContain('[Pending] Inspect Plaque');
    expect(container.textContent).toContain('Score: 120 | XP: 60');

    // Opening inventory closes quest tracker automatically
    runtimeState.setInventoryOpen(true);
    expect(runtimeState.getState().isQuestLogOpen).toBe(false);
    expect(container.querySelector('[data-testid="inventory-drawer"]')).not.toBeNull();

    overlays.destroy();
  });
});
