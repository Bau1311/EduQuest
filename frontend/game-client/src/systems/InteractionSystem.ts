import { runtimeState } from '../services/runtimeState';
import type { ChallengeStudentData, GameObjectData } from '../types/api';

export const DEFAULT_INTERACTION_RANGE = 64;

export function findNearestInteractable(
  playerX: number,
  playerY: number,
  objects: readonly GameObjectData[],
  range = DEFAULT_INTERACTION_RANGE,
): GameObjectData | null {
  let nearest: GameObjectData | null = null;
  let bestDistSq = range * range;

  for (const obj of objects) {
    if (obj.config?.enabled === false) {
      continue;
    }

    const dx = obj.x - playerX;
    const dy = obj.y - playerY;
    const distSq = dx * dx + dy * dy;

    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      nearest = obj;
    }
  }

  return nearest;
}

export function triggerObjectInteraction(
  obj: GameObjectData,
  challenges: readonly ChallengeStudentData[],
): void {
  if (runtimeState.isInputBlocked()) {
    return;
  }

  const linkedChallenge = challenges.find(
    (c) => c.game_object_id === obj.id && c.status === 'active',
  );

  if (linkedChallenge) {
    runtimeState.openChallenge(linkedChallenge);
    return;
  }

  if (obj.type === 'key') {
    runtimeState.addTemporaryItem({
      id: `obj-${obj.id}`,
      name: obj.name,
      sourceObjectId: obj.id,
      description:
        typeof obj.config?.description === 'string'
          ? obj.config.description
          : 'Temporary key item (server persistence in Phase 6).',
    });
    runtimeState.openObjectNotice({
      title: obj.name,
      message: 'Added to temporary presentation inventory (not yet saved to server).',
    });
    return;
  }

  const text =
    typeof obj.config?.text === 'string'
      ? obj.config.text
      : typeof obj.config?.description === 'string'
        ? obj.config.description
        : `Inspected ${obj.name} (${obj.type}).`;

  runtimeState.openObjectNotice({
    title: obj.name,
    message: text,
  });
}
