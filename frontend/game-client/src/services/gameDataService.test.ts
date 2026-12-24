// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../api/client';
import { gameDataService } from './gameDataService';

describe('Phase 5.1: gameDataService', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('filters published games and loads sorted rooms/objects/challenges without secret fields', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            { id: 1, course_id: 1, title: 'Published', description: null, status: 'published', version: 1, published_at: null },
            { id: 2, course_id: 1, title: 'Draft', description: null, status: 'draft', version: 1, published_at: null },
          ],
        }),
        { status: 200 },
      ),
    );

    const games = await gameDataService.listAvailableGames();
    expect(games).toHaveLength(1);
    expect(games[0]?.id).toBe(1);

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: { id: 1, course_id: 1, title: 'Published', description: null, status: 'published', version: 1, published_at: null },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              { id: 12, game_id: 1, name: 'Room 2', description: null, sort_order: 2, layout: null },
              { id: 11, game_id: 1, name: 'Room 1', description: null, sort_order: 1, layout: null },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: 50,
                room_id: 11,
                game_object_id: null,
                type: 'multiple_choice',
                title: 'Quiz',
                description: null,
                public_config: { prompt: 'Q?' },
                secret_config: { correct_answer: 'SHOULD_NOT_KEEP' },
                sort_order: 1,
                status: 'active',
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] }), { status: 200 }));

    const bundle = await gameDataService.loadGameBundle(1);
    expect(bundle.rooms[0]?.room.name).toBe('Room 1');
    const challenge = bundle.rooms[0]?.challenges[0] as unknown as Record<string, unknown>;
    expect(challenge.secret_config).toBeUndefined();
  });

  it('throws ApiClientError on 403 or network error', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Not enrolled.' } }), { status: 403 }),
    );

    await expect(gameDataService.listAvailableGames()).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    });

    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(gameDataService.listAvailableGames()).rejects.toBeInstanceOf(ApiClientError);
  });
});
