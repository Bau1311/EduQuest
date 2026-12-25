import type {
  ApiErrorResponse,
  ApiResponse,
  AuthUser,
  LoginPayload,
  LoginResponseData,
  RequestOptions,
} from '../types/api';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000/api/v1';

const DEFAULT_TIMEOUT_MS = 10000;

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function isAbortError(err: unknown): boolean {
  return err instanceof ApiClientError && err.code === 'REQUEST_ABORTED';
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
    options?: RequestOptions,
  ): Promise<T> {
    if (options?.signal?.aborted) {
      throw new ApiClientError(0, 'REQUEST_ABORTED', 'The request was cancelled.');
    }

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

    const controller = new AbortController();
    let timedOut = false;
    let callerAborted = false;

    const onCallerAbort = (): void => {
      callerAborted = true;
      controller.abort();
    };

    if (options?.signal) {
      options.signal.addEventListener('abort', onCallerAbort, { once: true });
    }

    const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch (err) {
      if (callerAborted || options?.signal?.aborted) {
        throw new ApiClientError(0, 'REQUEST_ABORTED', 'The request was cancelled.');
      }
      if (timedOut || (err instanceof DOMException && err.name === 'AbortError')) {
        throw new ApiClientError(408, 'REQUEST_TIMEOUT', 'The server request timed out.');
      }
      throw new ApiClientError(0, 'NETWORK_ERROR', 'Unable to reach the EduQuest server.');
    } finally {
      clearTimeout(timeoutId);
      options?.signal?.removeEventListener('abort', onCallerAbort);
    }

    if (!response.ok) {
      let code = 'HTTP_ERROR';
      let message = `Request failed with status ${response.status}`;

      try {
        const errorJson = (await response.json()) as ApiErrorResponse;
        if (errorJson.error) {
          code = errorJson.error.code ?? code;
          message = errorJson.error.message ?? message;
        } else if (errorJson.message) {
          message = errorJson.message;
        }
      } catch {
        // Ignore JSON parse errors on non-JSON error responses
      }

      if (response.status === 401 && path !== '/auth/login') {
        this.unauthorizedHandler?.();
      }

      throw new ApiClientError(response.status, code, message);
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new ApiClientError(500, 'MALFORMED_RESPONSE', 'Invalid JSON response from server.');
    }
  }

  get<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>('GET', path, undefined, options);
  }

  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>('POST', path, body, options);
  }

  login(payload: LoginPayload): Promise<ApiResponse<LoginResponseData>> {
    return this.request<ApiResponse<LoginResponseData>>('POST', '/auth/login', payload);
  }

  logout(): Promise<ApiResponse<{ message: string }>> {
    return this.request<ApiResponse<{ message: string }>>('POST', '/auth/logout');
  }

  me(): Promise<ApiResponse<AuthUser>> {
    return this.request<ApiResponse<AuthUser>>('GET', '/auth/me');
  }
}

export const apiClient = new ApiClient();
