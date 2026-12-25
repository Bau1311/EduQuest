import { apiClient } from './client';
import { getAllPages } from './pagination';
import type { ApiResponse, Game, GamePayload, GameStudentResult } from '../types/api';

export const gamesApi = {
  listAll(signal?: AbortSignal): Promise<Game[]> {
    return getAllPages('/games', signal);
  },

  listByCourse(courseId: number, signal?: AbortSignal): Promise<Game[]> {
    return getAllPages(`/courses/${courseId}/games`, signal);
  },

  get(gameId: number, signal?: AbortSignal): Promise<ApiResponse<Game>> {
    return apiClient.get<ApiResponse<Game>>(`/games/${gameId}`, signal);
  },

  create(courseId: number, payload: GamePayload): Promise<ApiResponse<Game>> {
    return apiClient.post<ApiResponse<Game>>(`/courses/${courseId}/games`, payload);
  },

  update(gameId: number, payload: Partial<GamePayload>): Promise<ApiResponse<Game>> {
    return apiClient.patch<ApiResponse<Game>>(`/games/${gameId}`, payload);
  },

  publish(gameId: number): Promise<ApiResponse<Game>> {
    return apiClient.post<ApiResponse<Game>>(`/games/${gameId}/publish`);
  },

  unpublish(gameId: number): Promise<ApiResponse<Game>> {
    return apiClient.post<ApiResponse<Game>>(`/games/${gameId}/unpublish`);
  },

  archive(gameId: number): Promise<ApiResponse<Game>> {
    return apiClient.post<ApiResponse<Game>>(`/games/${gameId}/archive`);
  },

  listResults(gameId: number, signal?: AbortSignal): Promise<GameStudentResult[]> {
    return getAllPages(`/games/${gameId}/results`, signal);
  },

  syncParticipants(
    gameId: number,
    payload: { course_ids: number[]; extra_student_emails?: string[] },
  ): Promise<ApiResponse<Game> & { missing_emails?: string[] }> {
    return apiClient.post<ApiResponse<Game> & { missing_emails?: string[] }>(
      `/games/${gameId}/participants`,
      payload,
    );
  },
};
