import type {
  ApiErrorResponse,
  ApiResponse,
  AuthUser,
  LoginPayload,
  LoginResponseData,
} from '../types/api';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000/api/v1';

export interface RequestSession {
  token: string;
  signal: AbortSignal;
}

type AuthMode = 'protected' | 'public' | 'revoke';
const INVALID_SESSION_MESSAGE = 'Your session is no longer valid. Please sign in again.';
const HTTP_MESSAGES: Partial<Record<number, string>> = {
  401: INVALID_SESSION_MESSAGE,
  403: 'You do not have permission to perform this action.',
  404: 'The requested resource could not be found.',
  409: 'This action conflicts with the current state of the resource.',
  422: 'Some fields need attention.',
};

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: Record<string, string[]>;

  constructor(
    status: number,
    code: string,
    message: string,
    fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export class ApiClient {
  private readonly baseUrl: string;
  private sessionProvider: (() => RequestSession | null) | null = null;
  private unauthorizedHandler: ((error: ApiClientError) => void) | null = null;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  configureAuth(
    sessionProvider: () => RequestSession | null,
    onUnauthorized: (error: ApiClientError) => void,
  ): void {
    this.sessionProvider = sessionProvider;
    this.unauthorizedHandler = onUnauthorized;
  }

  async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
    signal?: AbortSignal,
    authMode: AuthMode = 'protected',
  ): Promise<T> {
    const session = authMode === 'public' ? null : this.sessionProvider?.() ?? null;
    if (authMode !== 'public' && this.sessionProvider && !session) {
      throw new ApiClientError(401, 'AUTH_REQUIRED', INVALID_SESSION_MESSAGE);
    }
    // Revocation must reach the server after the local session is cleared.
    const requestSignal = session && authMode === 'protected'
      ? signal ? AbortSignal.any([signal, session.signal]) : session.signal
      : signal;
    requestSignal?.throwIfAborted();

    const headers: Record<string, string> = {
      Accept: 'application/json',
    };

    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    if (session) {
      headers['Authorization'] = `Bearer ${session.token}`;
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: requestSignal,
      cache: 'no-store',
    });
    if (authMode === 'protected') session?.signal.throwIfAborted();

    if (!response.ok) {
      let code = 'HTTP_ERROR';
      let message = HTTP_MESSAGES[response.status] ?? `Request failed with status ${response.status}`;
      let fieldErrors: Record<string, string[]> = {};

      try {
        const errorJson = (await response.json()) as ApiErrorResponse;
        if (errorJson.error) {
          code = errorJson.error.code ?? code;
          message = errorJson.error.message ?? message;
          fieldErrors = errorJson.error.details ?? {};
        } else if (errorJson.message) {
          message = errorJson.message;
          fieldErrors = errorJson.errors ?? {};
          if (response.status === 422) {
            code = 'VALIDATION_ERROR';
          }
        }
      } catch {
        // Ignore JSON parse errors on non-JSON error responses
      }
      if (authMode === 'protected') session?.signal.throwIfAborted();

      const error = new ApiClientError(response.status, code, message, fieldErrors);
      if (
        authMode === 'protected' &&
        session &&
        (response.status === 401 || (response.status === 403 && code === 'ACCOUNT_INACTIVE')) &&
        this.sessionProvider?.() === session
      ) {
        this.unauthorizedHandler?.(error);
      } else {
        requestSignal?.throwIfAborted();
      }
      throw error;
    }

    requestSignal?.throwIfAborted();
    const data = (await response.json()) as T;
    if (authMode === 'protected' && session) this.sessionProvider?.();
    requestSignal?.throwIfAborted();
    return data;
  }

  get<T>(path: string, signal?: AbortSignal): Promise<T> {
    return this.request<T>('GET', path, undefined, signal);
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('POST', path, body);
  }

  patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('PATCH', path, body);
  }

  delete<T>(path: string): Promise<T> {
    return this.request<T>('DELETE', path);
  }

  login(payload: LoginPayload): Promise<ApiResponse<LoginResponseData>> {
    return this.request<ApiResponse<LoginResponseData>>('POST', '/auth/login', payload, undefined, 'public');
  }

  logout(): Promise<ApiResponse<{ message: string }>> {
    return this.request<ApiResponse<{ message: string }>>('POST', '/auth/logout', undefined, undefined, 'revoke');
  }

  me(): Promise<ApiResponse<AuthUser>> {
    return this.get<ApiResponse<AuthUser>>('/auth/me');
  }
}

export const apiClient = new ApiClient();
