// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRouter } from '../router';
import { useAuthStore } from '../stores/authStore';
import RoomEditorView from '../views/RoomEditorView.vue';

describe('Phase 2: Drag-and-Drop Room Editor Lifecycle', () => {
  const fetchMock = vi.fn();

  beforeEach(async () => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    useAuthStore().resetForTesting();

    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: {
          token: 'teacher-token',
          token_type: 'Bearer',
          expires_at: futureExpiry,
          user: { id: 2, name: 'Teacher', email: 't@eduquest.test', role: 'teacher', status: 'active' },
        },
      }),
    );
    await useAuthStore().login('t@eduquest.test', 'StrongPass123!');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('creates from palette, duplicates, undoes/redoes, and retains local coords on save error', async () => {
    let nextId = 20;
    const objects: Array<Record<string, unknown>> = [
      { id: 10, room_id: 3, type: 'door', name: 'Old Door', x: 120, y: 180, sort_order: 1, config: null },
    ];
    let failNextPatch = false;

    fetchMock.mockImplementation(async (url, init) => {
      const u = String(url);
      const method = init?.method ?? 'GET';
      if (u.includes('/games/7/rooms/3')) {
        return Response.json({ data: { id: 3, game_id: 7, name: 'Lab', description: null, sort_order: 1, layout: { width: 960, height: 540 } } });
      }
      if (u.includes('/games/7')) {
        return Response.json({ data: { id: 7, course_id: 1, title: 'Escape', description: null, status: 'draft', version: 1 } });
      }
      if (u.includes('/rooms/3/challenges')) {
        return Response.json({ data: [], meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 } });
      }
      if (u.includes('/rooms/3/objects') && method === 'GET') {
        return Response.json({ data: objects, meta: { current_page: 1, last_page: 1, per_page: 50, total: objects.length } });
      }
      if (u.endsWith('/rooms/3/objects') && method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        const created = { id: ++nextId, room_id: 3, sort_order: objects.length + 1, ...body };
        objects.push(created);
        return Response.json({ data: created }, { status: 201 });
      }
      if (u.includes('/rooms/3/objects/') && method === 'PATCH') {
        if (failNextPatch) {
          return Response.json({ error: { code: 'SERVER_ERROR', message: 'Temporary error' } }, { status: 500 });
        }
        const id = Number(u.split('/').pop());
        const body = JSON.parse(String(init?.body ?? '{}'));
        const target = objects.find((o) => o.id === id);
        if (!target) return Response.json({}, { status: 404 });
        Object.assign(target, body);
        return Response.json({ data: target });
      }
      if (u.includes('/rooms/3/objects/') && method === 'DELETE') {
        const id = Number(u.split('/').pop());
        const idx = objects.findIndex((o) => o.id === id);
        if (idx >= 0) objects.splice(idx, 1);
        return Response.json({ data: { message: 'Deleted' } });
      }
      return Response.json({}, { status: 404 });
    });

    const router = createAppRouter(true);
    await router.push('/games/7/rooms/3');
    await router.isReady();

    const wrapper = mount(RoomEditorView, { global: { plugins: [router] } });
    await flushPromises();

    // 1. Legacy object keeps exact (120, 180)
    const firstNode = wrapper.get('.room-object-node');
    expect(firstNode.attributes('style')).toContain('left: 120px');
    expect(firstNode.attributes('style')).toContain('top: 180px');

    // 2. Click quick-add preset in Object Library adds object via API
    await wrapper.get('button[aria-label="Thêm nhanh Ghi chú"]').trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.room-object-node')).toHaveLength(2);

    // 3. Duplicate selected object
    const dupBtn = wrapper.findAll('button').find((b) => b.text() === 'Nhân bản');
    expect(dupBtn).toBeDefined();
    await dupBtn!.trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.room-object-node')).toHaveLength(3);
    expect(wrapper.text()).toContain('Ghi chú (Bản sao)');

    // 4. Undo removes duplicated object, Redo brings it back
    const undoBtn = wrapper.findAll('button').find((b) => b.text() === 'Hoàn tác');
    await undoBtn!.trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.room-object-node')).toHaveLength(2);

    const redoBtn = wrapper.findAll('button').find((b) => b.text() === 'Làm lại');
    await redoBtn!.trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.room-object-node')).toHaveLength(3);

    // 5. Save failure retains local position and allows retry
    failNextPatch = true;
    const node = wrapper.get('.room-object-node');
    const viewport = wrapper.get('[data-testid="room-canvas-viewport"]');
    await node.trigger('pointerdown', { button: 0, clientX: 120, clientY: 180, pointerId: 1 });
    await viewport.trigger('pointermove', { clientX: 168, clientY: 228 });
    await viewport.trigger('pointerup');
    await flushPromises();

    expect(wrapper.text()).toContain('Lưu thất bại');
    expect(wrapper.get('.room-object-node').attributes('style')).toContain('left: 192px');

    failNextPatch = false;
    await wrapper.get('button.tool-save').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Đã lưu');
    wrapper.unmount();
  });

  it('supports Delete -> Undo -> Redo, Move A -> Move B -> Undo -> Redo, and Duplicate bounds clamping', async () => {
    let nextId = 50;
    const objects: Array<Record<string, unknown>> = [
      { id: 10, room_id: 3, type: 'chest', name: 'Edge Chest', x: 950, y: 530, sort_order: 1, config: { loot: 'gold' } },
      { id: 11, room_id: 3, type: 'key', name: 'Far Key', x: 1200, y: 100, sort_order: 2, config: null },
    ];

    fetchMock.mockImplementation(async (url, init) => {
      const u = String(url);
      const method = init?.method ?? 'GET';
      if (u.includes('/games/7/rooms/3')) {
        return Response.json({ data: { id: 3, game_id: 7, name: 'Lab', description: null, sort_order: 1, layout: { width: 960, height: 540 } } });
      }
      if (u.includes('/games/7')) {
        return Response.json({ data: { id: 7, course_id: 1, title: 'Escape', description: null, status: 'draft', version: 1 } });
      }
      if (u.includes('/rooms/3/challenges')) {
        return Response.json({ data: [], meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 } });
      }
      if (u.includes('/rooms/3/objects') && method === 'GET') {
        return Response.json({ data: objects, meta: { current_page: 1, last_page: 1, per_page: 50, total: objects.length } });
      }
      if (u.endsWith('/rooms/3/objects') && method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        const created = { id: ++nextId, room_id: 3, sort_order: objects.length + 1, ...body };
        objects.push(created);
        return Response.json({ data: created }, { status: 201 });
      }
      if (u.includes('/rooms/3/objects/') && method === 'PATCH') {
        const id = Number(u.split('/').pop());
        const body = JSON.parse(String(init?.body ?? '{}'));
        const target = objects.find((o) => o.id === id);
        if (!target) return Response.json({}, { status: 404 });
        Object.assign(target, body);
        return Response.json({ data: target });
      }
      if (u.includes('/rooms/3/objects/') && method === 'DELETE') {
        const id = Number(u.split('/').pop());
        const idx = objects.findIndex((o) => o.id === id);
        if (idx >= 0) objects.splice(idx, 1);
        return Response.json({ data: { message: 'Deleted' } });
      }
      return Response.json({}, { status: 404 });
    });

    const router = createAppRouter(true);
    await router.push('/games/7/rooms/3');
    await router.isReady();

    const wrapper = mount(RoomEditorView, { global: { plugins: [router] } });
    await flushPromises();

    // 1. Duplicate near right/bottom edge (950, 530) -> clamped inside (926, 506), original unchanged
    await wrapper.get('button[aria-label="Chỉnh sửa Edge Chest"]').trigger('click');
    await wrapper.findAll('button').find((b) => b.text() === 'Nhân bản')!.trigger('click');
    await flushPromises();
    const edgeCopy = objects.find((o) => o.name === 'Edge Chest (Bản sao)');
    expect(edgeCopy).toMatchObject({ x: 926, y: 506 });
    expect(objects.find((o) => o.id === 10)).toMatchObject({ x: 950, y: 530 });

    // 2. Duplicate out-of-bounds object (1200, 100) -> copy clamped to (960, 124), original stays (1200, 100)
    await wrapper.get('button[aria-label="Chỉnh sửa Far Key"]').trigger('click');
    await wrapper.findAll('button').find((b) => b.text() === 'Nhân bản')!.trigger('click');
    await flushPromises();
    const farCopy = objects.find((o) => o.name === 'Far Key (Bản sao)');
    expect(farCopy).toMatchObject({ x: 960, y: 124 });
    expect(objects.find((o) => o.id === 11)).toMatchObject({ x: 1200, y: 100 });

    // 3. Delete Edge Chest -> Undo restores it -> Redo deletes it again
    await wrapper.get('button[aria-label="Chỉnh sửa Edge Chest"]').trigger('click');
    await wrapper.get('button[aria-label="Xóa Edge Chest"]').trigger('click');
    await wrapper.get('[data-testid="dialog-confirm"]').trigger('click');
    await flushPromises();
    expect(objects.some((o) => o.name === 'Edge Chest')).toBe(false);

    const undoBtn = wrapper.findAll('button').find((b) => b.text() === 'Hoàn tác')!;
    const redoBtn = wrapper.findAll('button').find((b) => b.text() === 'Làm lại')!;

    await undoBtn.trigger('click');
    await flushPromises();
    const restored = objects.find((o) => o.name === 'Edge Chest');
    expect(restored).toMatchObject({ type: 'chest', x: 950, y: 530, config: { loot: 'gold' } });

    await redoBtn.trigger('click');
    await flushPromises();
    expect(objects.some((o) => o.name === 'Edge Chest')).toBe(false);

    // 4. Move A -> Move B -> Undo -> Redo on Far Key
    const viewport = wrapper.get('[data-testid="room-canvas-viewport"]');
    const farNode = wrapper.get('button[aria-label^="Far Key,"]');
    await farNode.trigger('pointerdown', { button: 0, clientX: 100, clientY: 100, pointerId: 1 });
    await viewport.trigger('pointermove', { clientX: 130, clientY: 130 });
    await viewport.trigger('pointerup');
    await flushPromises();
    const posAfterA = { x: objects.find((o) => o.id === 11)!.x, y: objects.find((o) => o.id === 11)!.y };

    await wrapper.get('button[aria-label^="Far Key,"]').trigger('pointerdown', { button: 0, clientX: 130, clientY: 130, pointerId: 2 });
    await viewport.trigger('pointermove', { clientX: 190, clientY: 190 });
    await viewport.trigger('pointerup');
    await flushPromises();
    const posAfterB = { x: objects.find((o) => o.id === 11)!.x, y: objects.find((o) => o.id === 11)!.y };
    expect(posAfterB).not.toEqual(posAfterA);

    await undoBtn.trigger('click');
    await flushPromises();
    expect({ x: objects.find((o) => o.id === 11)!.x, y: objects.find((o) => o.id === 11)!.y }).toEqual(posAfterA);

    await redoBtn.trigger('click');
    await flushPromises();
    expect({ x: objects.find((o) => o.id === 11)!.x, y: objects.find((o) => o.id === 11)!.y }).toEqual(posAfterB);

    // 5. Drag preset from Object Library onto RoomCanvas preserves config and supports Undo/Redo
    const viewportEl = viewport.element as HTMLElement;
    const dropEvent = new Event('drop', { bubbles: true, cancelable: true }) as Event & {
      clientX: number;
      clientY: number;
      dataTransfer: { getData: (type: string) => string };
    };
    dropEvent.clientX = 240;
    dropEvent.clientY = 200;
    dropEvent.dataTransfer = {
      getData: (type: string) =>
        type === 'application/x-eduquest-object-preset-id' ? 'door-locked' : '',
    };
    viewportEl.dispatchEvent(dropEvent);
    await flushPromises();

    const createdDoor = objects.find((o) => o.name === 'Cửa khóa');
    expect(createdDoor).toBeDefined();
    expect(createdDoor).toMatchObject({ type: 'door', config: { consumes_item: true } });
    // Existing object Far Key is not altered
    expect(objects.find((o) => o.id === 11)).toMatchObject(posAfterB);

    await undoBtn.trigger('click');
    await flushPromises();
    expect(objects.some((o) => o.name === 'Cửa khóa')).toBe(false);

    await redoBtn.trigger('click');
    await flushPromises();
    expect(objects.some((o) => o.name === 'Cửa khóa')).toBe(true);

    wrapper.unmount();
  });
});
