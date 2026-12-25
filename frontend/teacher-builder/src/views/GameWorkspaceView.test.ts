// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRouter } from '../router';
import { useAuthStore } from '../stores/authStore';
import GameWorkspaceView from './GameWorkspaceView.vue';

describe('Phase 4.2: Game Management & Lifecycle', () => {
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

  it('loads draft game, updates title, publishes, and switches to read-only', async () => {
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
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 7,
              course_id: 10,
              title: 'Draft Escape',
              description: null,
              status: 'published',
              version: 1,
              published_at: '2026-12-24T10:00:00Z',
              created_at: null,
              updated_at: null,
            },
          }),
          { status: 200 },
        ),
      );

    const router = createAppRouter(true);
    await router.push('/games/7');
    await router.isReady();

    const wrapper = mount(GameWorkspaceView, { global: { plugins: [router] } });
    await flushPromises();

    expect(wrapper.find('[data-testid="readonly-banner"]').exists()).toBe(false);

    await wrapper.find('[data-testid="publish-game-btn"]').trigger('click');
    await wrapper.get('[data-testid="dialog-confirm"]').trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-testid="readonly-banner"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Đã xuất bản trò chơi thành công.');
  });

  it('shows backend error when unauthorized or lifecycle transition fails', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Not your game.' } }), {
          status: 403,
        }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } }), { status: 200 }));

    const router = createAppRouter(true);
    await router.push('/games/99');
    await router.isReady();

    const wrapper = mount(GameWorkspaceView, { global: { plugins: [router] } });
    await flushPromises();

    expect(wrapper.text()).toContain('Not your game.');
  });

  it('blocks calling publish API when a room has a placeholder challenge', async () => {
    let publishCalled = false;
    fetchMock.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      if (path === '/games/7') {
        return Response.json({ data: { id: 7, course_id: 10, title: 'Template Game', status: 'draft', version: 1 } });
      }
      if (path === '/games/7/rooms') {
        return Response.json({
          data: [{ id: 3, game_id: 7, name: 'Phòng Khởi Đầu', sort_order: 1 }],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 },
        });
      }
      if (path === '/rooms/3/challenges') {
        return Response.json({
          data: [
            {
              id: 99,
              room_id: 3,
              type: 'text_answer',
              title: 'Câu hỏi mẫu',
              secret_config: { correct_answer: 'CHANGE_ME', _template_placeholder: true },
            },
          ],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 },
        });
      }
      if (path === '/games/7/publish' && init?.method === 'POST') {
        publishCalled = true;
      }
      return Response.json({}, { status: 404 });
    });

    const router = createAppRouter(true);
    await router.push('/games/7');
    await router.isReady();

    const wrapper = mount(GameWorkspaceView, { global: { plugins: [router] } });
    await flushPromises();

    expect(wrapper.find('[data-testid="incomplete-challenges-banner"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Phòng Khởi Đầu');
    expect(wrapper.text()).toContain('Câu hỏi mẫu');

    await wrapper.find('[data-testid="publish-game-btn"]').trigger('click');
    await wrapper.get('[data-testid="dialog-confirm"]').trigger('click');
    await flushPromises();

    expect(publishCalled).toBe(false);
    expect(wrapper.text()).toContain('Không thể xuất bản');
    wrapper.unmount();
  });
});
