// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.vue';
import { createAppRouter } from '../router';
import { useAuthStore } from '../stores/authStore';
import CourseDetailView from './CourseDetailView.vue';
import DashboardView from './DashboardView.vue';

describe('Phase 4.1: Dashboard & Course Management', () => {
  const fetchMock = vi.fn();

  async function loginAsTeacher(): Promise<void> {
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
  }

  beforeEach(async () => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    useAuthStore().resetForTesting();
    await loginAsTeacher();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('includes later pages in dashboard totals and course search', async () => {
    function page(data: object[], current_page: number, total: number): Response {
      return Response.json({ data, meta: { current_page, last_page: 2, per_page: 2, total } });
    }

    const firstCourse = { id: 1, code: 'CS101', title: 'Algorithms', status: 'active' };
    const laterCourse = { id: 2, code: 'BIO202', title: 'Biology', status: 'archived' };
    fetchMock
      .mockResolvedValueOnce(page([firstCourse], 1, 2))
      .mockResolvedValueOnce(page([{ id: 10, status: 'draft' }], 1, 2))
      .mockResolvedValueOnce(page([laterCourse], 2, 2))
      .mockResolvedValueOnce(page([{ id: 11, status: 'published' }], 2, 2))
      .mockResolvedValueOnce(page([firstCourse], 1, 2))
      .mockResolvedValueOnce(page([laterCourse], 2, 2));

    const router = createAppRouter(true);
    await router.push('/');
    const wrapper = mount(App, { global: { plugins: [router] } });
    await flushPromises();

    expect(wrapper.get('[data-testid="stat-courses"]').text()).toBe('2');
    expect(wrapper.get('[data-testid="stat-games"]').text()).toBe('2');
    expect(wrapper.get('[data-testid="stat-drafts"]').text()).toBe('1');
    expect(wrapper.get('[data-testid="stat-published"]').text()).toBe('1');
    expect(wrapper.find('input[type="search"]').exists()).toBe(false);
    await wrapper.get('.course-catalog a.btn-link').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('courses');
    await wrapper.get('input[type="search"]').setValue('BIO202');
    await wrapper.get('select[aria-label="Lọc theo trạng thái"]').setValue('archived');
    expect(wrapper.text()).toContain('Biology');
    expect(wrapper.text()).not.toContain('Algorithms');
    wrapper.unmount();
  });

  it('limits the overview list and orders recent games by their update timestamps', async () => {
    const courses = Array.from({ length: 6 }, (_, index) =>
      ({ id: index + 1, code: `COURSE${index + 1}`, title: `Course ${index + 1}`, status: 'active' }),
    );
    const games = [
      { id: 80, title: 'Older update', status: 'published', updated_at: '2026-01-01T12:00:00Z' },
      { id: 10, title: 'Newest update', status: 'draft', updated_at: '2026-03-01T12:00:00Z' },
      { id: 45, title: 'Undated game', status: 'draft', updated_at: null },
    ];
    const result = (data: object[]) => Response.json({
      data, meta: { current_page: 1, last_page: 1, per_page: 15, total: data.length },
    });
    fetchMock.mockResolvedValueOnce(result(courses)).mockResolvedValueOnce(result(games));
    const router = createAppRouter(true);
    await router.push('/');
    const wrapper = mount(DashboardView, { global: { plugins: [router] } });
    await flushPromises();
    expect(wrapper.get('[data-testid="stat-courses"]').text()).toBe('6');
    expect(wrapper.findAll('.course-list .catalog-link')).toHaveLength(4);
    expect(wrapper.findAll('.recent-list li strong').map((item) => item.text())).toEqual(['Newest update', 'Older update']);
    expect(wrapper.get('.recent-list a[href="/games/10"]').text()).toContain('Tiếp tục chỉnh sửa');
    wrapper.unmount();
  });

  it('renders dashboard with real course/game stats and empty state', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } }), { status: 200 }));

    const router = createAppRouter(true);
    await router.push('/');
    await router.isReady();

    const wrapper = mount(DashboardView, { global: { plugins: [router] } });
    await flushPromises();

    expect(wrapper.find('[data-testid="stat-courses"]').text()).toBe('0');
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true);
  });

  it('creates a course and maps 422 validation errors from backend', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: 'The code has already been taken.',
            errors: { code: ['The code has already been taken.'] },
          }),
          { status: 422 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 10,
              teacher_id: 2,
              code: 'CS101',
              title: 'Intro Escape',
              description: 'Desc',
              status: 'active',
              created_at: null,
              updated_at: null,
            },
          }),
          { status: 201 },
        ),
      );

    const router = createAppRouter(true);
    await router.push('/');
    await router.isReady();

    const wrapper = mount(DashboardView, { global: { plugins: [router] } });
    await flushPromises();

    await wrapper.find('[data-testid="toggle-create-course"]').trigger('click');
    const inputs = wrapper.findAll('[data-testid="create-course-form"] input');
    await inputs[0]!.setValue('CS101');
    await inputs[1]!.setValue('Intro Escape');

    // First submit triggers 422
    await wrapper.find('[data-testid="create-course-form"] form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('The code has already been taken.');

    // Second submit succeeds
    await wrapper.find('[data-testid="create-course-form"] form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Intro Escape');
    expect(wrapper.find('[data-testid="stat-courses"]').text()).toBe('1');
  });

  it('handles 403/500 API load failures cleanly', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Forbidden' } }), {
          status: 403,
        }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } }), { status: 200 }));

    const router = createAppRouter(true);
    await router.push('/');
    await router.isReady();

    const wrapper = mount(DashboardView, { global: { plugins: [router] } });
    await flushPromises();

    expect(wrapper.find('[data-testid="error-state"]').text()).toContain('Forbidden');
  });

  it('loads course details, enrolls student, and archives course', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 10,
              teacher_id: 2,
              code: 'CS101',
              title: 'Intro Escape',
              description: null,
              status: 'active',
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
              id: 55,
              course_id: 10,
              student_id: 9,
              status: 'active',
              enrolled_at: null,
            },
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 10,
              teacher_id: 2,
              code: 'CS101',
              title: 'Intro Escape',
              description: null,
              status: 'archived',
              created_at: null,
              updated_at: null,
            },
          }),
          { status: 200 },
        ),
      );

    const router = createAppRouter(true);
    await router.push('/courses/10');
    await router.isReady();

    const wrapper = mount(CourseDetailView, { global: { plugins: [router] } });
    await flushPromises();

    expect(wrapper.text()).toContain('Intro Escape');

    await wrapper.find('input[name="student_id"]').setValue('9');
    await wrapper.find('form.inline-form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('#9');

    await wrapper.find('[data-testid="archive-course-btn"]').trigger('click');
    await wrapper.find('.dialog-box .btn-danger').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Đã lưu trữ khóa học.');
  });
});
