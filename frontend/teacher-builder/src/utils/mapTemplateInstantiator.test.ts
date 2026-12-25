// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getMapTemplateById } from '../catalog/mapTemplates';
import { useAuthStore } from '../stores/authStore';
import { TEMPLATE_PLACEHOLDER_KEY } from './challengePlaceholder';
import {
  createMapInstantiationState,
  runMapInstantiation,
} from './mapTemplateInstantiator';
import { verifyGamePublishReadiness } from './publishGuard';

describe('Phase 5.5: mapTemplateInstantiator', () => {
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
    fetchMock.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('creates Game draft, Rooms, Objects, and Challenges sequentially with accurate payloads and placeholder markers', async () => {
    const template = getMapTemplateById('forest-ancient-cave')!;
    const state = createMapInstantiationState(template, 5, 'Cuộc phiêu lưu rừng xanh', 'Mô tả tùy chỉnh');

    const calls: Array<{ path: string; body: Record<string, unknown> }> = [];
    let nextGameId = 100;
    let nextRoomId = 200;
    let nextObjectId = 300;
    let nextChallengeId = 400;

    fetchMock.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      calls.push({ path, body });

      if (path === '/courses/5/games') {
        return Response.json({ data: { id: nextGameId++, course_id: 5, title: body.title, status: 'draft' } }, { status: 201 });
      }
      if (path.endsWith('/rooms')) {
        return Response.json({ data: { id: nextRoomId++, game_id: 100, ...body } }, { status: 201 });
      }
      if (path.endsWith('/objects')) {
        return Response.json({ data: { id: nextObjectId++, ...body } }, { status: 201 });
      }
      if (path.endsWith('/challenges')) {
        return Response.json({ data: { id: nextChallengeId++, ...body } }, { status: 201 });
      }
      throw new Error(`Unexpected path: ${path}`);
    });

    const gameId = await runMapInstantiation(template, state);
    expect(gameId).toBe(100);
    expect(state.operationStatus).toBe('completed');
    expect(calls.some((c) => c.path.includes('/publish'))).toBe(false);

    // Game payload must not include course_id, status, version, published_at
    const gameCall = calls.find((c) => c.path === '/courses/5/games')!;
    expect(gameCall.body).toEqual({
      title: 'Cuộc phiêu lưu rừng xanh',
      description: 'Mô tả tùy chỉnh',
    });

    // Rooms preserve sort_order and layout
    const roomCalls = calls.filter((c) => c.path === '/games/100/rooms');
    expect(roomCalls).toHaveLength(2);
    expect(roomCalls[0]!.body.sort_order).toBe(1);
    expect(roomCalls[1]!.body.sort_order).toBe(2);
    expect((roomCalls[1]!.body.layout as Record<string, unknown>).requires_previous_room).toBe(true);

    // Objects never send presetId
    const objectCalls = calls.filter((c) => c.path.endsWith('/objects'));
    expect(objectCalls).toHaveLength(template.rooms.reduce((sum, r) => sum + r.objects.length, 0));
    for (const oc of objectCalls) {
      expect('presetId' in oc.body).toBe(false);
    }

    // Challenges resolve linked game_object_id, use placeholder marker, and preserve required_item_key semantics
    const challengeCalls = calls.filter((c) => c.path.endsWith('/challenges'));
    expect(challengeCalls).toHaveLength(3);
    for (const cc of challengeCalls) {
      const secret = cc.body.secret_config as Record<string, unknown>;
      expect(secret[TEMPLATE_PLACEHOLDER_KEY]).toBe(true);
    }

    // item_interaction challenge on forest-gate must reference the created forest-gate object id and required_item_key: ancient_stone_key
    const gateObjectIndex = template.rooms[0]!.objects.findIndex((o) => o.key === 'forest-gate');
    const gateChallenge = challengeCalls[1]!;
    expect(gateChallenge.body.game_object_id).toBe(300 + gateObjectIndex);
    expect((gateChallenge.body.secret_config as Record<string, unknown>).required_item_key).toBe('ancient_stone_key');

    // Publish Guard must block publishing this newly instantiated game
    fetchMock.mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      if (path === '/games/100/rooms') {
        return Response.json({
          data: [
            { id: 200, game_id: 100, name: 'Khu rừng', sort_order: 1 },
            { id: 201, game_id: 100, name: 'Hang động cổ', sort_order: 2 },
          ],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 2 },
        });
      }
      if (path === '/rooms/200/challenges') {
        return Response.json({
          data: [
            { id: 400, room_id: 200, type: 'text_answer', title: 'C1', secret_config: challengeCalls[0]!.body.secret_config },
          ],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 },
        });
      }
      if (path === '/rooms/201/challenges') {
        return Response.json({
          data: [],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 },
        });
      }
      throw new Error(`Unexpected path: ${path}`);
    });
    const guard = await verifyGamePublishReadiness(100);
    expect(guard.allowed).toBe(false);
  });

  it('retries cleanly after pre-mutation 422 and 403 errors without duplicating created resources', async () => {
    const template = getMapTemplateById('school-secret-library')!;
    const state = createMapInstantiationState(template, 1, 'Lớp học số');

    const createdPaths: string[] = [];
    let failRoom2With422 = true;
    let failChallengeWith403 = true;
    let ids = 10;

    fetchMock.mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      if (path === '/games/11/rooms' && createdPaths.includes('/games/11/rooms') && failRoom2With422) {
        failRoom2With422 = false;
        return Response.json({ error: { code: 'VALIDATION_ERROR', message: 'Room 2 error' } }, { status: 422 });
      }
      if (path.endsWith('/challenges') && failChallengeWith403) {
        failChallengeWith403 = false;
        return Response.json({ error: { code: 'FORBIDDEN', message: 'Forbidden before mutation' } }, { status: 403 });
      }
      createdPaths.push(path);
      return Response.json({ data: { id: ++ids } }, { status: 201 });
    });

    // Attempt 1 fails with 403 on Challenge in Room 1
    await expect(runMapInstantiation(template, state)).rejects.toThrow();
    expect(state.operationStatus).toBe('retryable_error');
    expect(state.createdGameId).toBe(11);
    expect(state.createdRoomIds['classroom']).toBe(12);

    // Attempt 2 skips Game + Room 1 + Objects 1, creates Challenges 1, fails with 422 on Room 2
    await expect(runMapInstantiation(template, state)).rejects.toThrow();
    expect(state.operationStatus).toBe('retryable_error');

    // Attempt 3 completes without re-creating Game or Room 1
    const gameId = await runMapInstantiation(template, state);
    expect(gameId).toBe(11);
    expect(state.operationStatus).toBe('completed');
    expect(createdPaths.filter((p) => p === '/courses/1/games')).toHaveLength(1);
    expect(createdPaths.filter((p) => p === '/games/11/rooms')).toHaveLength(2);
  });

  it.each([
    { label: 'HTTP 400', error: () => Response.json({ error: { message: 'Bad request' } }, { status: 400 }) },
    { label: 'HTTP 429', error: () => Response.json({ error: { message: 'Too many requests' } }, { status: 429 }) },
    { label: 'HTTP 500', error: () => Response.json({ error: { message: 'Server error' } }, { status: 500 }) },
    { label: 'HTTP 502', error: () => Response.json({ error: { message: 'Bad gateway' } }, { status: 502 }) },
    { label: 'HTTP 503', error: () => Response.json({ error: { message: 'Service unavailable' } }, { status: 503 }) },
    { label: 'HTTP 504', error: () => Response.json({ error: { message: 'Gateway timeout' } }, { status: 504 }) },
  ])('marks $label as ambiguous and blocks retry POST', async ({ error }) => {
    const template = getMapTemplateById('school-secret-library')!;
    const state = createMapInstantiationState(template, 1, 'Game ambiguous');

    fetchMock
      .mockResolvedValueOnce(Response.json({ data: { id: 60 } }, { status: 201 }))
      .mockResolvedValueOnce(error());

    await expect(runMapInstantiation(template, state)).rejects.toThrow();
    expect(state.operationStatus).toBe('ambiguous');
    expect(state.createdGameId).toBe(60);

    const callsAfterFailure = fetchMock.mock.calls.length;
    expect(callsAfterFailure).toBe(2);

    await expect(runMapInstantiation(template, state)).rejects.toThrow(/ambiguous/i);
    expect(fetchMock.mock.calls.length).toBe(callsAfterFailure);
  });

  it.each([
    { status: 401, code: 'UNAUTHENTICATED', message: 'Token expired' },
    { status: 404, code: 'NOT_FOUND', message: 'Parent room not found' },
    { status: 409, code: 'GAME_NOT_EDITABLE', message: 'Game not draft' },
  ])('retries cleanly after pre-mutation HTTP $status without duplicating created resources', async ({ status, code, message }) => {
    const template = getMapTemplateById('school-secret-library')!;
    const state = createMapInstantiationState(template, 1, 'Retry status test');

    const postPaths: string[] = [];
    let failFirstObjectOnce = true;
    let ids = 70;

    fetchMock.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      if (path === '/auth/login') {
        return Response.json({
          data: {
            token: 'refreshed-token',
            expires_at: new Date(Date.now() + 3600_000).toISOString(),
            user: { id: 2, name: 'Teacher', role: 'teacher', status: 'active' },
          },
        });
      }
      if (init?.method === 'POST') {
        postPaths.push(path);
        if (path.endsWith('/objects') && failFirstObjectOnce) {
          failFirstObjectOnce = false;
          return Response.json({ error: { code, message } }, { status });
        }
        return Response.json({ data: { id: ++ids } }, { status: 201 });
      }
      throw new Error(`Unexpected ${init?.method} ${path}`);
    });

    await expect(runMapInstantiation(template, state)).rejects.toThrow();
    expect(state.operationStatus).toBe('retryable_error');
    expect(state.createdGameId).toBe(71);
    expect(state.createdRoomIds['classroom']).toBe(72);
    expect(postPaths).toEqual(['/courses/1/games', '/games/71/rooms', '/rooms/72/objects']);

    if (status === 401) {
      await useAuthStore().login('t@eduquest.test', 'StrongPass123!');
    }

    const gameId = await runMapInstantiation(template, state);
    expect(gameId).toBe(71);
    expect(state.operationStatus).toBe('completed');
    expect(postPaths.filter((p) => p === '/courses/1/games')).toHaveLength(1);
    expect(postPaths.filter((p) => p === '/games/71/rooms')).toHaveLength(2);
    const expectedObjects = template.rooms.reduce((sum, r) => sum + r.objects.length, 0) + 1;
    expect(postPaths.filter((p) => p.endsWith('/objects'))).toHaveLength(expectedObjects);
  });

  it('marks network error and unknown error as ambiguous and blocks retry POST', async () => {
    const template = getMapTemplateById('school-secret-library')!;
    const stateNet = createMapInstantiationState(template, 1, 'Game network');

    fetchMock
      .mockResolvedValueOnce(Response.json({ data: { id: 50 } }, { status: 201 }))
      .mockRejectedValueOnce(new TypeError('Network timeout'));

    await expect(runMapInstantiation(template, stateNet)).rejects.toThrow('Network timeout');
    expect(stateNet.operationStatus).toBe('ambiguous');
    expect(stateNet.createdGameId).toBe(50);

    const netCalls = fetchMock.mock.calls.length;
    await expect(runMapInstantiation(template, stateNet)).rejects.toThrow(/ambiguous/i);
    expect(fetchMock.mock.calls.length).toBe(netCalls);

    const stateUnknown = createMapInstantiationState(template, 1, 'Game unknown');
    fetchMock.mockRejectedValueOnce('Unexpected non-Error rejection');
    await expect(runMapInstantiation(template, stateUnknown)).rejects.toBe('Unexpected non-Error rejection');
    expect(stateUnknown.operationStatus).toBe('ambiguous');

    const unknownCalls = fetchMock.mock.calls.length;
    await expect(runMapInstantiation(template, stateUnknown)).rejects.toThrow(/ambiguous/i);
    expect(fetchMock.mock.calls.length).toBe(unknownCalls);
  });
});
