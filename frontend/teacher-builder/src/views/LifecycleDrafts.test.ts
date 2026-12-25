// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../App.vue';
import { createAppRouter } from '../router';
import { useAuthStore } from '../stores/authStore';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const game = { id: 7, course_id: 1, title: 'Original game', description: null, status: 'draft', version: 1 };
const course = { id: 1, code: 'CS1', title: 'Original course', description: null, status: 'active' };

function page(): Response {
  return Response.json({ data: [], meta: { current_page: 1, last_page: 1, total: 0, per_page: 15 } });
}

function backend(handle: (path: string, method: string) => Response | Promise<Response>): void {
  fetchMock.mockImplementation(async (url, init) => {
    const { pathname, search } = new URL(url);
    return handle(pathname.replace('/api/v1', '') + search, init?.method ?? 'GET');
  });
}

function deferred() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => { resolve = done; });
  return { promise, resolve };
}

async function open(path: string) {
  const router = createAppRouter(true);
  await router.push(path);
  const wrapper = mount(App, { global: { plugins: [router] } });
  await flushPromises();
  return { router, wrapper };
}

beforeEach(async () => {
  useAuthStore().resetForTesting();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockResolvedValueOnce(Response.json({
    data: {
      token: 'test-token',
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      user: { id: 2, name: 'Teacher', status: 'active', role: 'teacher' },
    },
  }));
  await useAuthStore().login('teacher@example.test', 'test-password');
});

afterEach(() => {
  useAuthStore().resetForTesting();
  vi.unstubAllGlobals();
});

it.each([
  ['publish', 'metadata'], ['publish', 'room'],
  ['archive', 'metadata'], ['archive', 'room'],
] as const)('requires explicit discard confirmation to %s with a %s draft', async (action, draft) => {
  const pending = deferred();
  const posts: string[] = [];
  backend((path, method) => {
    if (method === 'POST') {
      posts.push(path);
      return pending.promise;
    }
    return path === '/games/7' ? Response.json({ data: game }) : page();
  });
  const { wrapper } = await open('/games/7');
  const selector = draft === 'metadata' ? 'form[aria-label="Thông tin trò chơi"] input' : 'form[aria-label="Phòng mới"] input';
  await wrapper.get(selector).setValue('Unsaved change');
  const actionButton = `[data-testid="${action}-game-btn"]`;
  await wrapper.get(actionButton).trigger('click');
  expect(wrapper.get('[role="dialog"]').text()).toContain(draft === 'metadata' ? 'thông tin trò chơi chưa lưu' : 'bản nháp phòng mới');
  expect(wrapper.get('[data-testid="dialog-confirm"]').text()).toBe(`Hủy bản nháp và ${action === 'publish' ? 'xuất bản' : 'lưu trữ'}`);
  await wrapper.get('[role="dialog"] .btn-secondary').trigger('click');
  expect(posts).toEqual([]);
  expect((wrapper.get(selector).element as HTMLInputElement).value).toBe('Unsaved change');

  await wrapper.get(actionButton).trigger('click');
  await wrapper.get('[data-testid="dialog-confirm"]').trigger('click');
  expect(wrapper.get('[role="dialog"]').attributes('aria-busy')).toBe('true');
  expect((wrapper.get(selector).element as HTMLInputElement).value).toBe('Unsaved change');
  await wrapper.get('[data-testid="dialog-confirm"]').trigger('click');
  expect(posts).toEqual([`/games/7/${action}`]);
  pending.resolve(Response.json({ data: { ...game, status: action === 'publish' ? 'published' : 'archived' } }));
  await flushPromises();
  expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
  expect((wrapper.get('form[aria-label="Thông tin trò chơi"] input').element as HTMLInputElement).value).toBe(game.title);
  expect(wrapper.find('form[aria-label="Phòng mới"]').exists()).toBe(false);
  wrapper.unmount();
});

it.each(['publish', 'archive'] as const)('retains both drafts when %s fails and the refreshed game is read-only', async (action) => {
  const posts: string[] = [];
  backend((path, method) => {
    if (method === 'POST') {
      posts.push(path);
      return Response.json({ error: { code: 'INVALID_STATUS_TRANSITION', message: 'Game status conflict.' } }, { status: 409 });
    }
    return path === '/games/7'
      ? Response.json({ data: posts.length ? { ...game, status: 'archived' } : game })
      : page();
  });
  const confirm = vi.fn(() => false);
  vi.stubGlobal('confirm', confirm);
  const { wrapper, router } = await open('/games/7');
  const details = 'form[aria-label="Thông tin trò chơi"] input';
  const room = 'form[aria-label="Phòng mới"] input';
  await wrapper.get(details).setValue('My game draft');
  await wrapper.get(room).setValue('My room draft');
  await wrapper.get(`[data-testid="${action}-game-btn"]`).trigger('click');
  await wrapper.get('[data-testid="dialog-confirm"]').trigger('click');
  await flushPromises();

  expect(wrapper.text()).toContain('Game status conflict.');
  expect(wrapper.find('[data-testid="readonly-banner"]').exists()).toBe(true);
  expect((wrapper.get(details).element as HTMLInputElement).value).toBe('My game draft');
  expect((wrapper.get(room).element as HTMLInputElement).value).toBe('My room draft');
  expect(wrapper.get(room).attributes('readonly')).toBeDefined();
  expect(posts).toHaveLength(1);
  await router.push('/games');
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(router.currentRoute.value.path).toBe('/games/7');
  wrapper.unmount();
});

it('keeps course details, a student ID, and a game draft on archive failure and clears them after confirmed success', async () => {
  let archives = 0;
  backend((path, method) => {
    if (method === 'POST' && path === '/courses/1/archive') {
      archives += 1;
      return archives === 1
        ? Response.json({ error: { code: 'CONFLICT', message: 'Archive conflict.' } }, { status: 409 })
        : Response.json({ data: { ...course, status: 'archived' } });
    }
    return path === '/courses/1' ? Response.json({ data: course }) : page();
  });
  const { wrapper } = await open('/courses/1');
  const details = 'form[aria-label="Thông tin khóa học"] input';
  const student = 'input[name="student_id"]';
  const newGame = 'form[aria-label="Trò chơi mới"] input';
  await wrapper.get(details).setValue('NEW-CODE');
  await wrapper.get(student).setValue('19');
  await wrapper.get('#course-games .section-header button').trigger('click');
  await wrapper.get(newGame).setValue('Draft game');
  await wrapper.get('[data-testid="archive-course-btn"]').trigger('click');
  expect(wrapper.get('[role="dialog"]').text()).toContain('thông tin khóa học chưa lưu, mã học sinh vừa nhập, bản nháp trò chơi mới');
  await wrapper.get('[data-testid="dialog-confirm"]').trigger('click');
  await flushPromises();
  expect(wrapper.text()).toContain('Archive conflict.');
  expect((wrapper.get(details).element as HTMLInputElement).value).toBe('NEW-CODE');
  expect((wrapper.get(student).element as HTMLInputElement).value).toBe('19');
  expect((wrapper.get(newGame).element as HTMLInputElement).value).toBe('Draft game');
  await wrapper.get('[data-testid="archive-course-btn"]').trigger('click');
  await wrapper.get('[data-testid="dialog-confirm"]').trigger('click');
  await flushPromises();
  expect(wrapper.text()).toContain('Đã lưu trữ khóa học.');
  expect((wrapper.get(details).element as HTMLInputElement).value).toBe(course.code);
  expect((wrapper.get(student).element as HTMLInputElement).value).toBe('');
  expect(wrapper.find(newGame).exists()).toBe(false);
  wrapper.unmount();
});

it('keeps an object draft when switching objects or deleting the edited object is canceled', async () => {
  const room = { id: 3, game_id: 7, name: 'Lobby', layout: null };
  const objects = [
    { id: 1, room_id: 3, name: 'Door', type: 'door', sort_order: 1, x: 0, y: 0 },
    { id: 2, room_id: 3, name: 'Key', type: 'key', sort_order: 2, x: 0, y: 0 },
  ];
  const confirm = vi.fn(() => false);
  vi.stubGlobal('confirm', confirm);
  backend((path, method) => {
    expect(method).toBe('GET');
    if (path === '/games/7') return Response.json({ data: game });
    if (path === '/games/7/rooms/3') return Response.json({ data: room });
    return Response.json({ data: objects, meta: { current_page: 1, last_page: 1, total: 2, per_page: 15 } });
  });
  const { wrapper } = await open('/games/7/rooms/3');
  await wrapper.get('button[aria-label="Chỉnh sửa Door"]').trigger('click');
  const name = wrapper.get('input[aria-label="Tên vật thể"]');
  await name.setValue('Door draft');
  await wrapper.get('button[aria-label="Chỉnh sửa Key"]').trigger('click');
  await wrapper.get('button[aria-label="Xóa Door"]').trigger('click');
  expect(wrapper.get('[role="dialog"]').text()).toContain('chưa lưu');
  await wrapper.get('[role="dialog"] .btn-secondary').trigger('click');
  expect((name.element as HTMLInputElement).value).toBe('Door draft');
  expect(confirm.mock.calls).toHaveLength(1);
  expect(wrapper.text()).toContain('Key');
  wrapper.unmount();
});
