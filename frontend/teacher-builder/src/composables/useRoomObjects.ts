import { computed, ref, shallowRef, type ComputedRef } from 'vue';
import { ApiClientError } from '../api/client';
import { objectsApi } from '../api/objects';
import { moveSibling } from '../api/reorder';
import type { GameObject, GameObjectPayload } from '../types/api';
import { vi } from '../i18n';
import { formatOpaqueJson, validateOpaqueJson } from '../utils/jsonValidation';
import { OBJECT_COORDINATE_MAX, OBJECT_COORDINATE_MIN, type ObjectDraft } from '../utils/objectPresentation';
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
    },
  });
  const objects = computed(() => accessLost.value ? [] : data.value ?? []);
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
      if (changed) listFeedback.value = 'The object order changed. Review the list and try the move again.';
    }, (reason) => fail(reason, vi.objectEditor.unableToReorder, listFeedback), true);
  }

  function requestDelete(id: number): void {
    if (canEdit.value && objects.value.some((item) => item.id === id)) deleteId.value = id;
  }

  function deleteObject(): void {
    const target = deleteTarget.value;
    if (!canEdit.value || !target) return;
    listFeedback.value = null;
    void mutate('delete', ({ identity }) => objectsApi.remove(identity, target.id), (_, snapshot) => {
      data.value = snapshot.filter((item) => item.id !== target.id);
      if (editingId.value === target.id) fill(null);
      deleteId.value = null;
    }, (reason) => {
      deleteId.value = null;
      fail(reason, vi.objectEditor.unableToDelete, listFeedback);
    });
  }

  function clearDraft(): void {
    if (!pending.value) fill(null);
  }

  return {
    objects, selected, mode, draft, isDirty, fields, error, success, listFeedback,
    canInspect, canEdit, accessLost, loading, loadError, pending, reload,
    selectObject, addObject, saveObject, moveObject, clearDraft,
    deleteTarget, requestDelete, deleteObject, cancelDelete: () => { deleteId.value = null; },
  };
}
