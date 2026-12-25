// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getGameTemplateById } from '../catalog/gameTemplates';
import { useAuthStore } from '../stores/authStore';
import { createInstantiationState, runTemplateInstantiation } from './templateInstantiator';

describe('Phase 4: templateInstantiator', () => {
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

  it('creates draft game, rooms, objects, and challenges sequentially without publishing', async () => {
    let nextId = 100;
    const calls: string[] = [];
    fetchMock.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      calls.push(`${init?.method ?? 'GET'} ${path}`);
      return Response.json({ data: { id: ++nextId, status: 'draft' } }, { status: 201 });
    });

    const template = getGameTemplateById('escape-mystery')!;
    const state = createInstantiationState(template, 5, 'My Escape Game');
    const gameId = await runTemplateInstantiation(template, state);

    expect(gameId).toBe(101);
    expect(state.completed).toBe(true);
    expect(Object.keys(state.createdRoomIds)).toHaveLength(2);
    expect(Object.keys(state.createdObjectIdsByRoomAndKey)).toHaveLength(4);
    expect(Object.keys(state.createdChallengeIds)).toHaveLength(3);
    expect(calls.some((c) => c.includes('/publish'))).toBe(false);
    expect(calls[0]).toBe('POST /courses/5/games');
  });

  it('resumes from failed step on retry without duplicating already-created resources', async () => {
    let nextId = 200;
    let failRoom2 = true;
    const createdRooms: string[] = [];
    const createdObjects: string[] = [];

    fetchMock.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      const body = JSON.parse(String(init?.body ?? '{}'));
      if (path.endsWith('/rooms')) {
        if (body.name === 'Phòng Bí Mật' && failRoom2) {
          return Response.json({ error: { code: 'SERVER_ERROR', message: 'Room creation failed' } }, { status: 500 });
        }
        createdRooms.push(body.name);
      }
      if (path.endsWith('/objects')) {
        createdObjects.push(body.name);
      }
      return Response.json({ data: { id: ++nextId, status: 'draft' } }, { status: 201 });
    });

    const template = getGameTemplateById('escape-mystery')!;
    const state = createInstantiationState(template, 5, 'Retry Test');

    await expect(runTemplateInstantiation(template, state)).rejects.toBeDefined();
    expect(state.completed).toBe(false);
    expect(state.createdGameId).toBe(201);
    expect(createdRooms).toEqual(['Phòng Khởi Đầu']);
    expect(createdObjects).toHaveLength(3);
    expect(state.steps.find((s) => s.key === 'room:room-2')?.status).toBe('failed');

    // Retry should NOT re-create Game or Room 1 or Room 1 objects
    failRoom2 = false;
    const gameId = await runTemplateInstantiation(template, state);
    expect(gameId).toBe(201);
    expect(state.completed).toBe(true);
    expect(createdRooms).toEqual(['Phòng Khởi Đầu', 'Phòng Bí Mật']);
    expect(createdObjects).toHaveLength(4); // 3 from room-1 + 1 from room-2 (zero duplicates!)
  });
});
