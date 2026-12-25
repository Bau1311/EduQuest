// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../App.vue';
import { createAppRouter } from '../router';
import { useAuthStore } from '../stores/authStore';
import type { GameObject, GameStatus } from '../types/api';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const game = { id: 4, course_id: 1, title: 'Signals', version: 1 };
const room = { id: 8, game_id: 4, name: 'Archive', layout: null };
const writes: Array<{ path: string; method: string; body: unknown }> = [];
const object = (id: number, name: string, type: GameObject['type'], x: number, y: number): GameObject =>
  ({ id, room_id: 8, name, type, x, y, sort_order: id, config: null, created_at: null, updated_at: null });
const door = object(1, 'Door', 'door', -10_000, 5);
const key = object(2, 'Key', 'key', -10_000, 5);
const terminal = object(3, 'Console', 'terminal', 100_000, 100_000);
let objects: GameObject[];

beforeEach(async () => {
  useAuthStore().resetForTesting();
  objects = [door, key, terminal];
  writes.length = 0;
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
  vi.restoreAllMocks();
});

function backend(
  status: GameStatus = 'draft',
  write?: (entry: (typeof writes)[number]) => Response,
): void {
  fetchMock.mockImplementation(async (url, init) => {
    const path = new URL(url).pathname.replace('/api/v1', '');
    if (init?.method && init.method !== 'GET') {
      const entry = { path, method: init.method, body: init.body ? JSON.parse(String(init.body)) : null };
      writes.push(entry);
      if (write) return write(entry);
      throw new Error(`Unexpected API mutation ${entry.method} ${entry.path}`);
    }
    if (path === '/games/4') return Response.json({ data: { ...game, status } });
    if (path === '/games/4/rooms/8') return Response.json({ data: room });
    expect(path).toBe('/rooms/8/objects');
    return Response.json({ data: objects, meta: { current_page: 1, last_page: 1, total: objects.length, per_page: 50 } });
  });
}

async function open() {
  const router = createAppRouter(true);
  await router.push('/games/4/rooms/8');
  const wrapper = mount(App, { global: { plugins: [router] } });
  await flushPromises();
  return { router, wrapper };
}

it('synchronizes navigator, canvas, and inspector selections without a write, including shared positions', async () => {
  backend();
  const { wrapper } = await open();
  const coordinateButton = wrapper.get('button[aria-label^="Console, X"]');
  await wrapper.get('button[aria-label="Chỉnh sửa Console"]').trigger('click');
  expect(coordinateButton.attributes('aria-pressed')).toBe('true');
  expect((wrapper.get('input[aria-label="Tên vật thể"]').element as HTMLInputElement).value).toBe('Console');
  await wrapper.get('input[aria-label="Tìm vật thể trong phòng"]').setValue('Console');
  expect(wrapper.find('button[aria-label="Chỉnh sửa Key"]').exists()).toBe(false);
  await wrapper.get('button[aria-label^="2 vật thể tại"]').trigger('click');
  const keyOption = wrapper.findAll('.position-option').find((button) => button.text().includes('Key'))!;
  await keyOption.trigger('click');
  expect(wrapper.get('button[aria-label="Chỉnh sửa Key"]').attributes('aria-pressed')).toBe('true');
  expect(wrapper.get('.plot-selection').text()).toContain('Key');
  expect((wrapper.get('input[aria-label="Tọa độ X"]').element as HTMLInputElement).value).toBe('-10000');
  expect(writes).toEqual([]);
  wrapper.unmount();
});

it('creates, updates, and deletes an object in the shared snapshot using the server responses', async () => {
  const added = object(4, 'Beacon', 'note', 42, 0);
  backend('draft', ({ method, path, body }) => {
    if (method === 'POST') return Response.json({ data: { ...added, ...body as object } }, { status: 201 });
    if (method === 'PATCH') {
      expect(path).toBe('/rooms/8/objects/4');
      return Response.json({ data: { ...added, ...body as object } });
    }
    expect(method).toBe('DELETE');
    expect(path).toBe('/rooms/8/objects/4');
    return Response.json({ data: { message: 'Object deleted.' } });
  });
  const { wrapper } = await open();
  await wrapper.get('#room-objects .navigator-add').trigger('click');
  await wrapper.get('input[aria-label="Tên vật thể"]').setValue('Beacon');
  await wrapper.get('input[aria-label="Tọa độ X"]').setValue(42);
  await wrapper.get('form[aria-label="Thông tin vật thể"]').trigger('submit');
  await flushPromises();
  expect(wrapper.get('button[aria-label^="Beacon, X 42"]').attributes('aria-pressed')).toBe('true');
  expect(wrapper.get('button[aria-label="Chỉnh sửa Beacon"]').attributes('aria-pressed')).toBe('true');
  expect(wrapper.text()).toContain('Đã tạo vật thể.');

  await wrapper.get('input[aria-label="Tên vật thể"]').setValue('Station beacon');
  await wrapper.get('form[aria-label="Thông tin vật thể"]').trigger('submit');
  await flushPromises();
  expect(wrapper.get('button[aria-label^="Station beacon, X 42"]').attributes('aria-pressed')).toBe('true');
  expect(writes[1]?.body).not.toHaveProperty('config');
  await wrapper.get('button[aria-label="Xóa Station beacon"]').trigger('click');
  await wrapper.get('[data-testid="dialog-confirm"]').trigger('click');
  await flushPromises();

  expect(wrapper.find('button[aria-label^="Station beacon, X 42"]').exists()).toBe(false);
  expect(wrapper.find('button[aria-label="Chỉnh sửa Station beacon"]').exists()).toBe(false);
  expect(wrapper.find('form[aria-label="Thông tin vật thể"]').exists()).toBe(false);
  expect(writes.map((entry) => entry.method)).toEqual(['POST', 'PATCH', 'DELETE']);
  wrapper.unmount();
});

it('reloads an object conflict and keeps a draft available after the selected object disappears', async () => {
  backend('draft', () => {
    objects = [key, terminal];
    return Response.json({ error: { code: 'CONFLICT', message: 'Object changed elsewhere.' } }, { status: 409 });
  });
  const { wrapper } = await open();
  await wrapper.get('button[aria-label="Chỉnh sửa Door"]').trigger('click');
  await wrapper.get('input[aria-label="Tên vật thể"]').setValue('My door draft');
  await wrapper.get('form[aria-label="Thông tin vật thể"]').trigger('submit');
  await flushPromises();

  const input = wrapper.get('input[aria-label="Tên vật thể"]');
  expect((input.element as HTMLInputElement).value).toBe('My door draft');
  expect(input.attributes('readonly')).toBeDefined();
  expect(wrapper.text()).toContain('Object changed elsewhere.');
  expect(wrapper.text()).toContain('Vật thể này không còn trong phòng.');
  expect(wrapper.find('button[aria-label="Chỉnh sửa Door"]').exists()).toBe(false);
  expect(wrapper.find('form[aria-label="Thông tin vật thể"] button[type="submit"]').exists()).toBe(false);
  expect(writes).toHaveLength(1);
  wrapper.unmount();
});

it('refreshes an object reorder conflict without retrying the mutation', async () => {
  const replacement = object(4, 'New clue', 'note', 10, 10);
  backend('draft', (entry) => {
    expect(entry.path).toBe('/rooms/8/objects/reorder');
    objects = [door, key, terminal, replacement];
    return Response.json({ error: { code: 'CONFLICT', message: 'Room order changed.' } }, { status: 409 });
  });
  const { wrapper } = await open();
  await wrapper.get('button[aria-label="Chỉnh sửa Door"]').trigger('click');
  await wrapper.get('button[aria-label="Đưa Door xuống"]').trigger('click');
  await flushPromises();
  expect(writes).toHaveLength(1);
  expect(writes[0]?.body).toEqual({ ordered_ids: [2, 1, 3] });
  expect(wrapper.text()).toContain('Room order changed.');
  expect(wrapper.find('button[aria-label="Chỉnh sửa New clue"]').exists()).toBe(true);
  expect(wrapper.find('button[aria-label^="New clue, X"]').exists()).toBe(true);
  wrapper.unmount();
});

it.each(['published', 'archived'] as const)('keeps the canvas and inspector read-only in a %s game', async (status) => {
  backend(status);
  const { wrapper } = await open();
  expect(wrapper.find('#room-objects .navigator-add').exists()).toBe(false);
  await wrapper.get('button[aria-label^="Console, X"]').trigger('click');
  const input = wrapper.get('input[aria-label="Tên vật thể"]');
  expect((input.element as HTMLInputElement).value).toBe('Console');
  expect(input.attributes('readonly')).toBeDefined();
  expect(wrapper.find('form[aria-label="Thông tin vật thể"] button[type="submit"]').exists()).toBe(false);
  await wrapper.get('form[aria-label="Thông tin vật thể"]').trigger('submit');
  expect(writes).toEqual([]);
  wrapper.unmount();
});

it('expires the session from a dirty object inspector without prompting or leaving protected UI mounted', async () => {
  backend();
  const confirm = vi.fn(() => false);
  vi.stubGlobal('confirm', confirm);
  const { router, wrapper } = await open();
  await wrapper.get('#room-objects .navigator-add').trigger('click');
  await wrapper.get('input[aria-label="Tên vật thể"]').setValue('Unsaved beacon');
  expect(wrapper.text()).toContain('Vật thể có thay đổi chưa lưu');
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 120_000);
  window.dispatchEvent(new Event('focus'));
  await flushPromises();
  expect(router.currentRoute.value.name).toBe('login');
  expect(wrapper.find('[data-testid="object-editor-panel"]').exists()).toBe(false);
  expect(confirm).not.toHaveBeenCalled();
  expect(writes).toEqual([]);
  wrapper.unmount();
});
