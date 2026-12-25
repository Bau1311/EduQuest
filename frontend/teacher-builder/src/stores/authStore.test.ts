// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, ApiClientError } from '../api/client';
import { createAppRouter } from '../router';
import DashboardView from '../views/DashboardView.vue';
import { useAuthStore } from './authStore';

describe('Teacher Builder Auth Store, Router Guards & Role Navigation', () => {
  const fetchMock = vi.fn();
  const localSetItem = vi.fn();
  const sessionSetItem = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('localStorage', { setItem: localSetItem, getItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn(), length: 0 });
    vi.stubGlobal('sessionStorage', { setItem: sessionSetItem, getItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn(), length: 0 });
    useAuthStore().resetForTesting();
  });

  afterEach(() => {
    useAuthStore().resetForTesting();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('logs in teacher and keeps token out of localStorage/sessionStorage', async () => {
    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            token: 'teacher-token-xyz',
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

    const store = useAuthStore();
    const user = await store.login('teacher@eduquest.test', 'StrongPass123!');

    expect(user.role).toBe('teacher');
    expect(store.isAuthenticated.value).toBe(true);
    expect(localSetItem).not.toHaveBeenCalled();
    expect(sessionSetItem).not.toHaveBeenCalled();
  });

  it('rejects missing credentials and handles 401 login failure', async () => {
    const store = useAuthStore();
    await expect(store.login('', '')).rejects.toThrow(ApiClientError);

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials.' },
        }),
        { status: 401 },
      ),
    );

    await expect(store.login('teacher@eduquest.test', 'bad')).rejects.toMatchObject({
      status: 401,
    });
    expect(store.isAuthenticated.value).toBe(false);
  });

  it('clears session on 401 protected call and on expired token', async () => {
    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    fetchMock
      .mockResolvedValueOnce(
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
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Unauthenticated.' }), { status: 401 }),
      );

    const store = useAuthStore();
    await store.login('teacher@eduquest.test', 'StrongPass123!');
    await expect(apiClient.me()).rejects.toMatchObject({ status: 401 });
    expect(store.isAuthenticated.value).toBe(false);

    const pastExpiry = new Date(Date.now() - 1000).toISOString();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            token: 'expired',
            token_type: 'Bearer',
            expires_at: pastExpiry,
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
    await expect(store.login('teacher@eduquest.test', 'StrongPass123!')).rejects.toMatchObject({
      code: 'SESSION_EXPIRED',
    });
    expect(store.isAuthenticated.value).toBe(false);
  });

  it('redirects unauthenticated users from protected routes to login', async () => {
    const router = createAppRouter(true);
    await router.push('/');
    await router.isReady();

    expect(router.currentRoute.value.name).toBe('login');
  });

  it('blocks student role from authoring dashboard and supports logout', async () => {
    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              token: 'student-token',
              token_type: 'Bearer',
              expires_at: futureExpiry,
              user: {
                id: 3,
                name: 'Student One',
                email: 'student@eduquest.test',
                role: 'student',
                status: 'active',
                last_login_at: null,
              },
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { message: 'Logged out.' } }), { status: 200 }),
      );

    const store = useAuthStore();
    await store.login('student@eduquest.test', 'StrongPass123!');

    const router = createAppRouter(true);
    await router.push('/');
    await router.isReady();

    const wrapper = mount(DashboardView, {
      global: { plugins: [router] },
    });

    expect(wrapper.find('[data-testid="restricted-panel"]').exists()).toBe(true);

    await store.logout();
    expect(store.isAuthenticated.value).toBe(false);
  });
});
