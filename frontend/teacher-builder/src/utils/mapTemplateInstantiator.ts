import { challengesApi } from '../api/challenges';
import { ApiClientError } from '../api/client';
import { gamesApi } from '../api/games';
import { objectsApi } from '../api/objects';
import { roomsApi } from '../api/rooms';
import type {
  MapTemplate,
  MapTemplateChallengeSlot,
  MapTemplateRoom,
} from '../types/mapTemplate';
import { withPlaceholderMarker } from './challengePlaceholder';
import { deepClone } from './deepClone';

export type MapStepStatus = 'pending' | 'running' | 'done' | 'failed';
export type MapOperationStatus =
  | 'idle'
  | 'running'
  | 'completed'
  | 'retryable_error'
  | 'ambiguous';

export interface MapInstantiationStep {
  key: string;
  label: string;
  status: MapStepStatus;
  error?: string;
}

export interface MapInstantiationState {
  mapTemplateId: string;
  courseId: number;
  gameTitle: string;
  gameDescription: string | null;
  createdGameId: number | null;
  createdRoomIds: Record<string, number>;
  createdObjectIdsByRoomAndKey: Record<string, number>;
  objectIdByKey: Record<string, number>;
  createdChallengeIds: Record<string, number>;
  currentStep: string | null;
  completedSteps: string[];
  failedStep: string | null;
  error: string | null;
  operationStatus: MapOperationStatus;
  steps: MapInstantiationStep[];
}

export function createMapInstantiationState(
  template: MapTemplate,
  courseId: number,
  gameTitle: string,
  gameDescription?: string | null,
): MapInstantiationState {
  const orderedRooms = [...template.rooms].sort((a, b) => a.sortOrder - b.sortOrder);
  const title = gameTitle.trim() || template.name;
  const steps: MapInstantiationStep[] = [
    { key: 'game', label: `Tạo trò chơi "${title}" (Bản nháp)`, status: 'pending' },
  ];

  for (const room of orderedRooms) {
    steps.push({ key: `room:${room.key}`, label: `Tạo phòng "${room.name}"`, status: 'pending' });
    if (room.objects.length > 0) {
      steps.push({
        key: `objects:${room.key}`,
        label: `Tạo ${room.objects.length} vật thể trong "${room.name}"`,
        status: 'pending',
      });
    }
    if (room.challenges.length > 0) {
      steps.push({
        key: `challenges:${room.key}`,
        label: `Tạo ${room.challenges.length} thử thách trong "${room.name}"`,
        status: 'pending',
      });
    }
  }

  return {
    mapTemplateId: template.id,
    courseId,
    gameTitle: title,
    gameDescription: gameDescription !== undefined ? (gameDescription?.trim() || null) : template.description,
    createdGameId: null,
    createdRoomIds: {},
    createdObjectIdsByRoomAndKey: {},
    objectIdByKey: {},
    createdChallengeIds: {},
    currentStep: null,
    completedSteps: [],
    failedStep: null,
    error: null,
    operationStatus: 'idle',
    steps,
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function buildMapChallengeSecretPlaceholder(
  template: MapTemplate,
  room: MapTemplateRoom,
  challenge: MapTemplateChallengeSlot,
): Record<string, unknown> {
  if (challenge.type === 'multiple_choice') {
    const options = Array.isArray(challenge.publicConfig.options) ? challenge.publicConfig.options : [];
    return withPlaceholderMarker({
      correct_answer: typeof options[0] === 'string' ? options[0] : 'Phương án A',
    });
  }
  if (challenge.type === 'sequence_order') {
    const items = Array.isArray(challenge.publicConfig.items)
      ? challenge.publicConfig.items
      : ['Bước 1', 'Bước 2'];
    return withPlaceholderMarker({ correct_sequence: [...items] });
  }
  if (challenge.type === 'item_interaction') {
    const linkedObj = challenge.linkedObjectKey
      ? room.objects.find((o) => o.key === challenge.linkedObjectKey)
      : undefined;
    const objConfig = linkedObj && isPlainRecord(linkedObj.config) ? linkedObj.config : null;
    const unlockReq = objConfig && isPlainRecord(objConfig.unlock_requires) ? objConfig.unlock_requires : null;
    const objRequiredKey =
      unlockReq && typeof unlockReq.required_item_key === 'string' && unlockReq.required_item_key.trim() !== ''
        ? unlockReq.required_item_key
        : null;

    if (objRequiredKey) {
      return withPlaceholderMarker({ required_item_key: objRequiredKey });
    }

    const matchingConn = template.connections.find(
      (c) =>
        c.fromRoomKey === room.key &&
        c.viaObjectKey === challenge.linkedObjectKey &&
        c.conditionType === 'item_key' &&
        typeof c.requiredKey === 'string' &&
        c.requiredKey.trim() !== '',
    );
    if (matchingConn?.requiredKey) {
      return withPlaceholderMarker({ required_item_key: matchingConn.requiredKey });
    }

    return withPlaceholderMarker({ required_item_key: 'key' });
  }

  return withPlaceholderMarker({ correct_answer: 'CHANGE_ME' });
}

/**
 * Pre-mutation HTTP rejection statuses verified against Backend `store` endpoints
 * (middleware, FormRequest validation, Gate authorization, Route binding, Draft check).
 * All 5xx, status 0, network/timeout errors, and unknown statuses fail closed as ambiguous.
 */
const RETRYABLE_PRE_MUTATION_STATUSES: ReadonlySet<number> = new Set([
  401,
  403,
  404,
  409,
  422,
]);

export function isAmbiguousInstantiationError(err: unknown): boolean {
  if (err instanceof ApiClientError) {
    return !RETRYABLE_PRE_MUTATION_STATUSES.has(err.status);
  }
  return true;
}

function setStepStatus(
  state: MapInstantiationState,
  key: string,
  status: MapStepStatus,
  error?: string,
): void {
  const step = state.steps.find((s) => s.key === key);
  if (step) {
    step.status = status;
    step.error = error;
  }
  if (status === 'running') {
    state.currentStep = key;
  } else if (status === 'done') {
    if (!state.completedSteps.includes(key)) {
      state.completedSteps.push(key);
    }
    if (state.currentStep === key) {
      state.currentStep = null;
    }
  } else if (status === 'failed') {
    state.failedStep = key;
    state.currentStep = null;
  }
}

function handleStepError(state: MapInstantiationState, stepKey: string, err: unknown): never {
  if (isAmbiguousInstantiationError(err)) {
    const msg =
      'Kết nối bị gián đoạn hoặc hết thời gian chờ (không rõ máy chủ đã lưu hay chưa). ' +
      'Hệ thống đã dừng để tránh tạo trùng dữ liệu. Vui lòng kiểm tra danh sách Trò chơi bản nháp trước khi thử lại.';
    setStepStatus(state, stepKey, 'failed', msg);
    state.error = msg;
    state.operationStatus = 'ambiguous';
    throw err;
  }

  const msg = err instanceof ApiClientError ? err.message : 'Không thể hoàn tất bước này. Vui lòng thử lại.';
  setStepStatus(state, stepKey, 'failed', msg);
  state.error = msg;
  state.operationStatus = 'retryable_error';
  throw err;
}

export async function runMapInstantiation(
  sourceTemplate: MapTemplate,
  state: MapInstantiationState,
): Promise<number> {
  if (state.operationStatus === 'running') {
    throw new Error('Instantiation is already running.');
  }
  if (state.operationStatus === 'ambiguous') {
    throw new Error('Cannot retry an ambiguous instantiation state.');
  }

  const template = deepClone(sourceTemplate);
  const orderedRooms = [...template.rooms].sort((a, b) => a.sortOrder - b.sortOrder);
  state.error = null;
  state.failedStep = null;
  state.operationStatus = 'running';

  // 1. Create Game (draft)
  if (state.createdGameId === null) {
    setStepStatus(state, 'game', 'running');
    try {
      const res = await gamesApi.create(state.courseId, {
        title: state.gameTitle,
        description: state.gameDescription,
      });
      state.createdGameId = res.data.id;
      setStepStatus(state, 'game', 'done');
    } catch (err) {
      handleStepError(state, 'game', err);
    }
  } else {
    setStepStatus(state, 'game', 'done');
  }

  const gameId = state.createdGameId;

  // 2. Create Rooms -> Objects -> Challenges sequentially
  for (const room of orderedRooms) {
    const roomStepKey = `room:${room.key}`;
    let roomId = state.createdRoomIds[room.key];
    if (roomId === undefined) {
      setStepStatus(state, roomStepKey, 'running');
      try {
        const res = await roomsApi.create(gameId, {
          name: room.name,
          description: room.description,
          sort_order: room.sortOrder,
          layout: deepClone(room.layout),
        });
        roomId = res.data.id;
        state.createdRoomIds[room.key] = roomId;
        setStepStatus(state, roomStepKey, 'done');
      } catch (err) {
        handleStepError(state, roomStepKey, err);
      }
    } else {
      setStepStatus(state, roomStepKey, 'done');
    }

    if (room.objects.length > 0) {
      const objStepKey = `objects:${room.key}`;
      setStepStatus(state, objStepKey, 'running');
      try {
        for (let idx = 0; idx < room.objects.length; idx += 1) {
          const obj = room.objects[idx]!;
          const compoundKey = `${room.key}:${obj.key}`;
          if (state.createdObjectIdsByRoomAndKey[compoundKey] !== undefined) continue;
          const res = await objectsApi.create(roomId, {
            type: obj.type,
            name: obj.name,
            x: Math.round(obj.x),
            y: Math.round(obj.y),
            sort_order: idx + 1,
            config: deepClone(obj.config),
          });
          state.createdObjectIdsByRoomAndKey[compoundKey] = res.data.id;
          state.objectIdByKey[obj.key] = res.data.id;
        }
        setStepStatus(state, objStepKey, 'done');
      } catch (err) {
        handleStepError(state, objStepKey, err);
      }
    }

    if (room.challenges.length > 0) {
      const chStepKey = `challenges:${room.key}`;
      setStepStatus(state, chStepKey, 'running');
      try {
        for (let idx = 0; idx < room.challenges.length; idx += 1) {
          const ch = room.challenges[idx]!;
          const compoundKey = `${room.key}:${ch.key}`;
          if (state.createdChallengeIds[compoundKey] !== undefined) continue;

          let linkedObjectId: number | null = null;
          if (ch.linkedObjectKey !== undefined) {
            const resolved = state.objectIdByKey[ch.linkedObjectKey];
            if (resolved === undefined) {
              throw new ApiClientError(
                422,
                'MISSING_LINKED_OBJECT',
                `Không tìm thấy ID vật thể liên kết "${ch.linkedObjectKey}" cho thử thách "${ch.defaultTitle}".`,
              );
            }
            linkedObjectId = resolved;
          }

          const res = await challengesApi.create(roomId, {
            game_object_id: linkedObjectId,
            type: ch.type,
            title: ch.defaultTitle,
            description: ch.description,
            public_config: deepClone(ch.publicConfig),
            secret_config: buildMapChallengeSecretPlaceholder(template, room, ch),
            sort_order: idx + 1,
            status: 'active',
          });
          state.createdChallengeIds[compoundKey] = res.data.id;
        }
        setStepStatus(state, chStepKey, 'done');
      } catch (err) {
        handleStepError(state, chStepKey, err);
      }
    }
  }

  state.operationStatus = 'completed';
  state.currentStep = null;
  return gameId;
}
