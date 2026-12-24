import { apiClient } from './client';
import type { ApiResponse, ChallengeAuthor, ChallengePayload } from '../types/api';

export const challengesApi = {
  list(roomId: number, page = 1): Promise<ApiResponse<ChallengeAuthor[]>> {
    return apiClient.get<ApiResponse<ChallengeAuthor[]>>(
      `/rooms/${roomId}/challenges?page=${page}`,
    );
  },

  create(roomId: number, payload: ChallengePayload): Promise<ApiResponse<ChallengeAuthor>> {
    return apiClient.post<ApiResponse<ChallengeAuthor>>(`/rooms/${roomId}/challenges`, payload);
  },

  update(
    roomId: number,
    challengeId: number,
    payload: Partial<ChallengePayload>,
  ): Promise<ApiResponse<ChallengeAuthor>> {
    return apiClient.patch<ApiResponse<ChallengeAuthor>>(
      `/rooms/${roomId}/challenges/${challengeId}`,
      payload,
    );
  },

  remove(roomId: number, challengeId: number): Promise<ApiResponse<{ message: string }>> {
    return apiClient.delete<ApiResponse<{ message: string }>>(
      `/rooms/${roomId}/challenges/${challengeId}`,
    );
  },

  reorder(roomId: number, orderedIds: number[]): Promise<ApiResponse<ChallengeAuthor[]>> {
    return apiClient.post<ApiResponse<ChallengeAuthor[]>>(`/rooms/${roomId}/challenges/reorder`, {
      ordered_ids: orderedIds,
    });
  },
};
