// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, ApiClientError } from '../api/client';
import { InMemoryAuthState } from './authState';

describe('Game Client InMemoryAuthState', () => {
  const fetchMock = vi.fn();
  const localSetItem = vi.fn();
  const sessionSetItem = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('localStorage', { setItem: localSetItem, getItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn(), length: 0 });
    vi.stubGlobal('sessionStorage', { setItem: sessionSetItem, getItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn(), length: 0 });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('logs in successfully and keeps token in memory only', async () => {
    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            token: 'secret-token-123',
            token_type: 'Bearer',
            expires_at: futureExpiry,
            user: {
              id: 1,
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
    );

    const state = new InMemoryAuthState();
    const user = await state.login('student@eduquest.test', 'StrongPass123!');

    expect(user.role).toBe('student');
    expect(state.isAuthenticated()).toBe(true);
    expect(state.getToken()).toBe('secret-token-123');
    expect(localSetItem).not.toHaveBeenCalled();
    expect(sessionSetItem).not.toHaveBeenCalled();
  });

  it('rejects missing credentials without calling API', async () => {
    const state = new InMemoryAuthState();

    await expect(state.login('', '')).rejects.toThrow(ApiClientError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('handles login failure (401 INVALID_CREDENTIALS)', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials.' },
        }),
        { status: 401 },
      ),
    );

    const state = new InMemoryAuthState();
    await expect(state.login('student@eduquest.test', 'wrong')).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
    });
    expect(state.isAuthenticated()).toBe(false);
  });

  it('clears session on 401 response from protected endpoint', async () => {
    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              token: 'token-abc',
              token_type: 'Bearer',
              expires_at: futureExpiry,
              user: {
                id: 1,
                name: 'Student',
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
        new Response(JSON.stringify({ message: 'Unauthenticated.' }), { status: 401 }),
      );

    const state = new InMemoryAuthState();
    await state.login('student@eduquest.test', 'StrongPass123!');

    await expect(apiClient.me()).rejects.toMatchObject({ status: 401 });
    expect(state.isAuthenticated()).toBe(false);
    expect(state.getSnapshot().sessionMessage).toContain('expired');
  });

  it('detects expired session and clears token', async () => {
    const pastExpiry = new Date(Date.now() - 1000).toISOString();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            token: 'expired-token',
            token_type: 'Bearer',
            expires_at: pastExpiry,
            user: {
              id: 1,
              name: 'Student',
              email: 'student@eduquest.test',
              role: 'student',
              status: 'active',
              last_login_at: null,
            },
          },
        }),
        { status: 200 },
      ),
    );

    const state = new InMemoryAuthState();
    await state.login('student@eduquest.test', 'StrongPass123!');

    expect(state.isAuthenticated()).toBe(false);
    expect(state.getToken()).toBeNull();
  });

  it('logs out and revokes local memory state', async () => {
    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              token: 'token-abc',
              token_type: 'Bearer',
              expires_at: futureExpiry,
              user: {
                id: 1,
                name: 'Student',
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

    const state = new InMemoryAuthState();
    await state.login('student@eduquest.test', 'StrongPass123!');
    await state.logout();

    expect(state.isAuthenticated()).toBe(false);
    expect(state.getToken()).toBeNull();
  });
});
