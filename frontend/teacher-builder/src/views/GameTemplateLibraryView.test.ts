// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRouter } from '../router';
import { useAuthStore } from '../stores/authStore';
import GameTemplateLibraryView from './GameTemplateLibraryView.vue';

describe('Phase 4: GameTemplateLibraryView', () => {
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

  it('filters templates, shows preview without secret_config, and instantiates draft game into GameWorkspaceView', async () => {
    let nextId = 10;
    const courses = [
      { id: 1, code: 'TIN10', title: 'Tin học 10', status: 'active' },
      { id: 2, code: 'TOAN10', title: 'Toán 10', status: 'active' },
    ];

    fetchMock.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      const method = init?.method ?? 'GET';
      if (path === '/courses' && method === 'GET') {
        return Response.json({ data: courses, meta: { current_page: 1, last_page: 1, per_page: 15, total: 2 } });
      }
      if (method === 'POST') {
        return Response.json({ data: { id: ++nextId, status: 'draft' } }, { status: 201 });
      }
      if (path.startsWith('/games/')) {
        return Response.json({ data: { id: 11, course_id: 2, title: 'Kho báu mới', status: 'draft', version: 1 } });
      }
      return Response.json({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } });
    });

    const router = createAppRouter(true);
    await router.push('/templates');
    await router.isReady();

    const wrapper = mount(GameTemplateLibraryView, { global: { plugins: [router] } });
    await flushPromises();

    // Filter by search & difficulty & empty state
    await wrapper.get('input[aria-label="Tìm kiếm mẫu trò chơi"]').setValue('không tồn tại');
    expect(wrapper.findAll('.template-card')).toHaveLength(0);
    expect(wrapper.text()).toContain('Không tìm thấy mẫu trò chơi phù hợp.');
    await wrapper.findAll('button').find((b) => b.text() === 'Xóa bộ lọc')!.trigger('click');
    expect(wrapper.findAll('.template-card').length).toBeGreaterThanOrEqual(5);

    await wrapper.get('select[aria-label="Lọc theo độ khó"]').setValue('hard');
    expect(wrapper.findAll('.template-card')).toHaveLength(1);
    expect(wrapper.text()).toContain('Thử thách giải mã');
    await wrapper.get('select[aria-label="Lọc theo độ khó"]').setValue('');

    // Select Kho báu tri thức
    const huntCard = wrapper.findAll('.template-card').find((c) => c.text().includes('Kho báu tri thức'))!;
    await huntCard.findAll('button').find((b) => b.text() === 'Sử dụng mẫu')!.trigger('click');

    const preview = wrapper.get('[aria-label="Xem trước và khởi tạo mẫu trò chơi"]');
    expect(preview.text()).toContain('Bản Đồ Kho Báu');
    expect(preview.text()).toContain('Hầm Kho Báu');
    expect(preview.text()).not.toContain('secret_config');

    // Choose course 2 and custom title
    await wrapper.get('select[aria-label="Chọn khóa học đích"]').setValue('2');
    await wrapper.get('input[aria-label="Tên trò chơi mới"]').setValue('Kho báu lớp 10A');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('game-workspace');
    expect(router.currentRoute.value.params.gameId).toBe('11');
    wrapper.unmount();
  });

  it('shows error on partial failure and allows retry without duplicating', async () => {
    let nextId = 50;
    let failObjects = true;
    const roomCreates: string[] = [];

    fetchMock.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      const method = init?.method ?? 'GET';
      if (path === '/courses' && method === 'GET') {
        return Response.json({
          data: [{ id: 1, code: 'TIN10', title: 'Tin học 10', status: 'active' }],
          meta: { current_page: 1, last_page: 1, per_page: 15, total: 1 },
        });
      }
      if (path.endsWith('/rooms') && method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        roomCreates.push(body.name);
      }
      if (path.endsWith('/objects') && method === 'POST' && failObjects) {
        return Response.json({ error: { code: 'SERVER_ERROR', message: 'Lỗi tạo vật thể' } }, { status: 500 });
      }
      if (method === 'POST') {
        return Response.json({ data: { id: ++nextId, status: 'draft' } }, { status: 201 });
      }
      return Response.json({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } });
    });

    const router = createAppRouter(true);
    await router.push('/templates');
    await router.isReady();

    const wrapper = mount(GameTemplateLibraryView, { global: { plugins: [router] } });
    await flushPromises();

    await wrapper.get('.template-card').trigger('click');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(wrapper.text()).toContain('Lỗi tạo vật thể');
    expect(roomCreates).toHaveLength(1);

    failObjects = false;
    const retryBtn = wrapper.findAll('button').find((b) => b.text() === 'Thử lại bước lỗi')!;
    await retryBtn.trigger('click');
    await flushPromises();

    // Room 1 was NOT created twice! Total rooms for escape-mystery is 2.
    expect(roomCreates).toHaveLength(2);
    expect(router.currentRoute.value.name).toBe('game-workspace');
    wrapper.unmount();
  });
});
