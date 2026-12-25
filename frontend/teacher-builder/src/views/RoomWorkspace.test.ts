// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../App.vue';
import { createAppRouter } from '../router';
import { useAuthStore } from '../stores/authStore';
import type { OpaqueJson } from '../types/api';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const game = { id: 4, course_id: 1, title: 'Signals', status: 'draft', version: 1 };
const room = { id: 8, game_id: 4, name: 'Archive', description: null, sort_order: 1 };
const payloads: object[] = [];

beforeEach(async () => {
  useAuthStore().resetForTesting();
  payloads.length = 0;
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

async function open(
  layout: OpaqueJson | null,
  normalizeLayout: (value: OpaqueJson | null) => OpaqueJson | null = (value) => value,
) {
  let saved = { ...room, layout };
  fetchMock.mockImplementation(async (url, init) => {
    const { pathname } = new URL(url);
    if (pathname.endsWith('/games/4')) return Response.json({ data: game });
    if (pathname.endsWith('/games/4/rooms/8')) {
      if (init?.method === 'PATCH') {
        const payload = JSON.parse(String(init.body));
        payloads.push(payload);
        saved = { ...saved, ...payload };
        if ('layout' in payload) saved.layout = normalizeLayout(payload.layout);
      }
      return Response.json({ data: saved });
    }
    expect(pathname).toBe('/api/v1/rooms/8/objects');
    return Response.json({ data: [], meta: { current_page: 1, last_page: 1, per_page: 50, total: 0 } });
  });
  const router = createAppRouter(true);
  await router.push('/games/4/rooms/8');
  const wrapper = mount(App, { global: { plugins: [router] } });
  await flushPromises();
  return wrapper;
}

it.each([
  { label: 'null', layout: null },
  { label: 'an empty object', layout: {} },
  { label: 'an empty array', layout: [] },
  { label: 'unknown nested values', layout: { migration: ['opaque', { options: [1, 2] }] } },
])('omits layout from a metadata-only save with $label', async ({ layout }) => {
  const wrapper = await open(layout);
  const layoutField = wrapper.get('textarea[aria-label="Cấu hình bố cục (Layout JSON)"]');
  expect((layoutField.element as HTMLTextAreaElement).value).toBe(JSON.stringify(layout, null, 2));
  expect(wrapper.get('.advanced-json').attributes('open')).toBeUndefined();
  await wrapper.get('#room-details-form input').setValue('New name');
  expect(wrapper.text()).toContain('Phòng có thay đổi chưa lưu');
  await wrapper.get('#room-details-form').trigger('submit');
  await flushPromises();
  expect(payloads).toEqual([{ name: 'New name' }]);
  expect(wrapper.text()).toContain('Đã lưu thông tin phòng.');
  expect(wrapper.text()).not.toContain('Phòng có thay đổi chưa lưu');
  expect((layoutField.element as HTMLTextAreaElement).value).toBe(JSON.stringify(layout, null, 2));
  wrapper.unmount();
});

it('opens Advanced on invalid input and sends explicit empty and null layouts separately', async () => {
  const wrapper = await open({ unknown: true });
  const field = wrapper.get('textarea[aria-label="Cấu hình bố cục (Layout JSON)"]');
  const form = wrapper.get('#room-details-form');
  await field.setValue('{ bad');
  await form.trigger('submit');
  expect(payloads).toEqual([]);
  expect(wrapper.get('.advanced-json').attributes('open')).toBeDefined();
  expect(field.attributes('aria-invalid')).toBe('true');
  expect(wrapper.text()).toContain('Cú pháp JSON không hợp lệ.');
  await field.setValue('{}');
  await form.trigger('submit');
  await flushPromises();
  await field.setValue('null');
  await form.trigger('submit');
  await flushPromises();
  expect(payloads).toEqual([{ layout: {} }, { layout: null }]);
  wrapper.unmount();
});

it('uses the API returned empty array after an empty object save without rewriting it', async () => {
  const wrapper = await open(null, (value) =>
    value && Object.keys(value).length === 0 ? [] : value);
  const form = wrapper.get('#room-details-form');
  const layout = wrapper.get<HTMLTextAreaElement>('textarea[aria-label="Cấu hình bố cục (Layout JSON)"]');
  await layout.setValue('{}');
  await form.trigger('submit');
  await flushPromises();
  expect(layout.element.value).toBe('[]');
  expect(wrapper.text()).not.toContain('Phòng có thay đổi chưa lưu');

  await form.get('input').setValue('Updated room');
  await form.trigger('submit');
  await flushPromises();
  expect(payloads).toEqual([{ layout: {} }, { name: 'Updated room' }]);
  expect(layout.element.value).toBe('[]');
  wrapper.unmount();
});
