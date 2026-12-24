import { apiClient } from './client';
import type { ApiResponse, Game, GamePayload } from '../types/api';

export const gamesApi = {
  listAll(page = 1): Promise<ApiResponse<Game[]>> {
    return apiClient.get<ApiResponse<Game[]>>(`/games?page=${page}`);
  },

  listByCourse(courseId: number, page = 1): Promise<ApiResponse<Game[]>> {
    return apiClient.get<ApiResponse<Game[]>>(`/courses/${courseId}/games?page=${page}`);
  },

  get(gameId: number): Promise<ApiResponse<Game>> {
    return apiClient.get<ApiResponse<Game>>(`/games/${gameId}`);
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

  archive(gameId: number): Promise<ApiResponse<Game>> {
    return apiClient.post<ApiResponse<Game>>(`/games/${gameId}/archive`);
  },
};
