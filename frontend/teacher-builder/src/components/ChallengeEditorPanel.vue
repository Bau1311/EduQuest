<script setup lang="ts">
import { reactive, ref } from 'vue';
import { challengesApi } from '../api/challenges';
import { ApiClientError } from '../api/client';
import { tf, vi } from '../i18n';
import type {
  ChallengeAuthor,
  ChallengeStatus,
  ChallengeType,
  GameObject,
} from '../types/api';
import { isPlaceholderChallenge, stripPlaceholderMarker } from '../utils/challengePlaceholder';
import { validateJsonConfigText } from '../utils/jsonValidation';
import StatusBadge from './StatusBadge.vue';

const CHALLENGE_TYPES: ChallengeType[] = [
  'multiple_choice',
  'text_answer',
  'code_cipher',
  'sequence_order',
  'item_interaction',
];

const props = defineProps<{
  roomId: number;
  objects: GameObject[];
  challenges: ChallengeAuthor[];
  isDraft: boolean;
}>();

const emit = defineEmits<{
  'update:challenges': [challenges: ChallengeAuthor[]];
}>();

const error = ref<string | null>(null);
const saving = ref(false);
const editingId = ref<number | null>(null);

const form = reactive({
  type: 'multiple_choice' as ChallengeType,
  title: '',
  description: '',
  gameObjectId: '' as string,
  status: 'active' as ChallengeStatus,
  publicConfigText: '{"prompt": "", "options": []}',
  secretConfigText: '{"correct_answer": ""}',
});

function startEdit(challenge: ChallengeAuthor): void {
  editingId.value = challenge.id;
  form.type = challenge.type;
  form.title = challenge.title;
  form.description = challenge.description ?? '';
  form.gameObjectId = challenge.game_object_id ? String(challenge.game_object_id) : '';
  form.status = challenge.status;
  form.publicConfigText = JSON.stringify(challenge.public_config, null, 2);
  form.secretConfigText = JSON.stringify(stripPlaceholderMarker(challenge.secret_config), null, 2);
  error.value = null;
}

function resetForm(): void {
  editingId.value = null;
  form.type = 'multiple_choice';
  form.title = '';
  form.description = '';
  form.gameObjectId = '';
  form.status = 'active';
  form.publicConfigText = '{"prompt": "", "options": []}';
  form.secretConfigText = '{"correct_answer": ""}';
  error.value = null;
}

async function handleSubmit(): Promise<void> {
  error.value = null;
  if (!form.title.trim()) {
    error.value = vi.challengeEditor.titleRequired;
    return;
  }

  const publicCheck = validateJsonConfigText(form.publicConfigText, false);
  if (!publicCheck.valid || !publicCheck.parsed) {
    error.value = `${vi.challengeEditor.publicConfigPrefix}: ${publicCheck.error}`;
    return;
  }

  const secretCheck = validateJsonConfigText(form.secretConfigText, false);
  if (!secretCheck.valid || !secretCheck.parsed) {
    error.value = `${vi.challengeEditor.secretConfigPrefix}: ${secretCheck.error}`;
    return;
  }

  const cleanedSecret = stripPlaceholderMarker(secretCheck.parsed);
  if (cleanedSecret.correct_answer === 'CHANGE_ME') {
    error.value = 'Vui lòng thay đổi đáp án mẫu "CHANGE_ME" thành đáp án thật.';
    return;
  }

  const linkedObjectId = form.gameObjectId ? Number(form.gameObjectId) : null;

  saving.value = true;
  try {
    const payload = {
      type: form.type,
      title: form.title.trim(),
      description: form.description.trim() || null,
      game_object_id: linkedObjectId,
      status: form.status,
      public_config: publicCheck.parsed,
      secret_config: cleanedSecret,
    };

    if (editingId.value === null) {
      const res = await challengesApi.create(props.roomId, payload);
      emit('update:challenges', [...props.challenges, res.data]);
    } else {
      const res = await challengesApi.update(props.roomId, editingId.value, payload);
      emit(
        'update:challenges',
        props.challenges.map((c) => (c.id === editingId.value ? res.data : c)),
      );
    }
    resetForm();
  } catch (err) {
    error.value = err instanceof ApiClientError ? err.message : vi.challengeEditor.unableToSave;
  } finally {
    saving.value = false;
  }
}

async function handleMove(index: number, direction: -1 | 1): Promise<void> {
  const target = index + direction;
  if (target < 0 || target >= props.challenges.length) {
    return;
  }
  const reordered = [...props.challenges];
  const [item] = reordered.splice(index, 1);
  if (!item) {
    return;
  }
  reordered.splice(target, 0, item);
  error.value = null;

  try {
    const res = await challengesApi.reorder(
      props.roomId,
      reordered.map((c) => c.id),
    );
    emit('update:challenges', res.data);
  } catch (err) {
    error.value = err instanceof ApiClientError ? err.message : vi.challengeEditor.unableToReorder;
  }
}

async function handleDelete(challengeId: number): Promise<void> {
  error.value = null;
  try {
    await challengesApi.remove(props.roomId, challengeId);
    emit(
      'update:challenges',
      props.challenges.filter((c) => c.id !== challengeId),
    );
  } catch (err) {
    error.value = err instanceof ApiClientError ? err.message : vi.challengeEditor.unableToDelete;
  }
}
</script>

<template>
  <section class="card" data-testid="challenge-editor-panel">
    <h2>{{ tf(vi.challengeEditor.heading, { count: challenges.length }) }}</h2>
    <p class="security-note">
      {{ vi.challengeEditor.securityNote }}
    </p>
    <p v-if="error" role="alert" class="error-banner">{{ error }}</p>

    <form v-if="isDraft" class="subform" @submit.prevent="handleSubmit">
      <div class="form-grid">
        <label>
          <span>{{ vi.challengeEditor.typeLabel }}</span>
          <select v-model="form.type" :aria-label="vi.challengeEditor.typeLabel">
            <option v-for="t in CHALLENGE_TYPES" :key="t" :value="t">{{ vi.challengeEditor.types[t] }}</option>
          </select>
        </label>
        <label>
          <span>{{ vi.challengeEditor.titleLabel }}</span>
          <input v-model="form.title" type="text" :placeholder="vi.challengeEditor.titlePlaceholder" aria-label="Tiêu đề thử thách" />
        </label>
        <label>
          <span>{{ vi.challengeEditor.linkedObjectLabel }}</span>
          <select v-model="form.gameObjectId" aria-label="Vật thể liên kết">
            <option value="">{{ vi.challengeEditor.noLinkedObject }}</option>
            <option v-for="obj in objects" :key="obj.id" :value="String(obj.id)">
              {{ obj.name }} ({{ vi.objectEditor.types[obj.type] }})
            </option>
          </select>
        </label>
        <label>
          <span>{{ vi.challengeEditor.statusLabel }}</span>
          <select v-model="form.status" aria-label="Trạng thái thử thách">
            <option value="active">{{ vi.challengeEditor.statusActive }}</option>
            <option value="inactive">{{ vi.challengeEditor.statusInactive }}</option>
          </select>
        </label>
      </div>

      <label class="field">
        <span>{{ vi.challengeEditor.descriptionLabel }}</span>
        <input v-model="form.description" type="text" :placeholder="vi.challengeEditor.descriptionPlaceholder" />
      </label>

      <div class="config-split">
        <label class="field">
          <span>{{ vi.challengeEditor.publicConfigLabel }}</span>
          <textarea
            v-model="form.publicConfigText"
            rows="4"
            class="mono"
            aria-label="Cấu hình hiển thị (JSON)"
          />
        </label>
        <label class="field secret-box">
          <span>{{ vi.challengeEditor.secretConfigLabel }}</span>
          <textarea
            v-model="form.secretConfigText"
            rows="4"
            class="mono"
            aria-label="Cấu hình đáp án bí mật (JSON)"
          />
        </label>
      </div>

      <div class="actions-row">
        <button type="submit" class="btn-primary" :disabled="saving">
          {{ saving ? vi.common.saving : editingId === null ? vi.challengeEditor.createBtn : vi.challengeEditor.updateBtn }}
        </button>
        <button v-if="editingId !== null" type="button" class="btn-secondary" @click="resetForm">
          {{ vi.challengeEditor.cancelEditBtn }}
        </button>
      </div>
    </form>

    <p v-if="challenges.length === 0" class="empty-state">{{ vi.challengeEditor.empty }}</p>
    <div v-else class="list-stack">
      <article v-for="(ch, idx) in challenges" :key="ch.id" class="item-row">
        <div>
          <strong>#{{ ch.sort_order }} {{ ch.title }}</strong>
          <span class="type-pill">{{ vi.challengeEditor.types[ch.type] ?? ch.type }}</span>
          <StatusBadge :status="ch.status" />
          <span v-if="isPlaceholderChallenge(ch)" class="placeholder-pill">Cần cập nhật đáp án</span>
        </div>
        <div v-if="isDraft" class="actions-row">
          <button v-if="idx > 0" type="button" class="btn-secondary" @click="handleMove(idx, -1)">↑</button>
          <button
            v-if="idx < challenges.length - 1"
            type="button"
            class="btn-secondary"
            @click="handleMove(idx, 1)"
          >
            ↓
          </button>
          <button type="button" class="btn-secondary" @click="startEdit(ch)">{{ vi.common.edit }}</button>
          <button type="button" class="btn-danger-sm" @click="handleDelete(ch.id)">{{ vi.common.delete }}</button>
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
.security-note {
  font-size: 0.85rem;
  color: #475569;
  margin-top: -0.25rem;
}
.subform {
  padding: 1rem;
  background: #f8fafc;
  border-radius: 6px;
  margin-bottom: 1rem;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}
.config-split {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 0.75rem;
}
.secret-box textarea {
  border-color: #f59e0b;
  background: #fffbeb;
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
.field input,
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
  margin: 0 0.5rem;
  padding: 0.15rem 0.45rem;
  background: #ede9fe;
  color: #5b21b6;
  border-radius: 4px;
  font-size: 0.75rem;
  font-family: monospace;
}
.placeholder-pill {
  margin-left: 0.4rem;
  padding: 0.15rem 0.45rem;
  background: var(--warning-soft);
  color: var(--warning-ink);
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 650;
}
.empty-state {
  color: #64748b;
  font-size: 0.9rem;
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
