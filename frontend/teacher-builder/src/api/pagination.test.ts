import { afterEach, expect, it, vi } from 'vitest';
import { getAllPages } from './pagination';

afterEach(() => vi.unstubAllGlobals());

function page(ids: number[], current: number, last: number, total: number): Response {
  return Response.json({
    data: ids.map((id) => ({ id })),
    meta: { current_page: current, last_page: last, per_page: 2, total },
  });
}

it('loads later pages in order and deduplicates records by ID', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(page([1, 2], 1, 3, 4))
    .mockResolvedValueOnce(page([2, 3], 2, 3, 4))
    .mockResolvedValueOnce(page([4], 3, 3, 4));
  vi.stubGlobal('fetch', fetch);

  expect(await getAllPages('/courses')).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]);
  expect(fetch.mock.calls.map(([url]) => new URL(url).search)).toEqual([
    '?page=1', '?page=2', '?page=3',
  ]);
});

it('rejects missing metadata, shifting totals and a partial sibling list', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);

  fetch.mockResolvedValueOnce(Response.json({ data: [] }));
  await expect(getAllPages('/courses')).rejects.toMatchObject({ code: 'INCONSISTENT_PAGINATION' });

  fetch.mockResolvedValueOnce(page([1, 2], 1, 2, 3)).mockResolvedValueOnce(page([3, 4], 2, 2, 4));
  await expect(getAllPages('/courses')).rejects.toMatchObject({ code: 'INCONSISTENT_PAGINATION' });

  fetch.mockResolvedValueOnce(page([1, 2], 1, 2, 3)).mockResolvedValueOnce(page([2], 2, 2, 3));
  await expect(getAllPages('/courses')).rejects.toMatchObject({ code: 'INCONSISTENT_PAGINATION' });
});
