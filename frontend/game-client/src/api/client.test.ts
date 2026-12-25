// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClient, ApiClientError, isAbortError } from './client';

describe('Phase 5.6: Game Client ApiClient Error Matrix', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([401, 403, 404, 409, 422, 429, 500])(
    'maps HTTP %i responses to ApiClientError',
    async (status) => {
      const onUnauthorized = vi.fn();
      const client = new ApiClient('http://127.0.0.1:8000/api/v1');
      client.configureAuth(() => 'token', onUnauthorized);

      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: `ERR_${status}`, message: `Error ${status}` } }),
          { status },
        ),
      );

      await expect(client.get('/games')).rejects.toMatchObject({
        status,
        code: `ERR_${status}`,
      });

      if (status === 401) {
        expect(onUnauthorized).toHaveBeenCalledTimes(1);
      } else {
        expect(onUnauthorized).not.toHaveBeenCalled();
      }
    },
  );

  it('maps network failure and timeout to ApiClientError', async () => {
    const client = new ApiClient('http://127.0.0.1:8000/api/v1');
    fetchMock.mockRejectedValueOnce(new TypeError('Network down'));

    await expect(client.get('/games')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });

    fetchMock.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
    await expect(client.get('/games')).rejects.toBeInstanceOf(ApiClientError);
  });

  it('distinguishes caller AbortSignal cancellation from timeout', async () => {
    const client = new ApiClient('http://127.0.0.1:8000/api/v1');
    const controller = new AbortController();
    controller.abort();

    try {
      await client.get('/games', { signal: controller.signal });
      expect.unreachable('Expected pre-aborted request to reject');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiClientError);
      expect(isAbortError(err)).toBe(true);
      expect((err as ApiClientError).status).toBe(0);
      expect(fetchMock).not.toHaveBeenCalled();
    }

    const inflightController = new AbortController();
    fetchMock.mockImplementationOnce(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );

    const pending = client.get('/games', { signal: inflightController.signal });
    inflightController.abort();

    await expect(pending).rejects.toMatchObject({
      status: 0,
      code: 'REQUEST_ABORTED',
    });
  });

  it('maps invalid JSON on 200 OK to MALFORMED_RESPONSE', async () => {
    const client = new ApiClient('http://127.0.0.1:8000/api/v1');
    fetchMock.mockResolvedValueOnce(new Response('not-json', { status: 200 }));

    await expect(client.get('/games')).rejects.toMatchObject({
      status: 500,
      code: 'MALFORMED_RESPONSE',
    });
  });
});
