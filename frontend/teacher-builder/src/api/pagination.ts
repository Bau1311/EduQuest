import { apiClient, ApiClientError } from './client';
import type { ApiResponse, PaginationMeta } from '../types/api';

/** Collect a complete, ordered list or fail if the pages cannot describe one. */
export async function getAllPages<T extends { id: number }>(
  path: string,
  signal?: AbortSignal,
): Promise<T[]> {
  const items = new Map<number, T>();
  let firstPage: PaginationMeta | undefined;

  for (let page = 1; ; page += 1) {
    signal?.throwIfAborted();
    const { data, meta } = await apiClient.get<ApiResponse<T[]>>(`${path}?page=${page}`, signal);
    if (
      !meta ||
      meta.current_page !== page ||
      !Number.isSafeInteger(meta.last_page) ||
      meta.last_page < page ||
      !Number.isSafeInteger(meta.per_page) ||
      meta.per_page <= 0 ||
      !Number.isSafeInteger(meta.total) ||
      meta.total < 0 ||
      (firstPage && (
        meta.last_page !== firstPage.last_page ||
        meta.total !== firstPage.total ||
        meta.per_page !== firstPage.per_page
      ))
    ) {
      throw inconsistentPages();
    }

    firstPage ??= meta;
    for (const item of data) {
      items.set(item.id, item);
    }

    if (page === meta.last_page) {
      if (items.size !== meta.total) {
        throw inconsistentPages();
      }
      return [...items.values()];
    }
  }
}

function inconsistentPages(): ApiClientError {
  return new ApiClientError(
    0,
    'INCONSISTENT_PAGINATION',
    'The list could not be loaded in full. Reload it before continuing.',
  );
}
