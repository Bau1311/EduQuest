import { apiClient } from './client';
import { getAllPages } from './pagination';
import type { ApiResponse, Room, RoomPayload } from '../types/api';

export const roomsApi = {
  list(gameId: number, signal?: AbortSignal): Promise<Room[]> {
    return getAllPages(`/games/${gameId}/rooms`, signal);
  },

  get(gameId: number, roomId: number, signal?: AbortSignal): Promise<ApiResponse<Room>> {
    return apiClient.get<ApiResponse<Room>>(`/games/${gameId}/rooms/${roomId}`, signal);
  },

  create(gameId: number, payload: RoomPayload): Promise<ApiResponse<Room>> {
    return apiClient.post<ApiResponse<Room>>(`/games/${gameId}/rooms`, payload);
  },

  update(gameId: number, roomId: number, payload: Partial<RoomPayload>): Promise<ApiResponse<Room>> {
    return apiClient.patch<ApiResponse<Room>>(`/games/${gameId}/rooms/${roomId}`, payload);
  },

  remove(gameId: number, roomId: number): Promise<ApiResponse<{ message: string }>> {
    return apiClient.delete<ApiResponse<{ message: string }>>(`/games/${gameId}/rooms/${roomId}`);
  },

  reorder(gameId: number, orderedIds: number[]): Promise<ApiResponse<Room[]>> {
    return apiClient.post<ApiResponse<Room[]>>(`/games/${gameId}/rooms/reorder`, {
      ordered_ids: orderedIds,
    });
  },
};
