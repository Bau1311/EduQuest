import { apiClient, ApiClientError } from '../api/client';
import type {
  ApiResponse,
  ChallengeStudentData,
  GameObjectData,
  GameSummary,
  LoadedGameBundle,
  LoadedRoomBundle,
  RoomData,
} from '../types/api';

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
    public_config: public_config ?? {},
    sort_order,
    status,
  };
}

export const gameDataService = {
  async listAvailableGames(): Promise<GameSummary[]> {
    const res = await apiClient.get<ApiResponse<GameSummary[]>>('/games');
    if (!Array.isArray(res.data)) {
      throw new ApiClientError(500, 'MALFORMED_RESPONSE', 'Invalid games response from server.');
    }

    return res.data.filter((g) => g.status === 'published');
  },

  async loadGameBundle(gameId: number): Promise<LoadedGameBundle> {
    const [gameRes, roomsRes] = await Promise.all([
      apiClient.get<ApiResponse<GameSummary>>(`/games/${gameId}`),
      apiClient.get<ApiResponse<RoomData[]>>(`/games/${gameId}/rooms`),
    ]);

    if (!gameRes.data || !Array.isArray(roomsRes.data)) {
      throw new ApiClientError(500, 'MALFORMED_RESPONSE', 'Invalid game or room payload.');
    }

    const sortedRooms = [...roomsRes.data].sort((a, b) => a.sort_order - b.sort_order);

    const rooms: LoadedRoomBundle[] = await Promise.all(
      sortedRooms.map(async (room) => {
        const [objectsRes, challengesRes] = await Promise.all([
          apiClient.get<ApiResponse<GameObjectData[]>>(`/rooms/${room.id}/objects`),
          apiClient.get<ApiResponse<ChallengeStudentData[]>>(`/rooms/${room.id}/challenges`),
        ]);

        const objects = Array.isArray(objectsRes.data)
          ? [...objectsRes.data].sort((a, b) => a.sort_order - b.sort_order)
          : [];

        const challenges = Array.isArray(challengesRes.data)
          ? [...challengesRes.data]
              .sort((a, b) => a.sort_order - b.sort_order)
              .map(stripAnySecretFields)
          : [];

        return { room, objects, challenges };
      }),
    );

    return {
      game: gameRes.data,
      rooms,
    };
  },
};
