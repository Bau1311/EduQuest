import { computed, ref, shallowRef, type ComputedRef } from 'vue';
import { ApiClientError } from '../api/client';
import { objectsApi } from '../api/objects';
import { moveSibling } from '../api/reorder';
import type { GameObject, GameObjectPayload, GameObjectType } from '../types/api';
import { vi } from '../i18n';
import { clonePresetConfig, type ObjectPreset } from '../catalog/objectLibrary';
import { formatOpaqueJson, validateOpaqueJson } from '../utils/jsonValidation';
import { ROOM_PALETTE_ITEMS } from '../utils/objectPalette';
import { OBJECT_COORDINATE_MAX, OBJECT_COORDINATE_MIN, type ObjectDraft } from '../utils/objectPresentation';
import { DEFAULT_ROOM_HEIGHT, DEFAULT_ROOM_WIDTH, snapAndClampCoord, type RoomBounds } from '../utils/roomCanvasCoords';
import { toObjectSnapshot, useCanvasHistory } from './useCanvasHistory';
import { requestMessage, useResourceRequest, validationErrors } from './useResourceRequest';
import { useUnsavedGuard } from './useUnsavedGuard';

function objectDraft(object?: GameObject): ObjectDraft {
  return {
    name: object?.name ?? '',
    type: object?.type ?? 'door',
    x: object?.x ?? 0,
    y: object?.y ?? 0,
    configText: formatOpaqueJson(object?.config ?? null),
  };
}

function checkedSiblings(roomId: number, objects: GameObject[]): GameObject[] {
  if (objects.some((object) => object.room_id !== roomId)) {
    throw new Error('Unexpected object room identity');
  }
  return objects;
}

async function loadObjects(roomId: number, signal: AbortSignal): Promise<GameObject[]> {
  return checkedSiblings(roomId, await objectsApi.list(roomId, signal));
}

function validCoordinate(value: number | string): value is number {
  return typeof value === 'number' && Number.isInteger(value) &&
    value >= OBJECT_COORDINATE_MIN && value <= OBJECT_COORDINATE_MAX;
}

/** Own one paginated object snapshot and its selection and mutation lifecycle. */
export function useRoomObjects(
  roomId: ComputedRef<number | null>,
  writable: ComputedRef<boolean>,
  refreshRoom: () => void,
  roomBounds?: ComputedRef<RoomBounds>,
) {
  const draft = ref<ObjectDraft>(objectDraft());
  const original = shallowRef<ObjectDraft>(objectDraft());
  const mode = ref<'create' | 'edit' | null>(null);
  const editingId = ref<number | null>(null);
  const deleteId = ref<number | null>(null);
  const fields = ref<Record<string, string[]>>({});
  const error = ref<string | null>(null);
  const listFeedback = ref<string | null>(null);
  const success = ref<string | null>(null);
  const pendingPositions = ref<Record<number, { x: number; y: number }>>({});
  const canvasSaveStatus = ref<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const canvasSaveError = ref<string | null>(null);
  const history = useCanvasHistory();
  const isDirty = computed(() => mode.value !== null &&
    (Object.keys(original.value) as (keyof ObjectDraft)[]).some((key) => draft.value[key] !== original.value[key]));
  useUnsavedGuard(isDirty);

  function fill(next: 'create' | 'edit' | null, object?: GameObject): void {
    editingId.value = object?.id ?? null;
    original.value = objectDraft(object);
    draft.value = { ...original.value };
    mode.value = next;
    fields.value = {};
    error.value = null;
    success.value = null;
  }

  function reconcileSelection(items: GameObject[]): void {
    if (mode.value !== 'edit' || isDirty.value) return;
    const object = items.find((item) => item.id === editingId.value);
    fill(object ? 'edit' : null, object);
  }

  const { data, accessLost, loading, loadError, pending, canMutate, reload, mutate } = useResourceRequest(roomId, {
    load: loadObjects,
    loadMessage: vi.objectEditor.unableToLoad,
    loaded: reconcileSelection,
    reset() {
      fill(null);
      deleteId.value = null;
      listFeedback.value = null;
      pendingPositions.value = {};
      canvasSaveStatus.value = 'idle';
      canvasSaveError.value = null;
      history.clear();
    },
  });
  const objects = computed(() => accessLost.value ? [] : data.value ?? []);
  const canvasObjects = computed(() => objects.value.map((item) => {
    const override = pendingPositions.value[item.id];
    return override ? { ...item, x: override.x, y: override.y } : item;
  }));
  const hasPendingPositions = computed(() => Object.keys(pendingPositions.value).length > 0);
  const selected = computed(() => objects.value.find((item) => item.id === editingId.value));
  const deleteTarget = computed(() => objects.value.find((item) => item.id === deleteId.value));
  const canInspect = computed(() => data.value !== null && !accessLost.value && !loading.value && !pending.value);
  const canEdit = computed(() => writable.value && canMutate.value);

  function selectObject(id: number): boolean {
    const object = objects.value.find((item) => item.id === id);
    if (!canInspect.value || !object) return false;
    if (editingId.value === id) return true;
    if (isDirty.value && !window.confirm('Hủy các thay đổi vật thể chưa lưu và chọn vật thể này?')) return false;
    fill('edit', object);
    return true;
  }

  function addObject(): boolean {
    if (!canEdit.value) return false;
    if (mode.value === 'create') return true;
    if (isDirty.value && !window.confirm('Hủy các thay đổi vật thể chưa lưu và thêm vật thể mới?')) return false;
    fill('create');
    return true;
  }

  function fail(reason: unknown, fallback: string, feedback: typeof error): void {
    feedback.value = requestMessage(reason, fallback);
    if (reason instanceof ApiClientError && reason.code === 'GAME_NOT_EDITABLE') refreshRoom();
  }

  function saveObject(): void {
    const id = editingId.value;
    if (!canEdit.value || !mode.value || (mode.value === 'edit' && (!selected.value || !isDirty.value))) return;
    fields.value = {};
    error.value = success.value = null;
    const { name, type, x, y, configText } = draft.value;
    const coordinateMessage = `Nhập số nguyên từ ${OBJECT_COORDINATE_MIN} đến ${OBJECT_COORDINATE_MAX}.`;
    if (!name.trim()) fields.value.name = ['Vui lòng nhập tên vật thể.'];
    if (!validCoordinate(x)) fields.value.x = [coordinateMessage];
    if (!validCoordinate(y)) fields.value.y = [coordinateMessage];
    if (!name.trim() || !validCoordinate(x) || !validCoordinate(y)) return;

    const payload: GameObjectPayload = { name: name.trim(), type, x, y };
    if (configText !== original.value.configText) {
      const config = validateOpaqueJson(configText);
      if (!config.valid) {
        fields.value.config = [config.error];
        return;
      }
      payload.config = config.parsed;
    }

    void mutate('save', async ({ identity }) => {
      const { data: saved } = id === null
        ? await objectsApi.create(identity, payload)
        : await objectsApi.update(identity, id, payload);
      if (saved.room_id !== identity || (id !== null && saved.id !== id)) {
        throw new Error('Unexpected saved object identity');
      }
      return saved;
    }, (saved, snapshot) => {
      const items = snapshot.some((object) => object.id === saved.id)
        ? snapshot.map((object) => object.id === saved.id ? saved : object)
        : [...snapshot, saved];
      data.value = items.sort((a, b) => a.sort_order - b.sort_order);
      fill('edit', saved);
      success.value = id === null ? vi.objectEditor.createdSuccess : vi.objectEditor.savedSuccess;
    }, (reason) => {
      fail(reason, vi.objectEditor.unableToSave, error);
      fields.value = validationErrors(reason);
    });
  }

  function moveObject(id: number, direction: -1 | 1): void {
    if (!canEdit.value) return;
    listFeedback.value = null;
    void mutate('reorder', ({ identity, signal, data: snapshot }) => moveSibling(
      snapshot, id, direction, signal,
      () => loadObjects(identity, signal),
      async (ids) => {
        const { data: ordered } = await objectsApi.reorder(identity, ids);
        return { data: checkedSiblings(identity, ordered) };
      },
    ), ({ items, changed }) => {
      data.value = items;
      reconcileSelection(items);
      if (changed) listFeedback.value = 'Thứ tự vật thể vừa thay đổi. Vui lòng kiểm tra lại và thử lại.';
    }, (reason) => fail(reason, vi.objectEditor.unableToReorder, listFeedback), true);
  }

  function requestDelete(id: number): void {
    if (canEdit.value && objects.value.some((item) => item.id === id)) deleteId.value = id;
  }

  function deleteObject(): void {
    const target = deleteTarget.value;
    if (!canEdit.value || !target) return;
    listFeedback.value = null;
    const deletedId = target.id;
    const snapshot = toObjectSnapshot(target);
    void mutate('delete', ({ identity }) => objectsApi.remove(identity, deletedId), (_, items) => {
      clearPendingPosition(deletedId);
      history.record({ kind: 'delete', objectId: deletedId, snapshot });
      data.value = items.filter((item) => item.id !== deletedId);
      if (editingId.value === deletedId) fill(null);
      deleteId.value = null;
    }, (reason) => {
      deleteId.value = null;
      fail(reason, vi.objectEditor.unableToDelete, listFeedback);
    });
  }

  function previewMove(id: number, pos: { x: number; y: number }): void {
    if (!canEdit.value) return;
    pendingPositions.value = { ...pendingPositions.value, [id]: pos };
    if (editingId.value === id && mode.value === 'edit') {
      draft.value.x = pos.x;
      draft.value.y = pos.y;
    }
  }

  function clearPendingPosition(id: number): void {
    if (!(id in pendingPositions.value)) return;
    const next = { ...pendingPositions.value };
    delete next[id];
    pendingPositions.value = next;
  }

  function persistPosition(
    id: number,
    pos: { x: number; y: number },
    recordHistoryFrom?: { x: number; y: number },
  ): void {
    if (!canEdit.value) return;
    if (recordHistoryFrom) {
      history.record({ kind: 'move', objectId: id, before: recordHistoryFrom, after: pos });
    }
    pendingPositions.value = { ...pendingPositions.value, [id]: pos };
    canvasSaveStatus.value = 'saving';
    canvasSaveError.value = null;

    void mutate('save', async ({ identity }) => {
      const { data: saved } = await objectsApi.update(identity, id, { x: pos.x, y: pos.y });
      if (saved.room_id !== identity || saved.id !== id) {
        throw new Error('Unexpected saved object identity');
      }
      return saved;
    }, (saved, snapshot) => {
      clearPendingPosition(id);
      data.value = snapshot.map((item) => item.id === saved.id ? saved : item);
      if (editingId.value === saved.id && mode.value === 'edit') {
        fill('edit', saved);
      }
      canvasSaveStatus.value = 'saved';
    }, (reason) => {
      canvasSaveStatus.value = 'error';
      canvasSaveError.value = requestMessage(reason, 'Lưu thất bại. Thay đổi cục bộ vẫn được giữ lại.');
    });
  }

  function commitMove(id: number, before: { x: number; y: number }, after: { x: number; y: number }): void {
    persistPosition(id, after, before);
  }

  function retryPendingSaves(): void {
    const entries = Object.entries(pendingPositions.value);
    if (!entries.length) return;
    const [rawId, pos] = entries[0]!;
    persistPosition(Number(rawId), pos);
  }

  function createObjectFromPreset(preset: ObjectPreset, pos: { x: number; y: number }): void {
    if (!canEdit.value) return;
    const bounds = roomBounds?.value ?? { width: DEFAULT_ROOM_WIDTH, height: DEFAULT_ROOM_HEIGHT };
    const clamped = snapAndClampCoord(pos.x, pos.y, bounds, false);
    const payload: GameObjectPayload = {
      type: preset.type,
      name: preset.name,
      x: clamped.x,
      y: clamped.y,
      config: clonePresetConfig(preset.defaultConfig),
    };
    canvasSaveStatus.value = 'saving';
    canvasSaveError.value = null;
    void mutate('save', async ({ identity }) => {
      const { data: saved } = await objectsApi.create(identity, payload);
      if (saved.room_id !== identity) throw new Error('Unexpected saved object identity');
      return saved;
    }, (saved, snapshot) => {
      data.value = [...snapshot, saved].sort((a, b) => a.sort_order - b.sort_order);
      history.record({ kind: 'create', objectId: saved.id, snapshot: toObjectSnapshot(saved) });
      fill('edit', saved);
      canvasSaveStatus.value = 'saved';
    }, (reason) => {
      canvasSaveStatus.value = 'error';
      canvasSaveError.value = requestMessage(reason, vi.objectEditor.unableToSave);
    });
  }

  function createObjectAt(type: GameObjectType, pos: { x: number; y: number }): void {
    if (!canEdit.value) return;
    const template = ROOM_PALETTE_ITEMS.find((item) => item.type === type);
    const payload: GameObjectPayload = {
      type,
      name: template?.defaultName ?? 'Vật thể mới',
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      config: template?.defaultConfig ?? null,
    };
    canvasSaveStatus.value = 'saving';
    canvasSaveError.value = null;
    void mutate('save', async ({ identity }) => {
      const { data: saved } = await objectsApi.create(identity, payload);
      if (saved.room_id !== identity) throw new Error('Unexpected saved object identity');
      return saved;
    }, (saved, snapshot) => {
      data.value = [...snapshot, saved].sort((a, b) => a.sort_order - b.sort_order);
      history.record({ kind: 'create', objectId: saved.id, snapshot: toObjectSnapshot(saved) });
      fill('edit', saved);
      canvasSaveStatus.value = 'saved';
    }, (reason) => {
      canvasSaveStatus.value = 'error';
      canvasSaveError.value = requestMessage(reason, vi.objectEditor.unableToSave);
    });
  }

  function duplicateObject(id: number): void {
    const source = objects.value.find((item) => item.id === id);
    if (!canEdit.value || !source) return;
    const pos = pendingPositions.value[id] ?? { x: source.x, y: source.y };
    const bounds = roomBounds?.value ?? { width: DEFAULT_ROOM_WIDTH, height: DEFAULT_ROOM_HEIGHT };
    const targetX = pos.x + 24 <= bounds.width ? pos.x + 24 : Math.max(0, pos.x - 24);
    const targetY = pos.y + 24 <= bounds.height ? pos.y + 24 : Math.max(0, pos.y - 24);
    const clamped = snapAndClampCoord(targetX, targetY, bounds, false);
    const payload: GameObjectPayload = {
      type: source.type,
      name: `${source.name} (Bản sao)`,
      x: clamped.x,
      y: clamped.y,
      config: source.config ?? null,
    };
    canvasSaveStatus.value = 'saving';
    canvasSaveError.value = null;
    void mutate('save', async ({ identity }) => {
      const { data: saved } = await objectsApi.create(identity, payload);
      if (saved.room_id !== identity) throw new Error('Unexpected saved object identity');
      return saved;
    }, (saved, snapshot) => {
      data.value = [...snapshot, saved].sort((a, b) => a.sort_order - b.sort_order);
      history.record({ kind: 'create', objectId: saved.id, snapshot: toObjectSnapshot(saved) });
      fill('edit', saved);
      canvasSaveStatus.value = 'saved';
    }, (reason) => {
      canvasSaveStatus.value = 'error';
      canvasSaveError.value = requestMessage(reason, vi.objectEditor.unableToSave);
    });
  }

  function applyHistory(direction: 'undo' | 'redo'): void {
    if (!canEdit.value) return;
    const entry = direction === 'undo' ? history.popUndo() : history.popRedo();
    if (!entry) return;

    if (entry.kind === 'move') {
      const targetPos = direction === 'undo' ? entry.before : entry.after;
      persistPosition(entry.objectId, targetPos);
      return;
    }

    const shouldCreate = (entry.kind === 'create' && direction === 'redo') ||
      (entry.kind === 'delete' && direction === 'undo');
    if (shouldCreate) {
      canvasSaveStatus.value = 'saving';
      void mutate('save', async ({ identity }) => {
        const { data: saved } = await objectsApi.create(identity, entry.snapshot);
        return saved;
      }, (saved, snapshot) => {
        history.replaceObjectId(entry.objectId, saved.id);
        data.value = [...snapshot, saved].sort((a, b) => a.sort_order - b.sort_order);
        fill('edit', saved);
        canvasSaveStatus.value = 'saved';
      }, (reason) => {
        canvasSaveStatus.value = 'error';
        canvasSaveError.value = requestMessage(reason, vi.objectEditor.unableToSave);
      });
    } else {
      canvasSaveStatus.value = 'saving';
      void mutate('delete', ({ identity }) => objectsApi.remove(identity, entry.objectId), (_, snapshot) => {
        clearPendingPosition(entry.objectId);
        data.value = snapshot.filter((item) => item.id !== entry.objectId);
        if (editingId.value === entry.objectId) fill(null);
        canvasSaveStatus.value = 'saved';
      }, (reason) => {
        canvasSaveStatus.value = 'error';
        canvasSaveError.value = requestMessage(reason, vi.objectEditor.unableToDelete);
      });
    }
  }

  function clearDraft(): void {
    if (!pending.value) fill(null);
  }

  return {
    objects, canvasObjects, selected, mode, draft, isDirty, fields, error, success, listFeedback,
    canInspect, canEdit, accessLost, loading, loadError, pending, reload,
    selectObject, addObject, saveObject, moveObject, clearDraft,
    previewMove, commitMove, retryPendingSaves, createObjectAt, createObjectFromPreset, duplicateObject,
    undo: () => applyHistory('undo'), redo: () => applyHistory('redo'),
    canUndo: history.canUndo, canRedo: history.canRedo,
    canvasSaveStatus, canvasSaveError, hasPendingPositions,
    deleteTarget, requestDelete, deleteObject, cancelDelete: () => { deleteId.value = null; },
  };
}
