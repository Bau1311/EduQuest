<script setup lang="ts">
import { computed, reactive, ref, shallowRef } from 'vue';
import { useRoute } from 'vue-router';
import { objectsApi } from '../api/objects';
import { moveSibling } from '../api/reorder';
import { requestMessage, routeId, useResourceRequest, validationErrors } from '../composables/useResourceRequest';
import { useUnsavedGuard } from '../composables/useUnsavedGuard';
import type { GameObject, GameObjectType } from '../types/api';
import { validateJsonConfigText } from '../utils/jsonValidation';

const OBJECT_TYPES: GameObjectType[] = [
  'door', 'chest', 'key', 'note', 'book', 'switch', 'npc', 'terminal', 'prop',
];
const props = defineProps<{ gameId: number; roomId: number; isDraft: boolean; disabled: boolean }>();
const route = useRoute();
const roomId = computed(() =>
  routeId(route.params.gameId) === props.gameId && routeId(route.params.roomId) === props.roomId
    ? props.roomId : null,
);
const error = ref<string | null>(null);
const fields = ref<Record<string, string[]>>({});
const editingId = ref<number | null>(null);

function fieldsFor(object?: GameObject) {
  return {
    type: object?.type ?? ('door' as GameObjectType),
    name: object?.name ?? '',
    x: object?.x ?? 0,
    y: object?.y ?? 0,
    configText: JSON.stringify(object?.config ?? {}, null, 2),
  };
}

const form = reactive(fieldsFor());
const initialForm = shallowRef(fieldsFor());
function fillForm(object?: GameObject): void {
  editingId.value = object?.id ?? null;
  initialForm.value = fieldsFor(object);
  Object.assign(form, initialForm.value);
  error.value = null;
  fields.value = {};
}
function resetForm(): void {
  fillForm();
}
useUnsavedGuard(computed(() => props.isDraft && (
  form.type !== initialForm.value.type || form.name !== initialForm.value.name ||
  form.x !== initialForm.value.x || form.y !== initialForm.value.y || form.configText !== initialForm.value.configText
)));

const { data, loading, loadError, pending, canMutate, reload, mutate } = useResourceRequest(roomId, {
  loadMessage: 'Unable to load objects.',
  load: objectsApi.list,
  reset: resetForm,
});
const editable = computed(() => props.isDraft && !props.disabled && canMutate.value);
const objects = computed(() => data.value ?? []);

function startEdit(object: GameObject): void {
  if (editable.value && objects.value.includes(object)) fillForm(object);
}

function handleSubmit(): void {
  if (!editable.value) return;
  error.value = null;
  fields.value = {};
  if (!form.name.trim()) {
    error.value = 'Object name is required.';
    return;
  }
  if (!Number.isFinite(form.x) || !Number.isFinite(form.y)) {
    error.value = 'Enter valid X and Y coordinates.';
    return;
  }
  const config = validateJsonConfigText(form.configText, true);
  if (!config.valid) {
    error.value = config.error;
    return;
  }

  const objectId = editingId.value;
  if (objectId !== null && !objects.value.some((object) => object.id === objectId)) {
    error.value = 'This object is no longer in the room. Cancel editing to continue.';
    return;
  }
  const payload = {
    type: form.type,
    name: form.name.trim(),
    x: form.x,
    y: form.y,
    config: config.parsed,
  };
  void mutate('save', ({ identity }) => objectId === null
    ? objectsApi.create(identity, payload)
    : objectsApi.update(identity, objectId, payload),
  ({ data: updated }) => {
    if (objects.value.some((object) => object.id === updated.id)) {
      data.value = objects.value.map((object) => object.id === updated.id ? updated : object);
    } else {
      data.value = [...objects.value, updated].sort((a, b) => a.sort_order - b.sort_order);
    }
    resetForm();
  }, (failure) => {
    error.value = requestMessage(failure, 'Unable to save object.');
    fields.value = validationErrors(failure);
  });
}

function handleMove(id: number, direction: -1 | 1): void {
  if (!editable.value) return;
  error.value = null;
  fields.value = {};
  void mutate('reorder', ({ identity, signal, data: snapshot }) => moveSibling(
    snapshot, id, direction, signal,
    () => objectsApi.list(identity, signal),
    (ids) => objectsApi.reorder(identity, ids),
  ), ({ items, changed }) => {
    data.value = items;
    if (changed) error.value = 'The object order changed. Review the list and try the move again.';
  }, (failure) => {
    error.value = requestMessage(failure, 'Failed to reorder objects.');
  }, true);
}

function handleDelete(id: number): void {
  if (!editable.value || !objects.value.some((object) => object.id === id)) return;
  error.value = null;
  fields.value = {};
  void mutate('delete', ({ identity }) => objectsApi.remove(identity, id), () => {
    data.value = objects.value.filter((object) => object.id !== id);
    if (editingId.value === id) resetForm();
  }, (failure) => {
    error.value = requestMessage(failure, 'Failed to delete object.');
  });
}
</script>

<template>
  <section class="card" data-testid="object-editor-panel">
    <h2>Game Objects<span v-if="data && !loading && !loadError"> ({{ objects.length }})</span></h2>
    <p v-if="loading" role="status">Loading objects…</p>
    <div v-else-if="loadError" class="error-banner">
      <p role="alert">{{ loadError }}</p>
      <button type="button" class="btn-secondary" @click="reload">Retry</button>
    </div>
    <p v-if="error" role="alert" class="error-banner">{{ error }}</p>
    <p v-if="pending === 'reorder' || pending === 'delete'" role="status">Updating objects…</p>

    <form v-if="isDraft && data" class="subform" @submit.prevent="handleSubmit">
      <div class="form-grid">
        <label>
          <span>Type</span>
          <select v-model="form.type" aria-label="Object Type" :disabled="!editable">
            <option v-for="t in OBJECT_TYPES" :key="t" :value="t">{{ t }}</option>
          </select>
          <small v-if="fields.type">{{ fields.type[0] }}</small>
        </label>
        <label>
          <span>Display Name *</span>
          <input v-model="form.name" type="text" placeholder="North Steel Door" aria-label="Object Name" :disabled="!editable" />
          <small v-if="fields.name">{{ fields.name[0] }}</small>
        </label>
        <label>
          <span>X</span>
          <input v-model.number="form.x" type="number" aria-label="Object X" :disabled="!editable" />
          <small v-if="fields.x">{{ fields.x[0] }}</small>
        </label>
        <label>
          <span>Y</span>
          <input v-model.number="form.y" type="number" aria-label="Object Y" :disabled="!editable" />
          <small v-if="fields.y">{{ fields.y[0] }}</small>
        </label>
      </div>
      <label class="field">
        <span>Config JSON (max 16 KB, depth 4)</span>
        <textarea v-model="form.configText" rows="3" class="mono" aria-label="Object Config JSON" :disabled="!editable" />
        <small v-if="fields.config">{{ fields.config[0] }}</small>
      </label>
      <div class="actions-row">
        <button type="submit" class="btn-primary" :disabled="!editable">
          {{ pending === 'save' ? 'Saving...' : editingId === null ? '+ Add Object' : 'Update Object' }}
        </button>
        <button v-if="editingId !== null" type="button" class="btn-secondary" :disabled="!editable" @click="resetForm">
          Cancel Edit
        </button>
      </div>
    </form>

    <p v-if="data && !loading && !loadError && objects.length === 0" class="empty-state">No objects placed in this room yet.</p>
    <div v-if="data" class="list-stack">
      <article v-for="(obj, idx) in objects" :key="obj.id" class="item-row">
        <div>
          <strong>#{{ obj.sort_order }} {{ obj.name }}</strong>
          <span class="type-pill">{{ obj.type }}</span>
          <span class="meta-text">({{ obj.x }}, {{ obj.y }})</span>
        </div>
        <div v-if="isDraft" class="actions-row">
          <button v-if="idx > 0" type="button" class="btn-secondary" :disabled="!editable" @click="handleMove(obj.id, -1)">↑</button>
          <button
            v-if="idx < objects.length - 1"
            type="button"
            class="btn-secondary"
            :disabled="!editable"
            @click="handleMove(obj.id, 1)"
          >
            ↓
          </button>
          <button type="button" class="btn-secondary" :disabled="!editable" @click="startEdit(obj)">Edit</button>
          <button type="button" class="btn-danger-sm" :disabled="!editable" @click="handleDelete(obj.id)">Delete</button>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.card {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 1.25rem;
  margin-bottom: 1.25rem;
}
.subform {
  padding: 1rem;
  background: #f8fafc;
  border-radius: 6px;
  margin-bottom: 1rem;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}
.form-grid label,
.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-bottom: 0.65rem;
}
.form-grid input,
.form-grid select,
.field textarea {
  padding: 0.4rem 0.6rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}
.mono {
  font-family: ui-monospace, monospace;
  font-size: 0.85rem;
}
.list-stack {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.item-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
}
.actions-row {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}
.type-pill {
  margin-left: 0.5rem;
  padding: 0.15rem 0.45rem;
  background: #e0f2fe;
  color: #0369a1;
  border-radius: 4px;
  font-size: 0.75rem;
  font-family: monospace;
}
.meta-text,
.empty-state {
  margin-left: 0.5rem;
  color: #64748b;
  font-size: 0.85rem;
}
.btn-primary {
  padding: 0.45rem 0.9rem;
  border: none;
  background: #2563eb;
  color: #fff;
  border-radius: 6px;
  cursor: pointer;
}
.btn-secondary {
  padding: 0.35rem 0.65rem;
  border: 1px solid #cbd5e1;
  background: #fff;
  border-radius: 6px;
  cursor: pointer;
}
.btn-danger-sm {
  padding: 0.35rem 0.65rem;
  border: none;
  background: #dc2626;
  color: #fff;
  border-radius: 6px;
  cursor: pointer;
}
.error-banner {
  padding: 0.6rem;
  background: #fee2e2;
  color: #991b1b;
  border-radius: 6px;
}
</style>
