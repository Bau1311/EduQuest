import type { GameObjectData } from '../types/api';

const SOLID_BY_DEFAULT = new Set(['door', 'chest', 'npc', 'terminal']);
const PASSABLE_BY_DEFAULT = new Set(['key', 'note', 'book', 'switch']);

export function isObjectSolid(obj: GameObjectData): boolean {
  if (SOLID_BY_DEFAULT.has(obj.type)) {
    return obj.config?.passable !== true;
  }

  if (PASSABLE_BY_DEFAULT.has(obj.type)) {
    return false;
  }

  if (obj.type === 'prop') {
    return obj.config?.solid === true;
  }

  // Unknown fallback objects are non-blocking to avoid trapping the player.
  return false;
}

export function getRoomBounds(layout: Record<string, unknown> | null): {
  width: number;
  height: number;
} {
  const rawWidth = typeof layout?.width === 'number' ? layout.width : 960;
  const rawHeight = typeof layout?.height === 'number' ? layout.height : 540;

  return {
    width: Math.max(480, Math.min(4096, rawWidth)),
    height: Math.max(360, Math.min(4096, rawHeight)),
  };
}
