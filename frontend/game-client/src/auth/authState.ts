import { apiClient, ApiClientError } from '../api/client';
import type { AuthUser } from '../types/api';

export interface AuthSessionSnapshot {
  user: AuthUser | null;
  expiresAt: string | null;
  isAuthenticated: boolean;
  sessionMessage: string | null;
}

type AuthListener = (snapshot: AuthSessionSnapshot) => void;

export class InMemoryAuthState {
  // Token is strictly held in memory—never persisted to localStorage or sessionStorage.
  private token: string | null = null;
  private user: AuthUser | null = null;
  private expiresAt: string | null = null;
  private sessionMessage: string | null = null;
  private readonly listeners = new Set<AuthListener>();

  constructor() {
    apiClient.configureAuth(
      () => this.getToken(),
      () => this.handleUnauthorized('Your session has expired. Please sign in again.'),
    );
  }

  getToken(): string | null {
    if (this.token && this.isExpired()) {
      this.handleUnauthorized('Your session has expired. Please sign in again.');
      return null;
    }

    return this.token;
  }

  getUser(): AuthUser | null {
    return this.user;
  }

  isExpired(): boolean {
    if (!this.expiresAt) {
      return false;
    }

    return Date.now() >= Date.parse(this.expiresAt);
  }

  isAuthenticated(): boolean {
    return this.getToken() !== null && this.user !== null;
  }

  getSnapshot(): AuthSessionSnapshot {
    return {
      user: this.user,
      expiresAt: this.expiresAt,
      isAuthenticated: this.isAuthenticated(),
      sessionMessage: this.sessionMessage,
    };
  }

  subscribe(listener: AuthListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  async login(email: string, password: string): Promise<AuthUser> {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      throw new ApiClientError(422, 'VALIDATION_ERROR', 'Email and password are required.');
    }

    const response = await apiClient.login({
      email: trimmedEmail,
      password,
      device_name: 'game-client',
    });

    this.token = response.data.token;
    this.user = response.data.user;
    this.expiresAt = response.data.expires_at;
    this.sessionMessage = null;
    this.notify();

    return response.data.user;
  }

  async logout(): Promise<void> {
    try {
      if (this.token) {
        await apiClient.logout();
      }
    } catch {
      // Clear local session even if server token already expired
    } finally {
      this.clearSession(null);
    }
  }

  handleUnauthorized(message = 'Session expired. Please log in again.'): void {
    this.clearSession(message);
  }

  private clearSession(message: string | null): void {
    this.token = null;
    this.user = null;
    this.expiresAt = null;
    this.sessionMessage = message;
    this.notify();
  }

  private notify(): void {
    const snapshot = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

export const authState = new InMemoryAuthState();
