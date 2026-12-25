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

  it('fetches all pages for games, rooms, objects, and challenges using pagination metadata', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              { id: 1, course_id: 1, title: 'Game 1', description: null, status: 'published', version: 1, published_at: null },
            ],
            meta: { current_page: 1, last_page: 2, per_page: 1, total: 2 },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              { id: 2, course_id: 1, title: 'Game 2', description: null, status: 'published', version: 1, published_at: null },
              { id: 3, course_id: 1, title: 'Game 3', description: null, status: 'draft', version: 1, published_at: null },
            ],
            meta: { current_page: 2, last_page: 2, per_page: 1, total: 2 },
          }),
          { status: 200 },
        ),
      );

    const games = await gameDataService.listAvailableGames();
    expect(games.map((g) => g.id)).toEqual([1, 2]);
    expect(fetchMock).toHaveBeenNthCalledWith(1, 'http://127.0.0.1:8000/api/v1/games', expect.anything());
    expect(fetchMock).toHaveBeenNthCalledWith(2, 'http://127.0.0.1:8000/api/v1/games?page=2', expect.anything());

    fetchMock.mockReset();
    fetchMock.mockImplementation((url: string) => {
      if (url.endsWith('/games/1')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: { id: 1, course_id: 1, title: 'Game 1', description: null, status: 'published', version: 1, published_at: null },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/games/1/rooms')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [{ id: 20, game_id: 1, name: 'Room B', description: null, sort_order: 2, layout: null }],
              meta: { current_page: 1, last_page: 2, per_page: 1, total: 2 },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/games/1/rooms?page=2')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [{ id: 10, game_id: 1, name: 'Room A', description: null, sort_order: 1, layout: null }],
              meta: { current_page: 2, last_page: 2, per_page: 1, total: 2 },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/rooms/10/objects')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [{ id: 102, room_id: 10, type: 'key', name: 'Key 2', x: 10, y: 10, sort_order: 2, config: null }],
              meta: { current_page: 1, last_page: 2, per_page: 1, total: 2 },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/rooms/10/objects?page=2')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [{ id: 101, room_id: 10, type: 'door', name: 'Door 1', x: 20, y: 20, sort_order: 1, config: null }],
              meta: { current_page: 2, last_page: 2, per_page: 1, total: 2 },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/rooms/10/challenges')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [
                {
                  id: 202,
                  room_id: 10,
                  game_object_id: null,
                  type: 'text_answer',
                  title: 'C2',
                  description: null,
                  public_config: { prompt: 'Q2' },
                  secret_config: { answer: 'SECRET_2' },
                  sort_order: 2,
                  status: 'active',
                },
              ],
              meta: { current_page: 1, last_page: 2, per_page: 1, total: 2 },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/rooms/10/challenges?page=2')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [
                {
                  id: 201,
                  room_id: 10,
                  game_object_id: null,
                  type: 'text_answer',
                  title: 'C1',
                  description: null,
                  public_config: { prompt: 'Q1' },
                  secret_config: { answer: 'SECRET_1' },
                  sort_order: 1,
                  status: 'active',
                },
              ],
              meta: { current_page: 2, last_page: 2, per_page: 1, total: 2 },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/rooms/20/objects') || url.endsWith('/rooms/20/challenges')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [],
              meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 },
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    const bundle = await gameDataService.loadGameBundle(1);
    expect(bundle.rooms.map((r) => r.room.id)).toEqual([10, 20]);
    expect(bundle.rooms[0]?.objects.map((o) => o.id)).toEqual([101, 102]);
    expect(bundle.rooms[0]?.challenges.map((c) => c.id)).toEqual([201, 202]);
    for (const c of bundle.rooms[0]?.challenges ?? []) {
      expect((c as unknown as Record<string, unknown>).secret_config).toBeUndefined();
    }
  });

  it('rejects malformed responses and mid-pagination errors without returning partial bundles', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [],
          meta: { current_page: 2, last_page: 1 },
        }),
        { status: 200 },
      ),
    );

    await expect(gameDataService.listAvailableGames()).rejects.toMatchObject({
      status: 500,
      code: 'MALFORMED_RESPONSE',
    });

    fetchMock.mockReset();
    fetchMock.mockImplementation((url: string) => {
      if (url.endsWith('/games/1')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: { id: 1, course_id: 1, title: 'G', description: null, status: 'published', version: 1, published_at: null },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/games/1/rooms')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [{ id: 10, game_id: 1, name: 'R1', description: null, sort_order: 1, layout: null }],
              meta: { current_page: 1, last_page: 1 },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/rooms/10/objects')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [{ id: 101, room_id: 10, type: 'key', name: 'K1', x: 0, y: 0, sort_order: 1, config: null }],
              meta: { current_page: 1, last_page: 2 },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/rooms/10/objects?page=2')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ error: { code: 'SERVER_ERROR', message: 'Page 2 failed' } }),
            { status: 500 },
          ),
        );
      }
      if (url.endsWith('/rooms/10/challenges')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: 'not-an-array' }), { status: 200 }),
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    await expect(gameDataService.loadGameBundle(1)).rejects.toBeInstanceOf(ApiClientError);
  });
});
