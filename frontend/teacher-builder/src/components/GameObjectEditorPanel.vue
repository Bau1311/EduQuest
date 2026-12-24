<script setup lang="ts">
import { reactive, ref } from 'vue';
import { ApiClientError } from '../api/client';
import { objectsApi } from '../api/objects';
import type { GameObject, GameObjectType } from '../types/api';
import { validateJsonConfigText } from '../utils/jsonValidation';

const OBJECT_TYPES: GameObjectType[] = [
  'door',
  'chest',
  'key',
  'note',
  'book',
  'switch',
  'npc',
  'terminal',
  'prop',
];

const props = defineProps<{
  roomId: number;
  objects: GameObject[];
  isDraft: boolean;
}>();

const emit = defineEmits<{
  'update:objects': [objects: GameObject[]];
}>();

const error = ref<string | null>(null);
const saving = ref(false);
const editingId = ref<number | null>(null);

const form = reactive({
  type: 'door' as GameObjectType,
  name: '',
  x: 0,
  y: 0,
  configText: '{}',
});

function startEdit(obj: GameObject): void {
  editingId.value = obj.id;
  form.type = obj.type;
  form.name = obj.name;
  form.x = obj.x;
  form.y = obj.y;
  form.configText = obj.config ? JSON.stringify(obj.config, null, 2) : '{}';
  error.value = null;
}

function resetForm(): void {
  editingId.value = null;
  form.type = 'door';
  form.name = '';
  form.x = 0;
  form.y = 0;
  form.configText = '{}';
  error.value = null;
}

async function handleSubmit(): Promise<void> {
  error.value = null;
  if (!form.name.trim()) {
    error.value = 'Object name is required.';
    return;
  }

  const configCheck = validateJsonConfigText(form.configText, true);
  if (!configCheck.valid) {
    error.value = configCheck.error;
    return;
  }

  saving.value = true;
  try {
    if (editingId.value === null) {
      const res = await objectsApi.create(props.roomId, {
        type: form.type,
        name: form.name.trim(),
        x: form.x,
        y: form.y,
        config: configCheck.parsed,
      });
      emit('update:objects', [...props.objects, res.data]);
    } else {
      const res = await objectsApi.update(props.roomId, editingId.value, {
        type: form.type,
        name: form.name.trim(),
        x: form.x,
        y: form.y,
        config: configCheck.parsed,
      });
      emit(
        'update:objects',
        props.objects.map((o) => (o.id === editingId.value ? res.data : o)),
      );
    }
    resetForm();
  } catch (err) {
    error.value = err instanceof ApiClientError ? err.message : 'Unable to save object.';
  } finally {
    saving.value = false;
  }
}

async function handleMove(index: number, direction: -1 | 1): Promise<void> {
  const target = index + direction;
  if (target < 0 || target >= props.objects.length) {
    return;
  }
  const reordered = [...props.objects];
  const [item] = reordered.splice(index, 1);
  if (!item) {
    return;
  }
  reordered.splice(target, 0, item);
  error.value = null;

  try {
    const res = await objectsApi.reorder(
      props.roomId,
      reordered.map((o) => o.id),
    );
    emit('update:objects', res.data);
  } catch (err) {
    error.value = err instanceof ApiClientError ? err.message : 'Failed to reorder objects.';
  }
}

async function handleDelete(objectId: number): Promise<void> {
  error.value = null;
  try {
    await objectsApi.remove(props.roomId, objectId);
    emit(
      'update:objects',
      props.objects.filter((o) => o.id !== objectId),
    );
  } catch (err) {
    error.value = err instanceof ApiClientError ? err.message : 'Failed to delete object.';
  }
}
</script>

<template>
  <section class="card" data-testid="object-editor-panel">
    <h2>Game Objects ({{ objects.length }})</h2>
    <p v-if="error" role="alert" class="error-banner">{{ error }}</p>

    <form v-if="isDraft" class="subform" @submit.prevent="handleSubmit">
      <div class="form-grid">
        <label>
          <span>Type</span>
          <select v-model="form.type" aria-label="Object Type">
            <option v-for="t in OBJECT_TYPES" :key="t" :value="t">{{ t }}</option>
          </select>
        </label>
        <label>
          <span>Display Name *</span>
          <input v-model="form.name" type="text" placeholder="North Steel Door" aria-label="Object Name" />
        </label>
        <label>
          <span>X</span>
          <input v-model.number="form.x" type="number" aria-label="Object X" />
        </label>
        <label>
          <span>Y</span>
          <input v-model.number="form.y" type="number" aria-label="Object Y" />
        </label>
      </div>
      <label class="field">
        <span>Config JSON (max 16 KB, depth 4)</span>
        <textarea v-model="form.configText" rows="3" class="mono" aria-label="Object Config JSON" />
      </label>
      <div class="actions-row">
        <button type="submit" class="btn-primary" :disabled="saving">
          {{ saving ? 'Saving...' : editingId === null ? '+ Add Object' : 'Update Object' }}
        </button>
        <button v-if="editingId !== null" type="button" class="btn-secondary" @click="resetForm">
          Cancel Edit
        </button>
      </div>
    </form>

    <p v-if="objects.length === 0" class="empty-state">No objects placed in this room yet.</p>
    <div v-else class="list-stack">
      <article v-for="(obj, idx) in objects" :key="obj.id" class="item-row">
        <div>
          <strong>#{{ obj.sort_order }} {{ obj.name }}</strong>
          <span class="type-pill">{{ obj.type }}</span>
          <span class="meta-text">({{ obj.x }}, {{ obj.y }})</span>
        </div>
        <div v-if="isDraft" class="actions-row">
          <button v-if="idx > 0" type="button" class="btn-secondary" @click="handleMove(idx, -1)">↑</button>
          <button
            v-if="idx < objects.length - 1"
            type="button"
            class="btn-secondary"
            @click="handleMove(idx, 1)"
          >
            ↓
          </button>
          <button type="button" class="btn-secondary" @click="startEdit(obj)">Edit</button>
          <button type="button" class="btn-danger-sm" @click="handleDelete(obj.id)">Delete</button>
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
