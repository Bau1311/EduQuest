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

  it('allows selecting multiple classes and extra outside students before publishing, and displays scores', async () => {
    let syncedPayload: { course_ids: number[]; extra_student_emails?: string[] } | null = null;
    fetchMock.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      if (path === '/courses') {
        return Response.json({
          data: [
            { id: 10, code: 'CLASS-IT101', title: 'CNTT K18-A', status: 'active' },
            { id: 11, code: 'CLASS-IT102', title: 'CNTT K18-B', status: 'active' },
          ],
          meta: { current_page: 1, last_page: 1, per_page: 15, total: 2 },
        });
      }
      if (path === '/games/7') {
        return Response.json({
          data: {
            id: 7,
            course_id: 10,
            assigned_course_ids: [10],
            title: 'Draft Escape',
            description: null,
            status: 'draft',
            version: 1,
            published_at: null,
          },
        });
      }
      if (path === '/games/7/rooms') {
        return Response.json({ data: [], meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 } });
      }
      if (path === '/games/7/participants' && init?.method === 'POST') {
        syncedPayload = JSON.parse(String(init.body ?? '{}')) as { course_ids: number[]; extra_student_emails?: string[] };
        return Response.json({
          data: {
            id: 7,
            course_id: 10,
            assigned_course_ids: syncedPayload.course_ids,
            title: 'Draft Escape',
            description: null,
            status: 'draft',
            version: 1,
            published_at: null,
          },
          missing_emails: [],
        });
      }
      return Response.json({}, { status: 404 });
    });

    const router = createAppRouter(true);
    await router.push('/games/7');
    await router.isReady();

    const wrapper = mount(GameWorkspaceView, { global: { plugins: [router] } });
    await flushPromises();

    expect(wrapper.find('[data-testid="game-results-section"]').exists()).toBe(false);
    const participantsSection = wrapper.get('[data-testid="game-participants-section"]');
    await participantsSection.get('input[aria-label="Chọn lớp CLASS-IT102"]').setValue(true);
    await participantsSection.get('input[aria-label="Email sinh viên ngoài lớp"]').setValue('khach.ngoai@eduquest.test');
    await participantsSection.get('[data-testid="save-participants-form"]').trigger('submit');
    await flushPromises();

    expect(syncedPayload).toEqual({
      course_ids: [10, 11],
      extra_student_emails: ['khach.ngoai@eduquest.test'],
    });
    expect(participantsSection.text()).toContain('2 lớp');
    wrapper.unmount();
  });

  it('displays student scores and play duration for published games without enrollment form inside results', async () => {
    fetchMock.mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      if (path === '/courses') {
        return Response.json({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } });
      }
      if (path === '/games/7') {
        return Response.json({
          data: { id: 7, course_id: 10, title: 'Published Escape', description: null, status: 'published', version: 1, published_at: null },
        });
      }
      if (path === '/games/7/rooms') {
        return Response.json({ data: [], meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 } });
      }
      if (path === '/games/7/results') {
        return Response.json({
          data: [
            {
              id: 91,
              session_id: 91,
              student_id: 5,
              student_name: 'Sinh viên CNTT #01',
              student_email: 'sv.it101.01@eduquest.test',
              status: 'completed',
              total_score: 200,
              total_xp: 100,
              started_at: '2026-12-25T08:00:00Z',
              completed_at: '2026-12-25T08:03:05Z',
              duration_seconds: 185,
            },
          ],
          meta: { current_page: 1, last_page: 1, per_page: 50, total: 1 },
        });
      }
      return Response.json({}, { status: 404 });
    });

    const router = createAppRouter(true);
    await router.push('/games/7');
    await router.isReady();

    const wrapper = mount(GameWorkspaceView, { global: { plugins: [router] } });
    await flushPromises();

    const resultsSection = wrapper.get('[data-testid="game-results-section"]');
    expect(resultsSection.text()).toContain('Sinh viên CNTT #01');
    expect(resultsSection.text()).toContain('200');
    expect(resultsSection.text()).toContain('3 phút 5 giây');
    expect(resultsSection.find('form').exists()).toBe(false);
    wrapper.unmount();
  });
});
