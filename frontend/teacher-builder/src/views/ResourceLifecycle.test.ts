// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../App.vue';
import { createAppRouter } from '../router';
import { useAuthStore } from '../stores/authStore';

function deferredResponse() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => { resolve = done; });
  return { promise, resolve };
}

function page(data: object[], current_page = 1, last_page = 1, total = data.length): Response {
  return Response.json({ data, meta: { current_page, last_page, total, per_page: 2 } });
}

const game = (id: number, title = `Game ${id}`) => ({ id, title, course_id: 1, status: 'draft', version: 1 });
const room = (id: number, game_id: number, sort_order = id) =>
  ({ id, game_id, sort_order, name: `Room ${id}` });
const course = (id: number, title = `Course ${id}`) => ({ id, code: `C${id}`, title, status: 'active' });
const object = (id: number) =>
  ({ id, room_id: 3, sort_order: id, name: `Object ${id}`, x: 0, y: 0, type: 'door' });

const fetchMock = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();

function handle(handler: (path: string, init: RequestInit) => Response | Promise<Response>): void {
  fetchMock.mockImplementation(async (url, init) => {
    const { pathname, search } = new URL(url);
    return handler(pathname.replace('/api/v1', '') + search, init ?? {});
  });
}

async function open(path: string) {
  const router = createAppRouter(true);
  await router.push(path);
  const wrapper = mount(App, { global: { plugins: [router] } });
  await flushPromises();
  return { router, wrapper };
}

beforeEach(async () => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  useAuthStore().resetForTesting();
  fetchMock.mockResolvedValueOnce(Response.json({
    data: {
      token: 'teacher',
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      user: { id: 2, name: 'Teacher', role: 'teacher', status: 'active' },
    },
  }));
  await useAuthStore().login('teacher@example.test', 'password');
});

afterEach(() => {
  useAuthStore().resetForTesting();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('drops a dirty course form on a parameter change and ignores a late save for the old course', async () => {
  const pendingSave = deferredResponse();
  const newCourse = deferredResponse();
  const writes: Array<{ path: string; body: unknown }> = [];
  handle((path, init) => {
    if (init.method === 'PATCH') {
      writes.push({ path, body: JSON.parse(String(init.body)) });
      return path === '/courses/1' ? pendingSave.promise : Response.json({ data: course(2, 'B saved') });
    }
    if (path === '/courses/1') return Response.json({ data: course(1) });
    if (path === '/courses/2') return newCourse.promise;
    return page([]);
  });
  vi.stubGlobal('confirm', vi.fn(() => true));
  const { router, wrapper } = await open('/courses/1');
  const oldForm = wrapper.get('form');
  await oldForm.findAll('input')[1]!.setValue('A only');
  await oldForm.trigger('submit');
  await oldForm.trigger('submit');
  expect(writes).toEqual([{ path: '/courses/1', body: { code: 'C1', title: 'A only', description: null } }]);

  await router.push('/courses/2');
  await oldForm.trigger('submit');
  expect(wrapper.find('form').exists()).toBe(false);
  expect(writes).toHaveLength(1);
  newCourse.resolve(Response.json({ data: course(2) }));
  await flushPromises();
  pendingSave.resolve(Response.json({ data: course(1, 'A only') }));
  await flushPromises();

  expect(wrapper.text()).toContain('Course 2');
  expect(wrapper.text()).not.toContain('A only');
  const currentForm = wrapper.get('form');
  expect((currentForm.findAll('input')[1]!.element as HTMLInputElement).value).toBe('Course 2');
  await currentForm.findAll('input')[1]!.setValue('B saved');
  await currentForm.trigger('submit');
  await flushPromises();
  expect(writes.at(-1)).toMatchObject({ path: '/courses/2', body: { code: 'C2', title: 'B saved' } });
  wrapper.unmount();
});

it('discards out-of-order preview reads and recovers after an invalid route and a failed read', async () => {
  const old = deferredResponse();
  let oldSignal: AbortSignal | null | undefined;
  let gameTwoAttempts = 0;
  handle((path, init) => {
    if (path === '/games/1') {
      oldSignal = init.signal;
      return old.promise;
    }
    if (path === '/games/2') {
      gameTwoAttempts += 1;
      return gameTwoAttempts === 1
        ? Response.json({ error: { code: 'NOT_FOUND', message: 'Game was not found.' } }, { status: 404 })
        : Response.json({ data: game(2) });
    }
    return page([]);
  });
  const { router, wrapper } = await open('/games/1/preview');
  await router.push('/games/not-a-number/preview');
  await flushPromises();
  expect(wrapper.text()).toContain('Mã trò chơi không hợp lệ');
  expect(oldSignal?.aborted).toBe(true);
  expect(fetchMock.mock.calls.some(([url]) => url.includes('not-a-number'))).toBe(false);
  await router.push('/games/2/preview');
  await flushPromises();
  expect(wrapper.text()).toContain('Game was not found.');
  await wrapper.get('.error-banner button').trigger('click');
  await flushPromises();
  old.resolve(Response.json({ data: game(1) }));
  await flushPromises();
  expect(wrapper.text()).toContain('Game 2 — Xem trước cấu trúc trò chơi');
  expect(wrapper.text()).not.toContain('Game 1');
  expect(gameTwoAttempts).toBe(2);
  wrapper.unmount();
});

it('loads later enrollment and game pages and restores the server status after a failed update', async () => {
  const updates: string[] = [];
  handle((path, init) => {
    if (path === '/courses/1') return Response.json({ data: course(1) });
    if (init.method === 'PATCH') {
      updates.push(path);
      return Response.json({ error: { code: 'ENROLLMENT_CONFLICT', message: 'Enrollment conflict.' } }, { status: 409 });
    }
    if (path.includes('/enrollments')) {
      const id = path.endsWith('page=1') ? 1 : 2;
      return page([{ id, course_id: 1, student_id: id * 100, status: 'active' }], id, 2, 2);
    }
    const id = path.endsWith('page=1') ? 1 : 2;
    return page([game(id)], id, 2, 2);
  });

  const { wrapper } = await open('/courses/1');
  expect(wrapper.text()).toContain('#200');
  expect(wrapper.get('a[href="/games/2"]').text()).toContain('Mở trình thiết kế');
  await wrapper.findAll('select[aria-label="Trạng thái học sinh"]')[1]!.setValue('inactive');
  await flushPromises();
  expect(updates).toEqual(['/courses/1/enrollments/2']);
  expect(wrapper.text()).toContain('Enrollment conflict.');
  expect((wrapper.findAll('select[aria-label="Trạng thái học sinh"]')[1]!.element as HTMLSelectElement).value)
    .toBe('active');
  wrapper.unmount();
});

it('closes a pending lifecycle confirmation and clears the edit form on a game parameter change', async () => {
  const writes: string[] = [];
  handle((path, init) => {
    if (init.method !== 'GET') writes.push(path);
    if (path === '/games/7') return Response.json({ data: game(7) });
    if (path === '/games/8') return Response.json({ data: game(8) });
    return page([]);
  });
  vi.stubGlobal('confirm', vi.fn(() => true));
  const { router, wrapper } = await open('/games/7');
  await wrapper.get('form input[type="text"]').setValue('Draft title for game 7');
  await wrapper.get('[data-testid="publish-game-btn"]').trigger('click');
  const oldPublish = wrapper.get('.dialog-box .btn-danger');
  await router.push('/games/8');
  await flushPromises();
  await oldPublish.trigger('click');

  expect(wrapper.find('.dialog-box').exists()).toBe(false);
  expect((wrapper.get('form input[type="text"]').element as HTMLInputElement).value).toBe('Game 8');
  expect(writes).toEqual([]);
  wrapper.unmount();
});

it('uses every room page for reorder, serializes writes, and reloads after a conflict', async () => {
  const conflict = deferredResponse();
  const payloads: unknown[] = [];
  let firstPageReads = 0;
  handle((path, init) => {
    if (path === '/games/7') return Response.json({ data: game(7) });
    if (path.startsWith('/courses') || path.includes('/challenges') || path.includes('/results')) return page([], 1, 1, 0);
    if (path.endsWith('/reorder')) {
      payloads.push(JSON.parse(String(init.body)));
      return conflict.promise;
    }
    if (path.endsWith('page=1')) {
      firstPageReads += 1;
      return page([room(1, 7), room(2, 7)], 1, 2, 3);
    }
    return page([room(firstPageReads === 3 ? 4 : 3, 7)], 2, 2, 3);
  });
  const { wrapper } = await open('/games/7');
  const moveDown = wrapper.get('.item-row button');
  await moveDown.trigger('click');
  await moveDown.trigger('click');
  await flushPromises();
  expect(payloads).toEqual([{ ordered_ids: [2, 1, 3] }]);
  conflict.resolve(Response.json({ error: { code: 'ROOM_CONFLICT', message: 'Room order conflict.' } }, { status: 409 }));
  await flushPromises();
  expect(wrapper.text()).toContain('Room order conflict.');
  expect(wrapper.text()).toContain('Room 4');
  expect(wrapper.text()).not.toContain('Room 3');
  expect(firstPageReads).toBe(3);
  expect(payloads).toHaveLength(1);
  wrapper.unmount();
});

it('blocks a room reorder if the refreshed sibling set differs from the displayed set', async () => {
  let reads = 0;
  handle((path, init) => {
    expect(init.method).toBe('GET');
    if (path === '/games/7') return Response.json({ data: game(7) });
    reads += 1;
    return page(reads === 1 ? [room(1, 7), room(2, 7)] : [room(1, 7), room(3, 7)]);
  });
  const { wrapper } = await open('/games/7');
  await wrapper.get('.item-row button').trigger('click');
  await flushPromises();
  expect(wrapper.text()).toContain('Thứ tự phòng vừa thay đổi');
  expect(wrapper.text()).toContain('Room 3');
  expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/reorder'))).toBe(false);
  wrapper.unmount();
});

it('reorders all object pages and clears an object draft on a room parameter change', async () => {
  const payloads: unknown[] = [];
  handle((path, init) => {
    if (path === '/games/7') return Response.json({ data: game(7) });
    if (path === '/games/7/rooms/3') return Response.json({ data: room(3, 7) });
    if (path === '/games/7/rooms/4') return Response.json({ data: room(4, 7) });
    if (path === '/rooms/3/objects?page=1') return page([object(1), object(2)], 1, 2, 3);
    if (path === '/rooms/3/objects?page=2') return page([object(3)], 2, 2, 3);
    if (path === '/rooms/3/objects/reorder') {
      payloads.push(JSON.parse(String(init.body)));
      return Response.json({ data: [object(2), object(1), object(3)] });
    }
    expect(path).toBe('/rooms/4/objects?page=1');
    return page([]);
  });
  vi.stubGlobal('confirm', vi.fn(() => true));
  const { router, wrapper } = await open('/games/7/rooms/3');
  await wrapper.get('input[aria-label="Tìm vật thể trong phòng"]').setValue('Object 1');
  await wrapper.get('button[aria-label="Chỉnh sửa Object 1"]').trigger('click');
  await wrapper.get('button[aria-label="Đưa Object 1 xuống"]').trigger('click');
  await flushPromises();
  expect(payloads).toEqual([{ ordered_ids: [2, 1, 3] }]);
  await wrapper.get('#room-objects .navigator-add').trigger('click');
  await wrapper.get('[aria-label="Tên vật thể"]').setValue('Draft for room 3');
  const oldForm = wrapper.get('form[aria-label="Thông tin vật thể"]');
  await router.push('/games/7/rooms/4');
  await oldForm.trigger('submit');
  await flushPromises();
  expect(wrapper.text()).toContain('Room 4');
  expect(wrapper.find('form[aria-label="Thông tin vật thể"]').exists()).toBe(false);
  await wrapper.get('#room-objects .navigator-add').trigger('click');
  expect((wrapper.get('[aria-label="Tên vật thể"]').element as HTMLInputElement).value).toBe('');
  expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(2);
  wrapper.unmount();
});
