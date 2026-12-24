import type {
  ApiErrorResponse,
  ApiResponse,
  AuthUser,
  LoginPayload,
  LoginResponseData,
} from '../types/api';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000/api/v1';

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
  private tokenProvider: (() => string | null) | null = null;
  private unauthorizedHandler: (() => void) | null = null;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  configureAuth(
    tokenProvider: () => string | null,
    onUnauthorized: () => void,
  ): void {
    this.tokenProvider = tokenProvider;
    this.unauthorizedHandler = onUnauthorized;
  }

  async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };

    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const token = this.tokenProvider?.() ?? null;
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });

    if (!response.ok) {
      let code = 'HTTP_ERROR';
      let message = `Request failed with status ${response.status}`;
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

      if (response.status === 401 && path !== '/auth/login') {
        this.unauthorizedHandler?.();
      }

      throw new ApiClientError(response.status, code, message, fieldErrors);
    }

    return (await response.json()) as T;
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
    return this.post<ApiResponse<LoginResponseData>>('/auth/login', payload);
  }

  logout(): Promise<ApiResponse<{ message: string }>> {
    return this.post<ApiResponse<{ message: string }>>('/auth/logout');
  }

  me(): Promise<ApiResponse<AuthUser>> {
    return this.get<ApiResponse<AuthUser>>('/auth/me');
  }
}

export const apiClient = new ApiClient();
