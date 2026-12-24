import { apiClient } from '../api/client';
import type {
  ApiResponse,
  ChallengeSubmitResponseData,
  GameSessionData,
} from '../types/api';

export const gameplaySessionService = {
  async startOrResume(gameId: number): Promise<GameSessionData> {
    const res = await apiClient.post<ApiResponse<GameSessionData>>(`/games/${gameId}/sessions`);
    return res.data;
  },

  async interact(
    sessionId: number,
    gameObjectId: number,
  ): Promise<{ collectedItemName: string | null; session: GameSessionData }> {
    const res = await apiClient.post<
      ApiResponse<{
        game_object_id: number;
        collected_item: { name: string } | null;
        session: GameSessionData;
      }>
    >(`/sessions/${sessionId}/interact`, { game_object_id: gameObjectId });

    return {
      collectedItemName: res.data.collected_item?.name ?? null,
      session: res.data.session,
    };
  },

  async submitChallenge(
    sessionId: number,
    challengeId: number,
    answer: string | string[],
    idempotencyKey: string,
  ): Promise<ChallengeSubmitResponseData> {
    const res = await apiClient.post<ApiResponse<ChallengeSubmitResponseData>>(
      `/sessions/${sessionId}/challenges/${challengeId}/submit`,
      { answer, idempotency_key: idempotencyKey },
    );
    return res.data;
  },

  async enterRoom(sessionId: number, roomId: number): Promise<GameSessionData> {
    const res = await apiClient.post<ApiResponse<GameSessionData>>(
      `/sessions/${sessionId}/rooms/${roomId}/enter`,
    );
    return res.data;
  },

  async completeSession(sessionId: number): Promise<GameSessionData> {
    const res = await apiClient.post<ApiResponse<GameSessionData>>(
      `/sessions/${sessionId}/complete`,
    );
    return res.data;
  },

  async getResults(sessionId: number): Promise<{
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
    >(`/sessions/${sessionId}/results`);
    return res.data;
  },
};
