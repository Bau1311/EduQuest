// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRouter } from '../router';
import { useAuthStore } from '../stores/authStore';
import GamePreviewView from './GamePreviewView.vue';

describe('Phase 4.5: GamePreviewView & Publish', () => {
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

  it('renders structural preview without fetching challenge author data and publishes game', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 7,
              course_id: 10,
              title: 'Cipher Escape',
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
            data: [
              {
                id: 3,
                game_id: 7,
                name: 'Entry Hall',
                description: null,
                sort_order: 1,
                layout: null,
                created_at: null,
                updated_at: null,
              },
            ],
            meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: 12,
                room_id: 3,
                type: 'door',
                name: 'North Door',
                x: 10,
                y: 20,
                sort_order: 1,
                config: null,
                created_at: null,
                updated_at: null,
              },
            ],
            meta: { current_page: 1, last_page: 1, per_page: 50, total: 1 },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [],
            meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 7,
              course_id: 10,
              title: 'Cipher Escape',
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
    await router.push('/games/7/preview');
    await router.isReady();

    const wrapper = mount(GamePreviewView, { global: { plugins: [router] } });
    await flushPromises();

    expect(wrapper.text()).toContain('Entry Hall');
    expect(wrapper.text()).toContain('North Door');
    expect(wrapper.text()).toContain('chỉnh sửa chi tiết thử thách');
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/challenges'))).toBe(false);

    await wrapper.find('[data-testid="preview-publish-btn"]').trigger('click');
    await wrapper.get('[data-testid="dialog-confirm"]').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Đã xuất bản trò chơi thành công.');
  });

  it('preserves room sequence across pages and reports incomplete object totals until retry succeeds', async () => {
    const first = { id: 3, game_id: 7, name: 'First room', sort_order: 1 };
    const second = { id: 8, game_id: 7, name: 'Second room', sort_order: 2 };
    const game = { id: 7, course_id: 1, title: 'Signals', status: 'draft' };
    const makeObject = (id: number, room_id: number, name: string) =>
      ({ id, room_id, name, type: 'terminal', x: 1, y: 2, sort_order: id });
    const page = (data: object[], current_page: number, last_page: number, total: number) =>
      Response.json({ data, meta: { current_page, last_page, total, per_page: 1 } });
    let retrySucceeded = false;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const { pathname, search } = new URL(url);
      const path = pathname.replace('/api/v1', '') + search;
      if (path === '/games/7') return Response.json({ data: game });
      if (path === '/games/7/rooms?page=1') return page([first], 1, 2, 2);
      if (path === '/games/7/rooms?page=2') return page([second], 2, 2, 2);
      if (path === '/rooms/3/objects?page=1') return page([makeObject(1, 3, 'Console')], 1, 2, 2);
      if (path === '/rooms/3/objects?page=2') return page([makeObject(2, 3, 'Later console')], 2, 2, 2);
      if (path.endsWith('/challenges?page=1')) return page([], 1, 1, 0);
      if (path === '/rooms/8/objects?page=1') {
        return retrySucceeded
          ? page([makeObject(3, 8, 'Recovered terminal')], 1, 1, 1)
          : Response.json({ error: { code: 'TEMPORARY_FAILURE', message: 'Objects temporarily unavailable.' } }, { status: 500 });
      }
      if (path === '/games/7/publish' && init?.method === 'POST') {
        return Response.json({ error: { code: 'VALIDATION_ERROR', message: 'The server refused to publish this game.' } }, { status: 422 });
      }
      throw new Error(`Unexpected request ${path}`);
    });
    const router = createAppRouter(true);
    await router.push('/games/7/preview');
    const wrapper = mount(GamePreviewView, { global: { plugins: [router] } });
    await flushPromises();

    expect(wrapper.findAll('.sequence-name').map((item) => item.text())).toEqual(['First room', 'Second room']);
    expect(wrapper.get('[aria-label="Tóm tắt cấu trúc"]').text()).toContain('Phòng: 2');
    expect(wrapper.get('[aria-label="Tóm tắt cấu trúc"]').text()).toContain('Tổng số vật thể: chưa khả dụng');
    expect(wrapper.text()).toContain('Later console');
    expect(wrapper.find('a[href="/games/7/rooms/3"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Kiểm tra sẵn sàng tự động sẽ được bổ sung sau');
    expect(wrapper.text()).not.toContain('Ready to publish');
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/challenges'))).toBe(false);
    await wrapper.get('[data-testid="preview-publish-btn"]').trigger('click');
    await wrapper.get('[data-testid="dialog-confirm"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('The server refused to publish this game.');

    const laterRoom = wrapper.findAll('details.sequence-card')[1]!;
    (laterRoom.element as HTMLDetailsElement).open = true;
    await laterRoom.trigger('toggle');
    expect(laterRoom.text()).toContain('Objects temporarily unavailable.');
    retrySucceeded = true;
    await laterRoom.get('button').trigger('click');
    await flushPromises();
    expect(wrapper.get('[aria-label="Tóm tắt cấu trúc"]').text()).toContain('Vật thể: 3');
    expect(wrapper.text()).toContain('Recovered terminal');
    wrapper.unmount();
  });
});
