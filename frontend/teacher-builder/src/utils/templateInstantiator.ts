import { challengesApi } from '../api/challenges';
import { ApiClientError } from '../api/client';
import { gamesApi } from '../api/games';
import { objectsApi } from '../api/objects';
import { roomsApi } from '../api/rooms';
import { cloneTemplate, type GameTemplate, type TemplateChallengeSpec } from '../catalog/gameTemplates';
import { withPlaceholderMarker } from './challengePlaceholder';

export type StepStatus = 'pending' | 'running' | 'done' | 'failed';

export interface InstantiationStep {
  key: string;
  label: string;
  status: StepStatus;
  error?: string;
}

export interface TemplateInstantiationState {
  templateId: string;
  courseId: number;
  gameTitle: string;
  createdGameId: number | null;
  createdRoomIds: Record<string, number>;
  createdObjectIdsByRoomAndKey: Record<string, number>;
  objectIdByKey: Record<string, number>;
  createdChallengeIds: Record<string, number>;
  steps: InstantiationStep[];
  completed: boolean;
  error: string | null;
}

export function createInstantiationState(
  template: GameTemplate,
  courseId: number,
  gameTitle: string,
): TemplateInstantiationState {
  const steps: InstantiationStep[] = [
    { key: 'game', label: `Tạo trò chơi "${gameTitle.trim() || template.title}" (Bản nháp)`, status: 'pending' },
  ];
  for (const room of template.rooms) {
    steps.push({ key: `room:${room.key}`, label: `Tạo phòng "${room.name}"`, status: 'pending' });
    if (room.objects.length > 0) {
      steps.push({ key: `objects:${room.key}`, label: `Tạo ${room.objects.length} vật thể trong "${room.name}"`, status: 'pending' });
    }
    if (room.challenges.length > 0) {
      steps.push({ key: `challenges:${room.key}`, label: `Tạo ${room.challenges.length} thử thách trong "${room.name}"`, status: 'pending' });
    }
  }

  return {
    templateId: template.id,
    courseId,
    gameTitle: gameTitle.trim() || template.title,
    createdGameId: null,
    createdRoomIds: {},
    createdObjectIdsByRoomAndKey: {},
    objectIdByKey: {},
    createdChallengeIds: {},
    steps,
    completed: false,
    error: null,
  };
}

function buildRuntimeSecretPlaceholder(
  challenge: TemplateChallengeSpec,
  objectIdByKey: Record<string, number>,
): Record<string, unknown> {
  if (challenge.type === 'multiple_choice') {
    const options = Array.isArray(challenge.publicConfig.options) ? challenge.publicConfig.options : [];
    return withPlaceholderMarker({ correct_answer: typeof options[0] === 'string' ? options[0] : 'Phương án A' });
  }
  if (challenge.type === 'sequence_order') {
    const items = Array.isArray(challenge.publicConfig.items) ? challenge.publicConfig.items : ['Bước 1', 'Bước 2'];
    return withPlaceholderMarker({ correct_sequence: [...items] });
  }
  if (challenge.type === 'item_interaction') {
    const requiredId = challenge.requiredObjectKey ? objectIdByKey[challenge.requiredObjectKey] : undefined;
    return withPlaceholderMarker(
      requiredId ? { required_game_object_id: requiredId } : { required_item_key: 'key' },
    );
  }
  return withPlaceholderMarker({ correct_answer: 'CHANGE_ME' });
}

function setStepStatus(state: TemplateInstantiationState, key: string, status: StepStatus, error?: string): void {
  const step = state.steps.find((s) => s.key === key);
  if (!step) return;
  step.status = status;
  step.error = error;
}

function formatError(err: unknown): string {
  return err instanceof ApiClientError ? err.message : 'Không thể hoàn tất bước này. Vui lòng thử lại.';
}

/**
 * Instantiate or resume instantiation of a GameTemplate into a course.
 * Already-created entities stored in `state` are skipped so retries never duplicate resources.
 */
export async function runTemplateInstantiation(
  sourceTemplate: GameTemplate,
  state: TemplateInstantiationState,
): Promise<number> {
  const template = cloneTemplate(sourceTemplate);
  state.error = null;

  // 1. Create Game (draft)
  if (state.createdGameId === null) {
    setStepStatus(state, 'game', 'running');
    try {
      const res = await gamesApi.create(state.courseId, {
        title: state.gameTitle,
        description: template.description,
      });
      state.createdGameId = res.data.id;
      setStepStatus(state, 'game', 'done');
    } catch (err) {
      const msg = formatError(err);
      setStepStatus(state, 'game', 'failed', msg);
      state.error = msg;
      throw err;
    }
  } else {
    setStepStatus(state, 'game', 'done');
  }

  const gameId = state.createdGameId;

  // 2. Create Rooms -> Objects -> Challenges
  for (const room of template.rooms) {
    const roomStepKey = `room:${room.key}`;
    let roomId = state.createdRoomIds[room.key];
    if (roomId === undefined) {
      setStepStatus(state, roomStepKey, 'running');
      try {
        const res = await roomsApi.create(gameId, {
          name: room.name,
          description: room.description,
          layout: room.layout,
        });
        roomId = res.data.id;
        state.createdRoomIds[room.key] = roomId;
        setStepStatus(state, roomStepKey, 'done');
      } catch (err) {
        const msg = formatError(err);
        setStepStatus(state, roomStepKey, 'failed', msg);
        state.error = msg;
        throw err;
      }
    } else {
      setStepStatus(state, roomStepKey, 'done');
    }

    if (room.objects.length > 0) {
      const objStepKey = `objects:${room.key}`;
      setStepStatus(state, objStepKey, 'running');
      try {
        for (const obj of room.objects) {
          const compoundKey = `${room.key}:${obj.key}`;
          if (state.createdObjectIdsByRoomAndKey[compoundKey] !== undefined) continue;
          const res = await objectsApi.create(roomId, {
            type: obj.type,
            name: obj.name,
            x: Math.round(obj.x),
            y: Math.round(obj.y),
            config: obj.config,
          });
          state.createdObjectIdsByRoomAndKey[compoundKey] = res.data.id;
          state.objectIdByKey[obj.key] = res.data.id;
        }
        setStepStatus(state, objStepKey, 'done');
      } catch (err) {
        const msg = formatError(err);
        setStepStatus(state, objStepKey, 'failed', msg);
        state.error = msg;
        throw err;
      }
    }

    if (room.challenges.length > 0) {
      const chStepKey = `challenges:${room.key}`;
      setStepStatus(state, chStepKey, 'running');
      try {
        for (const ch of room.challenges) {
          const compoundKey = `${room.key}:${ch.key}`;
          if (state.createdChallengeIds[compoundKey] !== undefined) continue;
          const linkedObjectId = ch.linkedObjectKey ? (state.objectIdByKey[ch.linkedObjectKey] ?? null) : null;
          const res = await challengesApi.create(roomId, {
            game_object_id: linkedObjectId,
            type: ch.type,
            title: ch.title,
            description: ch.description,
            status: 'active',
            public_config: ch.publicConfig,
            secret_config: buildRuntimeSecretPlaceholder(ch, state.objectIdByKey),
          });
          state.createdChallengeIds[compoundKey] = res.data.id;
        }
        setStepStatus(state, chStepKey, 'done');
      } catch (err) {
        const msg = formatError(err);
        setStepStatus(state, chStepKey, 'failed', msg);
        state.error = msg;
        throw err;
      }
    }
  }

  state.completed = true;
  return gameId;
}
