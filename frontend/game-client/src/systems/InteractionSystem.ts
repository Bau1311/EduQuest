import { ApiClientError } from '../api/client';
import { gameplaySessionService } from '../services/gameplaySessionService';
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

export async function triggerObjectInteraction(
  obj: GameObjectData,
  challenges: readonly ChallengeStudentData[],
): Promise<void> {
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

  const session = runtimeState.getState().session;
  if (session && (obj.type === 'key' || obj.config?.collectible === true || obj.type === 'door')) {
    const activeSessionId = session.id;
    try {
      const res = await gameplaySessionService.interact(activeSessionId, obj.id);
      if (runtimeState.getState().session?.id !== activeSessionId) {
        return;
      }
      runtimeState.setSession(res.session);
      runtimeState.openObjectNotice({
        title: obj.name,
        message: res.collectedItemName
          ? `Collected ${res.collectedItemName} (saved to session inventory).`
          : `Interacted with ${obj.name}.`,
      });
    } catch (err) {
      if (runtimeState.getState().session?.id !== activeSessionId) {
        return;
      }
      runtimeState.openObjectNotice({
        title: obj.name,
        message: err instanceof ApiClientError ? err.message : 'Interaction denied.',
      });
    }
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
