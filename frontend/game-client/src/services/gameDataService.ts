import { apiClient, ApiClientError } from '../api/client';
import type {
  ApiPaginatedResponse,
  ApiResponse,
  ChallengeStudentData,
  GameObjectData,
  GameSummary,
  LoadedGameBundle,
  LoadedRoomBundle,
  PaginationMeta,
  RequestOptions,
  RoomData,
} from '../types/api';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function buildPagePath(basePath: string, page: number): string {
  if (page <= 1) {
    return basePath;
  }
  const separator = basePath.includes('?') ? '&' : '?';
  return `${basePath}${separator}page=${page}`;
}

function parsePaginationMeta(
  meta: unknown,
  expectedPage: number,
  resourceLabel: string,
): { currentPage: number; lastPage: number } {
  if (meta === undefined) {
    if (expectedPage === 1) {
      return { currentPage: 1, lastPage: 1 };
    }
    throw new ApiClientError(
      500,
      'MALFORMED_RESPONSE',
      `Missing pagination metadata on page ${expectedPage} for ${resourceLabel}.`,
    );
  }

  if (!isPlainObject(meta)) {
    throw new ApiClientError(
      500,
      'MALFORMED_RESPONSE',
      `Invalid pagination metadata for ${resourceLabel}.`,
    );
  }

  const currentPage = (meta as Partial<PaginationMeta>).current_page;
  const lastPage = (meta as Partial<PaginationMeta>).last_page;

  if (
    typeof currentPage !== 'number' ||
    typeof lastPage !== 'number' ||
    !Number.isInteger(currentPage) ||
    !Number.isInteger(lastPage) ||
    currentPage < 1 ||
    lastPage < 1 ||
    lastPage < currentPage ||
    currentPage !== expectedPage
  ) {
    throw new ApiClientError(
      500,
      'MALFORMED_RESPONSE',
      `Malformed pagination metadata for ${resourceLabel}.`,
    );
  }

  return { currentPage, lastPage };
}

function assertValidItems<T>(items: unknown, resourceLabel: string): T[] {
  if (!Array.isArray(items)) {
    throw new ApiClientError(
      500,
      'MALFORMED_RESPONSE',
      `Invalid ${resourceLabel} response from server.`,
    );
  }

  for (const item of items) {
    if (!isPlainObject(item) || typeof item.id !== 'number') {
      throw new ApiClientError(
        500,
        'MALFORMED_RESPONSE',
        `Malformed ${resourceLabel} item in server response.`,
      );
    }
  }

  return items as T[];
}

async function fetchAllPages<T>(
  basePath: string,
  resourceLabel: string,
  options?: RequestOptions,
): Promise<T[]> {
  const firstResponse = await apiClient.get<ApiPaginatedResponse<T>>(
    buildPagePath(basePath, 1),
    options,
  );

  if (!isPlainObject(firstResponse)) {
    throw new ApiClientError(
      500,
      'MALFORMED_RESPONSE',
      `Invalid ${resourceLabel} response from server.`,
    );
  }

  const allItems = [...assertValidItems<T>(firstResponse.data, resourceLabel)];
  const firstMeta = parsePaginationMeta(firstResponse.meta, 1, resourceLabel);

  for (let page = 2; page <= firstMeta.lastPage; page += 1) {
    if (options?.signal?.aborted) {
      throw new ApiClientError(0, 'REQUEST_ABORTED', 'The request was cancelled.');
    }

    const pageResponse = await apiClient.get<ApiPaginatedResponse<T>>(
      buildPagePath(basePath, page),
      options,
    );

    if (!isPlainObject(pageResponse)) {
      throw new ApiClientError(
        500,
        'MALFORMED_RESPONSE',
        `Invalid ${resourceLabel} response on page ${page}.`,
      );
    }

    parsePaginationMeta(pageResponse.meta, page, resourceLabel);
    allItems.push(...assertValidItems<T>(pageResponse.data, resourceLabel));
  }

  return allItems;
}

function stripAnySecretFields(challenge: ChallengeStudentData): ChallengeStudentData {
  // Defense-in-depth: backend ChallengeStudentResource already omits secret_config,
  // and the client also refuses to retain any secret keys if ever encountered.
  const {
    id,
    room_id,
    game_object_id,
    type,
    title,
    description,
    public_config,
    sort_order,
    status,
  } = challenge;

  return {
    id,
    room_id,
    game_object_id,
    type,
    title,
    description,
    public_config: isPlainObject(public_config) ? public_config : {},
    sort_order,
    status,
  };
}

export const gameDataService = {
  async listAvailableGames(options?: RequestOptions): Promise<GameSummary[]> {
    const games = await fetchAllPages<GameSummary>('/games', 'games', options);
    return games.filter((g) => g.status === 'published');
  },

  async loadGameBundle(gameId: number, options?: RequestOptions): Promise<LoadedGameBundle> {
    const [gameRes, allRooms] = await Promise.all([
      apiClient.get<ApiResponse<GameSummary>>(`/games/${gameId}`, options),
      fetchAllPages<RoomData>(`/games/${gameId}/rooms`, 'rooms', options),
    ]);

    if (!isPlainObject(gameRes) || !isPlainObject(gameRes.data) || typeof gameRes.data.id !== 'number') {
      throw new ApiClientError(500, 'MALFORMED_RESPONSE', 'Invalid game or room payload.');
    }

    const sortedRooms = [...allRooms].sort((a, b) => a.sort_order - b.sort_order);

    const rooms: LoadedRoomBundle[] = await Promise.all(
      sortedRooms.map(async (room) => {
        const [allObjects, allChallenges] = await Promise.all([
          fetchAllPages<GameObjectData>(
            `/rooms/${room.id}/objects`,
            `room ${room.id} objects`,
            options,
          ),
          fetchAllPages<ChallengeStudentData>(
            `/rooms/${room.id}/challenges`,
            `room ${room.id} challenges`,
            options,
          ),
        ]);

        const objects = [...allObjects].sort((a, b) => a.sort_order - b.sort_order);
        const challenges = [...allChallenges]
          .sort((a, b) => a.sort_order - b.sort_order)
          .map(stripAnySecretFields);

        return { room, objects, challenges };
      }),
    );

    return {
      game: gameRes.data,
      rooms,
    };
  },
};
