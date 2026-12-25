import { computed, ref, shallowRef } from 'vue';
import { apiClient, ApiClientError, type RequestSession } from '../api/client';
import type { AuthUser, UserRole } from '../types/api';

interface Session extends RequestSession {
  id: number;
  expiresAt: number;
  user: AuthUser;
  controller: AbortController;
}

const EXPIRED_MESSAGE = 'Your session has expired. Please sign in again.';
const INVALID_SESSION_MESSAGE = 'Your session is no longer valid. Please sign in again.';
const MAX_TIMEOUT = 2_147_483_647;

// The session and its bearer token are kept only in memory.
const session = shallowRef<Session | null>(null);
const notice = ref<string | null>(null);
let expiryTimer: ReturnType<typeof setTimeout> | undefined;
let sessionSequence = 0;
let loginAttempt = 0;

const sessionId = computed(() => session.value?.id ?? null);
const isAuthenticated = computed(() => session.value !== null);
const state = {
  get user() { return session.value?.user ?? null; },
  get sessionMessage() { return notice.value; },
};

function clearSession(message: string | null): void {
  const previous = session.value;
  clearTimeout(expiryTimer);
  loginAttempt += 1;
  notice.value = message;
  session.value = null;
  previous?.controller.abort();
}

function currentSession(): Session | null {
  if (session.value && Date.now() >= session.value.expiresAt) {
    clearSession(EXPIRED_MESSAGE);
  }
  return session.value;
}

function scheduleExpiry(current: Session): void {
  clearTimeout(expiryTimer);
  const remaining = current.expiresAt - Date.now();
  expiryTimer = setTimeout(() => {
    if (session.value !== current) return;
    if (currentSession() === current) scheduleExpiry(current);
  }, Math.max(0, Math.min(remaining, MAX_TIMEOUT)));
}

apiClient.configureAuth(currentSession, (error) => {
  clearSession(error.code === 'ACCOUNT_INACTIVE' ? error.message : INVALID_SESSION_MESSAGE);
});

export function useAuthStore() {
  function hasRole(roles: UserRole[]): boolean {
    const user = state.user;
    return user !== null && roles.includes(user.role);
  }

  async function login(email: string, password: string): Promise<AuthUser> {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      throw new ApiClientError(422, 'VALIDATION_ERROR', 'Email and password are required.');
    }

    const attempt = ++loginAttempt;
    const { data } = await apiClient.login({
      email: trimmedEmail,
      password,
      device_name: 'teacher-builder',
    });
    if (attempt !== loginAttempt) throw new DOMException('Sign-in was superseded.', 'AbortError');
    const expiresAt = Date.parse(data.expires_at);
    if (!data.token || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      throw new ApiClientError(401, 'SESSION_EXPIRED', EXPIRED_MESSAGE);
    }
    if (data.user.status !== 'active') {
      throw new ApiClientError(403, 'ACCOUNT_INACTIVE', 'This account is inactive.');
    }

    const previous = session.value;
    const controller = new AbortController();
    const next = {
      id: ++sessionSequence,
      token: data.token,
      user: data.user,
      expiresAt,
      controller,
      signal: controller.signal,
    };
    notice.value = null;
    session.value = next;
    previous?.controller.abort();
    scheduleExpiry(next);
    return data.user;
  }

  async function logout(): Promise<void> {
    if (!currentSession()) return;
    const revocation = apiClient.logout();
    clearSession(null);
    try {
      await revocation;
    } catch {
      // Local credentials were discarded. The outcome of server revocation is unknown.
    }
  }

  return {
    state,
    sessionId,
    isAuthenticated,
    checkExpiry: () => { currentSession(); },
    hasRole,
    login,
    logout,
    resetForTesting: () => clearSession(null),
  };
}
