// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../App.vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import { createAppRouter } from '../router';
import { useAuthStore } from '../stores/authStore';

const store = useAuthStore();

afterEach(() => {
  store.resetForTesting();
  vi.unstubAllGlobals();
});

function page(data: object[], current = 1, last = 1, total = data.length): Response {
  return Response.json({ data, meta: { current_page: current, last_page: last, total, per_page: 8 } });
}

function login(role: 'teacher' | 'student'): Promise<unknown> {
  return store.login(`${role}@example.test`, 'test-password');
}

function user(role: 'teacher' | 'student'): Response {
  return Response.json({
    data: {
      token: 'test-token',
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      user: { id: 1, role, name: 'Test User', status: 'active' },
    },
  });
}

it('opens catalog links, tracks the current section, and filters across API and display pages', async () => {
  const items = Array.from({ length: 10 }, (_, index) => ({
    id: index + 1, course_id: index < 9 ? 1 : 2, title: `Escape room ${index + 1}`, status: 'draft', version: 1,
  }));
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith('/auth/login')) return user('teacher');
    if (url.endsWith('/courses?page=1')) return page([
      { id: 1, code: 'CS1', title: 'Computing', status: 'active' },
      { id: 2, code: 'CS2', title: 'Robotics', status: 'active' },
    ]);
    if (url.endsWith('/games?page=1')) return page(items.slice(0, 8), 1, 2, 10);
    if (url.endsWith('/games?page=2')) return page(items.slice(8), 2, 2, 10);
    throw new Error(`Unexpected request ${url}`);
  });
  vi.stubGlobal('fetch', fetch);
  await login('teacher');
  const router = createAppRouter(true);
  await router.push('/courses');
  const wrapper = mount(App, { global: { plugins: [router] } });
  await flushPromises();
  const nav = wrapper.get('nav[aria-label="Không gian làm việc"]');
  expect(nav.get('a[href="/courses"]').attributes('aria-current')).toBe('page');
  expect(fetch.mock.calls.some(([url]) => url.includes('/games'))).toBe(false);

  const toggle = wrapper.get('button[aria-label="Điều hướng không gian làm việc"]');
  await toggle.trigger('click');
  expect(toggle.attributes('aria-expanded')).toBe('true');
  await toggle.trigger('keydown', { key: 'Escape' });
  expect(toggle.attributes('aria-expanded')).toBe('false');
  await toggle.trigger('click');
  await nav.get('a[href="/games"]').trigger('click');
  await flushPromises();
  expect(router.currentRoute.value.name).toBe('games');
  expect(wrapper.get('button[aria-label="Điều hướng không gian làm việc"]').attributes('aria-expanded')).toBe('false');
  expect(wrapper.get('nav[aria-label="Không gian làm việc"] a[href="/games"]').attributes('aria-current')).toBe('page');
  expect(wrapper.find('.game-list a[href="/games/10"]').exists()).toBe(false);
  await wrapper.findAll('nav[aria-label="Phân trang trò chơi"] button')[1]!.trigger('click');
  expect(wrapper.get('.game-list a[href="/games/10"]').text()).toBe('Escape room 10');

  await wrapper.get('input[aria-label="Tìm kiếm trò chơi"]').setValue('Robotics');
  expect(wrapper.findAll('.game-list li')).toHaveLength(1);
  expect(wrapper.get('.game-list a[href="/games/10"]').text()).toBe('Escape room 10');
  expect(wrapper.find('nav[aria-label="Phân trang trò chơi"]').exists()).toBe(false);
  wrapper.unmount();
});

it('keeps authoring catalog navigation and data unavailable to student accounts', async () => {
  const fetch = vi.fn(async () => user('student'));
  vi.stubGlobal('fetch', fetch);
  await login('student');
  const router = createAppRouter(true);
  await router.push('/games');
  const wrapper = mount(App, { global: { plugins: [router] } });
  expect(router.currentRoute.value.name).toBe('home');
  expect(wrapper.find('nav[aria-label="Không gian làm việc"]').exists()).toBe(false);
  expect(wrapper.get('[data-testid="restricted-panel"]').text()).toContain('Không có quyền truy cập');
  expect(fetch).toHaveBeenCalledTimes(1);
  wrapper.unmount();
});

it('opens the existing game creation form for the course selected from the catalog', async () => {
  const course = { id: 2, code: 'CS2', title: 'Robotics', status: 'active' };
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith('/auth/login')) return user('teacher');
    if (url.endsWith('/courses?page=1')) return page([course]);
    if (url.endsWith('/courses/2')) return Response.json({ data: course });
    return page([]);
  });
  vi.stubGlobal('fetch', fetch);
  await login('teacher');
  const router = createAppRouter(true);
  await router.push('/games');
  const wrapper = mount(App, { global: { plugins: [router] } });
  await flushPromises();
  await wrapper.get('button[aria-controls="game-course-chooser"]').trigger('click');
  const chooser = wrapper.get('#game-course-chooser');
  expect(chooser.findAll('option')).toHaveLength(2);
  await chooser.get('select').setValue('2');
  await chooser.get('a[href="/courses/2?createGame=1"]').trigger('click');
  await flushPromises();
  expect(router.currentRoute.value.params.courseId).toBe('2');
  expect(wrapper.find('form[aria-label="Trò chơi mới"]').exists()).toBe(true);
  expect(fetch.mock.calls.some(([url]) => url.endsWith('/courses/2/games?page=1'))).toBe(true);
  wrapper.unmount();
});

it('links blank login errors to the controls and prevents duplicate pending sign-in', async () => {
  let finish!: (result: Response) => void;
  const fetch = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; }));
  vi.stubGlobal('fetch', fetch);
  const router = createAppRouter(true);
  await router.push('/login');
  const wrapper = mount(App, { global: { plugins: [router] } });
  await wrapper.get('form').trigger('submit');
  const email = wrapper.get('input[type="email"]');
  const password = wrapper.get('input[autocomplete="current-password"]');
  const describedBy = email.attributes('aria-describedby')!;
  expect(email.attributes('aria-invalid')).toBe('true');
  expect(wrapper.get(`[id="${describedBy}"]`).text()).toBe('Vui lòng nhập địa chỉ email.');
  expect(fetch).not.toHaveBeenCalled();
  await wrapper.get('button[aria-label="Hiện mật khẩu"]').trigger('click');
  expect(password.attributes('type')).toBe('text');
  await email.setValue('teacher@example.test');
  await password.setValue('bad-password');
  await wrapper.get('form').trigger('submit');
  await wrapper.get('form').trigger('submit');
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined();
  finish(Response.json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials.' } }, { status: 401 }));
  await flushPromises();
  expect(wrapper.get('.error-banner').text()).toContain('Invalid credentials.');
  expect(router.currentRoute.value.name).toBe('login');
  wrapper.unmount();
});

it('focuses the safe confirmation choice, traps Tab, and restores focus after Escape', async () => {
  const opener = document.createElement('button');
  document.body.append(opener);
  opener.focus();
  const wrapper = mount(ConfirmDialog, {
    attachTo: document.body,
    props: { open: false, title: 'Archive course', message: 'Existing records are preserved.' },
  });
  await wrapper.setProps({ open: true });
  await flushPromises();
  const cancel = wrapper.get('.btn-secondary');
  const confirm = wrapper.get('.btn-danger');
  expect(document.activeElement).toBe(cancel.element);
  await cancel.trigger('keydown', { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(confirm.element);
  await wrapper.setProps({ busy: true });
  const dialog = wrapper.get('[role="dialog"]');
  expect(document.activeElement).toBe(dialog.element);
  await dialog.trigger('keydown', { key: 'Escape' });
  await dialog.trigger('keydown', { key: 'Tab' });
  expect(wrapper.emitted('cancel')).toBeUndefined();
  expect(document.activeElement).toBe(dialog.element);
  await wrapper.setProps({ busy: false });
  expect(document.activeElement).toBe(cancel.element);
  await confirm.trigger('keydown', { key: 'Escape' });
  expect(wrapper.emitted('cancel')).toHaveLength(1);
  await wrapper.setProps({ open: false });
  await flushPromises();
  expect(document.activeElement).toBe(opener);
  wrapper.unmount();
  opener.remove();
});
