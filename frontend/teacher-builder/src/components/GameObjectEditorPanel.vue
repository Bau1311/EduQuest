<script setup lang="ts">
import { computed, nextTick, reactive, ref, shallowRef } from 'vue';
import { useRoute } from 'vue-router';
import { objectsApi } from '../api/objects';
import { moveSibling } from '../api/reorder';
import { requestMessage, routeId, useResourceRequest, validationErrors } from '../composables/useResourceRequest';
import { useUnsavedGuard } from '../composables/useUnsavedGuard';
import type { GameObject, GameObjectType } from '../types/api';
import { validateJsonConfigText } from '../utils/jsonValidation';
import FormField from './FormField.vue';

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
const objectNameInput = ref<HTMLInputElement | null>(null);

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
const isDirty = computed(() =>
  form.type !== initialForm.value.type || form.name !== initialForm.value.name ||
  form.x !== initialForm.value.x || form.y !== initialForm.value.y || form.configText !== initialForm.value.configText
);
useUnsavedGuard(isDirty);

const { data, loading, loadError, pending, canMutate, reload, mutate } = useResourceRequest(roomId, {
  loadMessage: 'Unable to load objects.',
  load: objectsApi.list,
  reset: resetForm,
});
const editable = computed(() => props.isDraft && !props.disabled && canMutate.value);
const objects = computed(() => data.value ?? []);

async function startEdit(object: GameObject): Promise<void> {
  if (!editable.value || !objects.value.includes(object)) return;
  if (editingId.value !== object.id) {
    if (isDirty.value && !window.confirm('Discard the unsaved object changes and edit this object?')) return;
    fillForm(object);
  }
  await nextTick();
  objectNameInput.value?.focus();
}

function handleSubmit(): void {
  if (!editable.value) return;
  error.value = null;
  fields.value = {};
  if (!form.name.trim()) {
    fields.value = { name: ['Enter an object name.'] };
    return;
  }
  if (!Number.isFinite(form.x) || !Number.isFinite(form.y)) {
    if (!Number.isFinite(form.x)) fields.value.x = ['Enter a valid X coordinate.'];
    if (!Number.isFinite(form.y)) fields.value.y = ['Enter a valid Y coordinate.'];
    return;
  }
  const config = validateJsonConfigText(form.configText, true);
  if (!config.valid) {
    fields.value = { config: [config.error] };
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
  const object = objects.value.find((item) => item.id === id);
  if (!editable.value || !object) return;
  const discard = editingId.value === id && isDirty.value ? ' and discard its unsaved changes' : '';
  if (!window.confirm(`Delete “${object.name}”${discard}?`)) return;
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
    <div class="section-header title-wrap">
      <h2>Game objects</h2>
      <span v-if="data && !loading && !loadError" class="meta-text">{{ objects.length }} {{ objects.length === 1 ? 'object' : 'objects' }}</span>
    </div>
    <p v-if="loading" role="status">Loading objects…</p>
    <div v-else-if="loadError" class="error-banner">
      <p role="alert">{{ loadError }}</p>
      <button type="button" class="btn-secondary" @click="reload">Retry</button>
    </div>
    <p v-if="error" role="alert" class="error-banner">{{ error }}</p>
    <p v-if="pending === 'reorder' || pending === 'delete'" role="status">Updating objects…</p>

    <form v-if="data && (isDraft || isDirty)" class="subform" aria-label="Object details" @submit.prevent="handleSubmit">
      <p v-if="!isDraft" class="note">Your unsaved object details are retained here for copying.</p>
      <div class="form-grid">
        <FormField v-slot="{ input }" label="Object type" :error="fields.type?.[0]">
          <select v-bind="input" v-model="form.type" :disabled="!editable">
            <option v-for="t in OBJECT_TYPES" :key="t" :value="t">{{ t }}</option>
          </select>
        </FormField>
        <FormField v-slot="{ input }" label="Object name" :error="fields.name?.[0]">
          <input ref="objectNameInput" v-bind="input" v-model="form.name" type="text" aria-label="Object Name"
            :readonly="!isDraft" :disabled="isDraft && !editable" />
        </FormField>
        <FormField v-slot="{ input }" label="X" :error="fields.x?.[0]">
          <input v-bind="input" v-model.number="form.x" type="number" aria-label="Object X"
            :readonly="!isDraft" :disabled="isDraft && !editable" />
        </FormField>
        <FormField v-slot="{ input }" label="Y" :error="fields.y?.[0]">
          <input v-bind="input" v-model.number="form.y" type="number" aria-label="Object Y"
            :readonly="!isDraft" :disabled="isDraft && !editable" />
        </FormField>
      </div>
      <FormField v-slot="{ input }" label="Object config JSON" hint="Maximum 16 KB and 4 nesting levels." :error="fields.config?.[0]">
        <textarea v-bind="input" v-model="form.configText" rows="3" class="mono" aria-label="Object Config JSON"
          :readonly="!isDraft" :disabled="isDraft && !editable" />
      </FormField>
      <div class="actions-row">
        <button v-if="isDraft" type="submit" class="btn-primary" :disabled="!editable">
          {{ pending === 'save' ? 'Saving...' : editingId === null ? '+ Add Object' : 'Update Object' }}
        </button>
        <button v-if="!isDraft || editingId !== null" type="button" class="btn-secondary" :disabled="isDraft && !editable" @click="resetForm">
          {{ isDraft ? 'Cancel edit' : 'Discard object draft' }}
        </button>
      </div>
    </form>

    <p v-if="data && !loading && !loadError && objects.length === 0" class="empty-state">No objects placed in this room yet.</p>
    <div v-if="data" class="list-stack">
      <article v-for="(obj, idx) in objects" :key="obj.id" class="item-row">
        <div class="title-wrap">
          <span class="order-index" :aria-label="`Order ${obj.sort_order}`">{{ obj.sort_order }}</span>
          <strong>{{ obj.name }}</strong>
          <span class="type-pill">{{ obj.type }}</span>
          <span class="meta-text">({{ obj.x }}, {{ obj.y }})</span>
        </div>
        <div v-if="isDraft" class="actions-row">
          <button v-if="idx > 0" type="button" class="icon-button" :aria-label="`Move ${obj.name} up`"
            :disabled="!editable" @click="handleMove(obj.id, -1)">↑</button>
          <button
            v-if="idx < objects.length - 1"
            type="button"
            class="icon-button"
            :aria-label="`Move ${obj.name} down`"
            :disabled="!editable"
            @click="handleMove(obj.id, 1)"
          >
            ↓
          </button>
          <button type="button" class="btn-secondary" :aria-label="`Edit ${obj.name}`" :disabled="!editable" @click="startEdit(obj)">Edit</button>
          <button type="button" class="btn-danger-sm" :aria-label="`Delete ${obj.name}`" :disabled="!editable" @click="handleDelete(obj.id)">Delete</button>
        </div>
      </article>
    </div>
  </section>
</template>
