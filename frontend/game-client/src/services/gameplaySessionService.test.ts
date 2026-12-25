// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../api/client';
import { authState } from '../auth/authState';
import { gameplaySessionService } from './gameplaySessionService';
import { runtimeState } from './runtimeState';

describe('Phase 10 G1: gameplaySessionService & session resume', () => {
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

  it('resumes at server-authoritative current_room_id when bundle is loaded', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            id: 501,
            user_id: 9,
            game_id: 1,
            current_room_id: 12,
            status: 'active',
            total_score: 100,
            total_xp: 50,
            started_at: '2026-01-01T00:00:00Z',
            expires_at: null,
            completed_at: null,
            completed_challenge_ids: [30],
            inventory_items: [],
            unlocks: [],
            rewards: [],
          },
        }),
        { status: 200 },
      ),
    );

    const session = await gameplaySessionService.startOrResume(1);
    runtimeState.setBundle(
      {
        game: {
          id: 1,
          course_id: 1,
          title: 'Test Game',
          description: null,
          status: 'published',
          version: 1,
          published_at: null,
        },
        rooms: [
          {
            room: { id: 11, game_id: 1, name: 'Room 1', description: null, sort_order: 1, layout: null },
            objects: [],
            challenges: [],
          },
          {
            room: { id: 12, game_id: 1, name: 'Room 2', description: null, sort_order: 2, layout: null },
            objects: [],
            challenges: [],
          },
        ],
      },
      session,
    );

    expect(runtimeState.getState().currentRoomIndex).toBe(1);
    expect(runtimeState.getCurrentRoomBundle()?.room.id).toBe(12);
  });

  it('handles 401 unauthorized, timeout, and safe retry on session start', async () => {
    const unauthorizedSpy = vi.spyOn(authState, 'handleUnauthorized');

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'Token expired.' } }),
        { status: 401 },
      ),
    );

    await expect(gameplaySessionService.startOrResume(1)).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
    });
    expect(unauthorizedSpy).toHaveBeenCalledTimes(1);

    fetchMock.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
    await expect(gameplaySessionService.startOrResume(1)).rejects.toMatchObject({
      status: 408,
      code: 'REQUEST_TIMEOUT',
    });

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            id: 502,
            user_id: 9,
            game_id: 1,
            current_room_id: 11,
            status: 'active',
            total_score: 0,
            total_xp: 0,
            started_at: null,
            expires_at: null,
            completed_at: null,
            completed_challenge_ids: [],
            inventory_items: [],
            unlocks: [],
            rewards: [],
          },
        }),
        { status: 200 },
      ),
    );

    const retried = await gameplaySessionService.startOrResume(1);
    expect(retried.id).toBe(502);
  });

  it('throws MALFORMED_RESPONSE when session payload is invalid', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ data: null }), { status: 200 }));

    await expect(gameplaySessionService.startOrResume(1)).rejects.toBeInstanceOf(ApiClientError);
  });
});
