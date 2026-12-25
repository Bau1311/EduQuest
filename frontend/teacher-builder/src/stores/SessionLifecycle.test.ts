// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import App from '../App.vue';
import { createAppRouter } from '../router';
import { useAuthStore } from './authStore';

const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const auth = useAuthStore();

function signInResponse(token = 'teacher', lifetime = 60_000): Response {
  return Response.json({
    data: {
      token,
      expires_at: new Date(Date.now() + lifetime).toISOString(),
      user: { id: 2, name: 'Teacher', role: 'teacher', status: 'active' },
    },
  });
}

function errorResponse(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

function hangingResponse() {
  let resolve!: (value: Response) => void;
  const promise = new Promise<Response>((done) => { resolve = done; });
  fetch.mockReturnValueOnce(promise);
  return resolve;
}

async function signIn(token?: string, lifetime?: number): Promise<void> {
  fetch.mockResolvedValueOnce(signInResponse(token, lifetime));
  await auth.login('teacher@example.test', 'password');
}

async function openCourse() {
  fetch.mockImplementation(async (url) => {
    if (url.includes('?page=')) {
      return Response.json({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } });
    }
    const id = Number(new URL(url).pathname.split('/').at(-1));
    return Response.json({ data: { id, code: `C${id}`, title: `Protected course ${id}`, status: 'active' } });
  });
  const router = createAppRouter(true);
  await router.push('/courses/1');
  const wrapper = mount(App, { global: { plugins: [router] } });
  await flushPromises();
  await wrapper.get('input[type="text"]').setValue('Unsaved code');
  return { router, wrapper };
}

beforeEach(() => {
  auth.resetForTesting();
  fetch.mockReset();
  vi.stubGlobal('fetch', fetch);
});

afterEach(() => {
  auth.resetForTesting();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('expires proactively without requiring navigation or another API request', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  await signIn('short-lived', 500);
  await vi.advanceTimersByTimeAsync(499);
  expect(auth.isAuthenticated.value).toBe(true);
  await vi.advanceTimersByTimeAsync(1);
  expect(auth.isAuthenticated.value).toBe(false);
  expect(auth.state.user).toBeNull();
  expect(auth.state.sessionMessage).toContain('hết hạn');
  await expect(apiClient.me()).rejects.toMatchObject({ status: 401, code: 'AUTH_REQUIRED' });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('retains the current session after a generic 403 and ends it for ACCOUNT_INACTIVE', async () => {
  await signIn();
  fetch.mockResolvedValueOnce(errorResponse(403, 'FORBIDDEN', 'This course is unavailable.'));
  await expect(apiClient.me()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  expect(auth.isAuthenticated.value).toBe(true);
  fetch.mockResolvedValueOnce(errorResponse(403, 'ACCOUNT_INACTIVE', 'This account is suspended.'));
  await expect(apiClient.me()).rejects.toMatchObject({ status: 403, code: 'ACCOUNT_INACTIVE' });
  expect(auth.isAuthenticated.value).toBe(false);
  expect(auth.state.sessionMessage).toBe('This account is suspended.');
});

it.each([[401, 'UNAUTHENTICATED'], [403, 'ACCOUNT_INACTIVE']])(
  'ignores a late %s %s from a previous session even when the bearer string is the same',
  async (status, code) => {
    await signIn('same-bearer');
    const resolve = hangingResponse();
    const oldRequest = apiClient.me();
    const rejected = expect(oldRequest).rejects.toMatchObject({ name: 'AbortError' });
    await signIn('same-bearer');
    expect(fetch.mock.calls.at(-1)?.[1]?.headers).not.toHaveProperty('Authorization');
    const activeSession = auth.sessionId.value;
    resolve(errorResponse(status, code, 'Old session.'));
    await rejected;
    expect(auth.isAuthenticated.value).toBe(true);
    expect(auth.sessionId.value).toBe(activeSession);
    expect(auth.state.sessionMessage).toBeNull();
  },
);

it('forced logout bypasses a dirty editor and removes all protected content', async () => {
  await signIn();
  const confirm = vi.fn(() => false);
  vi.stubGlobal('confirm', confirm);
  const { router, wrapper } = await openCourse();
  expect(wrapper.text()).toContain('Protected course 1');
  fetch.mockResolvedValueOnce(errorResponse(401, 'UNAUTHENTICATED', 'Token revoked.'));
  await expect(apiClient.me()).rejects.toMatchObject({ status: 401 });
  await flushPromises();

  expect(confirm).not.toHaveBeenCalled();
  expect(router.currentRoute.value.name).toBe('login');
  expect(wrapper.text()).toContain('Phiên đăng nhập không còn hợp lệ');
  expect(wrapper.text()).not.toContain('Protected course');
  expect(wrapper.find('[data-testid="archive-course-btn"]').exists()).toBe(false);
  expect(auth.state.user).toBeNull();
  const protectedRequests = fetch.mock.calls.length;
  await router.push('/courses/1');
  expect(router.currentRoute.value.name).toBe('login');
  expect(fetch).toHaveBeenCalledTimes(protectedRequests);
  wrapper.unmount();
});

it('confirms route parameter changes, leaving the editor, and ordinary sign-out once', async () => {
  await signIn();
  const confirm = vi.fn(() => false);
  vi.stubGlobal('confirm', confirm);
  const { router, wrapper } = await openCourse();

  await router.push('/courses/1?tab=details');
  expect(confirm).not.toHaveBeenCalled();
  await router.push('/courses/2');
  expect(router.currentRoute.value.params.courseId).toBe('1');
  expect(confirm).toHaveBeenCalledTimes(1);
  await router.push('/');
  expect(router.currentRoute.value.name).toBe('course-detail');
  expect(confirm).toHaveBeenCalledTimes(2);
  await wrapper.get('button[aria-label="Đăng xuất"]').trigger('click');
  expect(auth.isAuthenticated.value).toBe(true);
  expect(confirm).toHaveBeenCalledTimes(3);
  expect(fetch.mock.calls.some(([url]) => url.endsWith('/auth/logout'))).toBe(false);

  confirm.mockReturnValue(true);
  const resolveLogout = hangingResponse();
  await wrapper.get('button[aria-label="Đăng xuất"]').trigger('click');
  await flushPromises();
  expect(confirm).toHaveBeenCalledTimes(4);
  expect(router.currentRoute.value.name).toBe('login');
  expect(wrapper.text()).not.toContain('Protected course');
  expect(fetch.mock.calls.at(-1)?.[1]?.headers).toHaveProperty('Authorization', 'Bearer teacher');

  await signIn('new-session');
  resolveLogout(errorResponse(401, 'UNAUTHENTICATED', 'Old token.'));
  await flushPromises();
  expect(auth.isAuthenticated.value).toBe(true);
  wrapper.unmount();
});
