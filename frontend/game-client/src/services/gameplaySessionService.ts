import { apiClient, ApiClientError } from '../api/client';
import type {
  ApiResponse,
  ChallengeSubmitResponseData,
  GameSessionData,
  RequestOptions,
} from '../types/api';

function assertValidSession(session: unknown): GameSessionData {
  if (
    typeof session !== 'object' ||
    session === null ||
    typeof (session as GameSessionData).id !== 'number' ||
    typeof (session as GameSessionData).game_id !== 'number'
  ) {
    throw new ApiClientError(500, 'MALFORMED_RESPONSE', 'Invalid game session payload from server.');
  }
  return session as GameSessionData;
}

export const gameplaySessionService = {
  async startOrResume(gameId: number, options?: RequestOptions): Promise<GameSessionData> {
    const res = await apiClient.post<ApiResponse<GameSessionData>>(
      `/games/${gameId}/sessions`,
      undefined,
      options,
    );
    return assertValidSession(res?.data);
  },

  async interact(
    sessionId: number,
    gameObjectId: number,
    options?: RequestOptions,
  ): Promise<{ collectedItemName: string | null; session: GameSessionData }> {
    const res = await apiClient.post<
      ApiResponse<{
        game_object_id: number;
        collected_item: { name: string } | null;
        session: GameSessionData;
      }>
    >(`/sessions/${sessionId}/interact`, { game_object_id: gameObjectId }, options);

    return {
      collectedItemName: res.data.collected_item?.name ?? null,
      session: assertValidSession(res.data.session),
    };
  },

  async submitChallenge(
    sessionId: number,
    challengeId: number,
    answer: string | string[],
    idempotencyKey: string,
    options?: RequestOptions,
  ): Promise<ChallengeSubmitResponseData> {
    const res = await apiClient.post<ApiResponse<ChallengeSubmitResponseData>>(
      `/sessions/${sessionId}/challenges/${challengeId}/submit`,
      { answer, idempotency_key: idempotencyKey },
      options,
    );
    return res.data;
  },

  async enterRoom(
    sessionId: number,
    roomId: number,
    options?: RequestOptions,
  ): Promise<GameSessionData> {
    const res = await apiClient.post<ApiResponse<GameSessionData>>(
      `/sessions/${sessionId}/rooms/${roomId}/enter`,
      undefined,
      options,
    );
    return assertValidSession(res?.data);
  },

  async completeSession(sessionId: number, options?: RequestOptions): Promise<GameSessionData> {
    const res = await apiClient.post<ApiResponse<GameSessionData>>(
      `/sessions/${sessionId}/complete`,
      undefined,
      options,
    );
    return assertValidSession(res?.data);
  },

  async getResults(
    sessionId: number,
    options?: RequestOptions,
  ): Promise<{
    game_title: string | null;
    status: string;
    total_score: number;
    total_xp: number;
    challenges_completed: number;
    challenges_total: number;
  }> {
    const res = await apiClient.get<
      ApiResponse<{
        game_title: string | null;
        status: string;
        total_score: number;
        total_xp: number;
        challenges_completed: number;
        challenges_total: number;
      }>
    >(`/sessions/${sessionId}/results`, options);
    return res.data;
  },
};
