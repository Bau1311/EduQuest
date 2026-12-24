import { computed, reactive } from 'vue';
import { apiClient, ApiClientError } from '../api/client';
import type { AuthUser, UserRole } from '../types/api';

interface AuthState {
  // Token is stored strictly in memory—never persisted to localStorage or sessionStorage.
  token: string | null;
  user: AuthUser | null;
  expiresAt: string | null;
  sessionMessage: string | null;
}

const state = reactive<AuthState>({
  token: null,
  user: null,
  expiresAt: null,
  sessionMessage: null,
});

function isExpired(): boolean {
  if (!state.expiresAt) {
    return false;
  }

  return Date.now() >= Date.parse(state.expiresAt);
}

function getToken(): string | null {
  if (state.token && isExpired()) {
    handleUnauthorized('Your session has expired. Please sign in again.');
    return null;
  }

  return state.token;
}

function clearSession(message: string | null): void {
  state.token = null;
  state.user = null;
  state.expiresAt = null;
  state.sessionMessage = message;
}

function handleUnauthorized(message = 'Your session has expired. Please sign in again.'): void {
  clearSession(message);
}

apiClient.configureAuth(getToken, () => handleUnauthorized());

export function useAuthStore() {
  const isAuthenticated = computed(() => getToken() !== null && state.user !== null);

  function hasRole(roles: UserRole[]): boolean {
    if (!state.user) {
      return false;
    }

    return roles.includes(state.user.role);
  }

  async function login(email: string, password: string): Promise<AuthUser> {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      throw new ApiClientError(422, 'VALIDATION_ERROR', 'Email and password are required.');
    }

    const response = await apiClient.login({
      email: trimmedEmail,
      password,
      device_name: 'teacher-builder',
    });

    state.token = response.data.token;
    state.user = response.data.user;
    state.expiresAt = response.data.expires_at;
    state.sessionMessage = null;

    return response.data.user;
  }

  async function logout(): Promise<void> {
    try {
      if (state.token) {
        await apiClient.logout();
      }
    } catch {
      // Clear local session even if token already expired
    } finally {
      clearSession(null);
    }
  }

  function resetForTesting(): void {
    clearSession(null);
  }

  return {
    state,
    isAuthenticated,
    isExpired,
    hasRole,
    login,
    logout,
    handleUnauthorized,
    resetForTesting,
  };
}
