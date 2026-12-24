// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClient, ApiClientError } from './client';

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
});
