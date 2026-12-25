// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRouter } from '../router';
import { useAuthStore } from '../stores/authStore';
import RoomEditorView from './RoomEditorView.vue';

describe('Phase 4.3: Room & GameObject Editor', () => {
  const fetchMock = vi.fn();

  beforeEach(async () => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    useAuthStore().resetForTesting();

    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            token: 'teacher-token',
            token_type: 'Bearer',
            expires_at: futureExpiry,
            user: {
              id: 2,
              name: 'Teacher One',
              email: 'teacher@eduquest.test',
              role: 'teacher',
              status: 'active',
              last_login_at: null,
            },
          },
        }),
        { status: 200 },
      ),
    );
    await useAuthStore().login('teacher@eduquest.test', 'StrongPass123!');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('creates a GameObject and rejects unsafe JSON config before calling API', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 7,
              course_id: 10,
              title: 'Draft Escape',
              description: null,
              status: 'draft',
              version: 1,
              published_at: null,
              created_at: null,
              updated_at: null,
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 3,
              game_id: 7,
              name: 'Entry Hall',
              description: null,
              sort_order: 1,
              layout: null,
              created_at: null,
              updated_at: null,
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [], meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 12,
              room_id: 3,
              type: 'door',
              name: 'North Door',
              x: 10,
              y: 20,
              sort_order: 1,
              config: { locked: true },
              created_at: null,
              updated_at: null,
            },
          }),
          { status: 201 },
        ),
      );

    const router = createAppRouter(true);
    await router.push('/games/7/rooms/3');
    await router.isReady();

    const wrapper = mount(RoomEditorView, { global: { plugins: [router] } });
    await flushPromises();
    const challengePanel = wrapper.get('[data-testid="challenge-editor-panel"]');
    expect(challengePanel.text()).toContain('Thử thách (0)');
    expect(challengePanel.find('input[aria-label="Tiêu đề thử thách"]').exists()).toBe(true);
    expect(challengePanel.find('button[type="submit"]').exists()).toBe(true);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/challenges'))).toBe(true);
    await wrapper.get('#room-objects .navigator-add').trigger('click');

    // Unsafe script in config is rejected client-side
    await wrapper.find('input[aria-label="Tên vật thể"]').setValue('Bad Door');
    await wrapper.find('textarea[aria-label="Cấu hình vật thể (JSON)"]').setValue('{"x":"<script>alert(1)</script>"}');
    await wrapper.get('form[aria-label="Thông tin vật thể"]').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('mã độc bị cấm');

    // Valid object succeeds
    await wrapper.find('input[aria-label="Tên vật thể"]').setValue('North Door');
    await wrapper.find('textarea[aria-label="Cấu hình vật thể (JSON)"]').setValue('{"locked": true}');
    await wrapper.get('form[aria-label="Thông tin vật thể"]').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('North Door');
  });

  it('creates, edits, and reloads challenges in RoomEditorView', async () => {
    const savedChallenges: Array<Record<string, unknown>> = [];
    fetchMock.mockImplementation(async (url, init) => {
      const u = String(url);
      const method = init?.method ?? 'GET';
      if (u.includes('/games/7/rooms/3')) {
        return Response.json({ data: { id: 3, game_id: 7, name: 'Entry Hall', description: null, sort_order: 1, layout: null } });
      }
      if (u.includes('/games/7')) {
        return Response.json({ data: { id: 7, course_id: 10, title: 'Draft Escape', description: null, status: 'draft', version: 1, published_at: null } });
      }
      if (u.includes('/objects')) {
        return Response.json({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } });
      }
      if (u.includes('/rooms/3/challenges') && method === 'GET') {
        return Response.json({ data: savedChallenges, meta: { current_page: 1, last_page: 1, per_page: 25, total: savedChallenges.length } });
      }
      if (u.endsWith('/rooms/3/challenges') && method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        const created = { id: 91, room_id: 3, sort_order: 1, ...body };
        savedChallenges.push(created);
        return Response.json({ data: created }, { status: 201 });
      }
      if (u.endsWith('/rooms/3/challenges/91') && method === 'PATCH') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        const existing = savedChallenges[0];
        if (!existing) return Response.json({}, { status: 404 });
        Object.assign(existing, body);
        return Response.json({ data: existing });
      }
      return Response.json({}, { status: 404 });
    });

    const router = createAppRouter(true);
    await router.push('/games/7/rooms/3');
    await router.isReady();

    const wrapper = mount(RoomEditorView, { global: { plugins: [router] } });
    await flushPromises();

    const panel = wrapper.get('[data-testid="challenge-editor-panel"]');
    await panel.find('input[aria-label="Tiêu đề thử thách"]').setValue('Cipher 1');
    await panel.find('textarea[aria-label="Cấu hình hiển thị (JSON)"]').setValue('{"prompt":"Decode"}');
    await panel.find('textarea[aria-label="Cấu hình đáp án bí mật (JSON)"]').setValue('{"correct_answer":"42"}');
    await panel.find('form').trigger('submit');
    await flushPromises();
    expect(panel.text()).toContain('Thử thách (1)');
    expect(panel.text()).toContain('Cipher 1');

    // Edit the challenge
    const editBtn = panel.findAll('button').find((b) => b.text() === 'Chỉnh sửa');
    expect(editBtn).toBeDefined();
    await editBtn!.trigger('click');
    await panel.find('input[aria-label="Tiêu đề thử thách"]').setValue('Cipher 1 Updated');
    await panel.find('form').trigger('submit');
    await flushPromises();
    expect(panel.text()).toContain('Cipher 1 Updated');

    // Remount (reload room) and verify persisted challenge loads
    wrapper.unmount();
    const reloaded = mount(RoomEditorView, { global: { plugins: [router] } });
    await flushPromises();
    expect(reloaded.get('[data-testid="challenge-editor-panel"]').text()).toContain('Cipher 1 Updated');
  });
});
