import { apiClient } from './client';
import type { ApiResponse, GameObject, GameObjectPayload } from '../types/api';

export const objectsApi = {
  list(roomId: number, page = 1): Promise<ApiResponse<GameObject[]>> {
    return apiClient.get<ApiResponse<GameObject[]>>(`/rooms/${roomId}/objects?page=${page}`);
  },

  create(roomId: number, payload: GameObjectPayload): Promise<ApiResponse<GameObject>> {
    return apiClient.post<ApiResponse<GameObject>>(`/rooms/${roomId}/objects`, payload);
  },

  update(
    roomId: number,
    objectId: number,
    payload: Partial<GameObjectPayload>,
  ): Promise<ApiResponse<GameObject>> {
    return apiClient.patch<ApiResponse<GameObject>>(
      `/rooms/${roomId}/objects/${objectId}`,
      payload,
    );
  },

  remove(roomId: number, objectId: number): Promise<ApiResponse<{ message: string }>> {
    return apiClient.delete<ApiResponse<{ message: string }>>(
      `/rooms/${roomId}/objects/${objectId}`,
    );
  },

  reorder(roomId: number, orderedIds: number[]): Promise<ApiResponse<GameObject[]>> {
    return apiClient.post<ApiResponse<GameObject[]>>(`/rooms/${roomId}/objects/reorder`, {
      ordered_ids: orderedIds,
    });
  },
};
