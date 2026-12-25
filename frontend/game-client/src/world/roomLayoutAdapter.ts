import { getRoomBounds } from '../systems/CollisionRules';
import type { RoomData } from '../types/api';

export type RoomRenderMode = 'fallback_grid' | 'tilemap';

/**
 * Internal tilemap descriptor for renderer preparation (G2.4).
 * Not populated from backend `rooms.layout` until the Project Owner approves
 * an official Room Layout tilemap contract.
 */
export interface InternalTilemapDescriptor {
  tilemapKey: string;
  tilesetName: string;
  tilesetTextureKey: string;
  tileSize: number;
  floorLayerName?: string;
  collisionLayerName?: string;
}

export interface NormalizedRoomRenderModel {
  roomId: number;
  bounds: { width: number; height: number };
  spawn: { x: number; y: number };
  gridCellSize: number;
  renderMode: RoomRenderMode;
  tilemapDescriptor: InternalTilemapDescriptor | null;
}

export interface RoomLayoutAdapter {
  normalize(room: RoomData): NormalizedRoomRenderModel;
}

const DEFAULT_GRID_CELL_SIZE = 48;

function clampCoordinate(value: unknown, fallback: number, maxBound: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const margin = 24;
  return Math.max(margin, Math.min(Math.max(margin, maxBound - margin), value));
}

/**
 * Approved-fields-only Room Layout adapter.
 * Consumes only the currently approved `rooms.layout` fields:
 * `width`, `height`, `spawn_x`, `spawn_y` (plus server-side `requires_previous_room`).
 */
export const defaultRoomLayoutAdapter: RoomLayoutAdapter = {
  normalize(room: RoomData): NormalizedRoomRenderModel {
    const layout = room.layout;
    const bounds = getRoomBounds(layout);
    const defaultSpawnX = Math.min(120, bounds.width / 2);
    const defaultSpawnY = Math.min(120, bounds.height / 2);

    return {
      roomId: room.id,
      bounds,
      spawn: {
        x: clampCoordinate(layout?.spawn_x, defaultSpawnX, bounds.width),
        y: clampCoordinate(layout?.spawn_y, defaultSpawnY, bounds.height),
      },
      gridCellSize: DEFAULT_GRID_CELL_SIZE,
      renderMode: 'fallback_grid',
      tilemapDescriptor: null,
    };
  },
};
