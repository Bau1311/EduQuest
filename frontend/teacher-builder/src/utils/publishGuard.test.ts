// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../stores/authStore';
import { withPlaceholderMarker } from './challengePlaceholder';
import { verifyGamePublishReadiness } from './publishGuard';

describe('Phase 4.2: verifyGamePublishReadiness (Publish Guard)', () => {
  const fetchMock = vi.fn();

  beforeEach(async () => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    useAuthStore().resetForTesting();
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: {
          token: 'teacher-token',
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          user: { id: 2, name: 'Teacher', role: 'teacher', status: 'active' },
        },
      }),
    );
    await useAuthStore().login('t@eduquest.test', 'StrongPass123!');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('blocks publish when any room has a placeholder challenge', async () => {
    fetchMock.mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      if (path === '/games/7/rooms') {
        return Response.json({
          data: [
            { id: 1, game_id: 7, name: 'Phòng 1', sort_order: 1 },
            { id: 2, game_id: 7, name: 'Phòng 2', sort_order: 2 },
          ],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 2 },
        });
      }
      if (path === '/rooms/1/challenges') {
        return Response.json({
          data: [{ id: 10, room_id: 1, type: 'text_answer', title: 'Câu 1', secret_config: { correct_answer: 'Đúng' } }],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 },
        });
      }
      if (path === '/rooms/2/challenges') {
        return Response.json({
          data: [
            {
              id: 20,
              room_id: 2,
              type: 'multiple_choice',
              title: 'Câu 2',
              secret_config: withPlaceholderMarker({ correct_answer: 'A' }),
            },
          ],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 },
        });
      }
      return Response.json({}, { status: 404 });
    });

    const result = await verifyGamePublishReadiness(7);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toBe('incomplete_challenges');
      expect(result.incomplete).toHaveLength(1);
      expect(result.incomplete[0]).toMatchObject({ roomId: 2, roomName: 'Phòng 2', challengeId: 20 });
    }
  });

  it('fails closed when challenge API returns an error', async () => {
    fetchMock.mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      if (path === '/games/7/rooms') {
        return Response.json({
          data: [{ id: 1, game_id: 7, name: 'Phòng 1', sort_order: 1 }],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 },
        });
      }
      return Response.json({ error: { code: 'SERVER_ERROR', message: 'DB error' } }, { status: 500 });
    });

    const result = await verifyGamePublishReadiness(7);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toBe('verification_failed');
    }
  });

  it('allows publish when all challenges are configured or game has no challenges', async () => {
    fetchMock.mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      if (path === '/games/7/rooms') {
        return Response.json({
          data: [{ id: 1, game_id: 7, name: 'Phòng 1', sort_order: 1 }],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 },
        });
      }
      return Response.json({
        data: [{ id: 10, room_id: 1, type: 'text_answer', title: 'Câu 1', secret_config: { correct_answer: '42' } }],
        meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 },
      });
    });

    const result = await verifyGamePublishReadiness(7);
    expect(result).toEqual({ allowed: true, incomplete: [] });
  });
});
