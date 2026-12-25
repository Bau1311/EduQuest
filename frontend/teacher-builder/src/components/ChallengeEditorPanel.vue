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
  publicConfigText: '{"prompt": "", "options": ["Phương án A", "Phương án B"]}',
  secretConfigText: '{"correct_answer": ""}',
});

const visual = reactive({
  prompt: '',
  options: ['Phương án A', 'Phương án B'] as string[],
  selectedOptionIndex: -1 as number,
  correctAnswer: '',
  acceptedAnswersText: '',
  caseSensitive: false,
  sequenceItems: ['Bước 1', 'Bước 2'] as string[],
  requiredItemKey: '',
  requiredGameObjectId: '',
});

function syncJsonFromVisual(): void {
  const prompt = visual.prompt;
  if (form.type === 'multiple_choice') {
    if (visual.selectedOptionIndex >= 0 && visual.selectedOptionIndex < visual.options.length) {
      visual.correctAnswer = visual.options[visual.selectedOptionIndex]?.trim() ?? '';
    }
    const cleanOptions = visual.options.map((o) => o.trim()).filter(Boolean);
    form.publicConfigText = JSON.stringify({ prompt, options: cleanOptions }, null, 2);
    form.secretConfigText = JSON.stringify({ correct_answer: visual.correctAnswer }, null, 2);
    return;
  }
  if (form.type === 'text_answer') {
    form.publicConfigText = JSON.stringify({ prompt }, null, 2);
    const accepted = visual.acceptedAnswersText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const secret: Record<string, unknown> = {
      correct_answer: visual.correctAnswer,
      case_sensitive: visual.caseSensitive,
    };
    if (accepted.length > 0) {
      secret.accepted_answers = accepted;
    }
    form.secretConfigText = JSON.stringify(secret, null, 2);
    return;
  }
  if (form.type === 'code_cipher') {
    form.publicConfigText = JSON.stringify({ prompt }, null, 2);
    form.secretConfigText = JSON.stringify(
      {
        correct_answer: visual.correctAnswer,
        case_sensitive: visual.caseSensitive,
      },
      null,
      2,
    );
    return;
  }
  if (form.type === 'sequence_order') {
    const cleanItems = visual.sequenceItems.map((s) => s.trim()).filter(Boolean);
    form.publicConfigText = JSON.stringify({ prompt, items: cleanItems }, null, 2);
    form.secretConfigText = JSON.stringify({ correct_sequence: cleanItems }, null, 2);
    return;
  }
  // item_interaction
  form.publicConfigText = JSON.stringify({ prompt }, null, 2);
  const secret: Record<string, unknown> = {};
  if (visual.requiredGameObjectId) {
    secret.required_game_object_id = Number(visual.requiredGameObjectId);
  } else if (visual.requiredItemKey.trim()) {
    secret.required_item_key = visual.requiredItemKey.trim();
  }
  form.secretConfigText = JSON.stringify(secret, null, 2);
}

function syncVisualFromConfigs(
  pub: Record<string, unknown>,
  sec: Record<string, unknown>,
): void {
  visual.prompt = typeof pub.prompt === 'string' ? pub.prompt : '';
  const opts = Array.isArray(pub.options)
    ? pub.options.filter((v): v is string => typeof v === 'string')
    : [];
  visual.options = opts.length > 0 ? [...opts] : ['Phương án A', 'Phương án B'];

  const rawCorrect = sec.correct_answer ?? sec.answer ?? sec.correct_option;
  visual.correctAnswer = typeof rawCorrect === 'string' ? rawCorrect : '';
  visual.selectedOptionIndex = visual.correctAnswer
    ? visual.options.findIndex((o) => o.trim() === visual.correctAnswer.trim())
    : -1;
  visual.caseSensitive = Boolean(sec.case_sensitive ?? (form.type === 'code_cipher'));

  const accepted = Array.isArray(sec.accepted_answers)
    ? sec.accepted_answers.filter((v): v is string => typeof v === 'string')
    : [];
  visual.acceptedAnswersText = accepted.join(', ');

  const seq = Array.isArray(sec.correct_sequence)
    ? sec.correct_sequence.filter((v): v is string => typeof v === 'string')
    : Array.isArray(pub.items)
      ? pub.items.filter((v): v is string => typeof v === 'string')
      : [];
  visual.sequenceItems = seq.length > 0 ? [...seq] : ['Bước 1', 'Bước 2'];

  visual.requiredItemKey = typeof sec.required_item_key === 'string' ? sec.required_item_key : '';
  visual.requiredGameObjectId =
    typeof sec.required_game_object_id === 'number' ? String(sec.required_game_object_id) : '';
}

function handleTypeChange(): void {
  if (form.type === 'code_cipher') {
    visual.caseSensitive = true;
  } else if (form.type === 'text_answer') {
    visual.caseSensitive = false;
  }
  syncJsonFromVisual();
}

function selectCorrectOption(index: number): void {
  visual.selectedOptionIndex = index;
  visual.correctAnswer = visual.options[index]?.trim() ?? '';
  syncJsonFromVisual();
}

function addOption(): void {
  visual.options.push(`Phương án ${String.fromCharCode(65 + visual.options.length)}`);
  syncJsonFromVisual();
}

function removeOption(index: number): void {
  visual.options.splice(index, 1);
  if (visual.selectedOptionIndex === index) {
    visual.selectedOptionIndex = -1;
    visual.correctAnswer = '';
  } else if (visual.selectedOptionIndex > index) {
    visual.selectedOptionIndex -= 1;
  }
  syncJsonFromVisual();
}

function addSequenceStep(): void {
  visual.sequenceItems.push(`Bước ${visual.sequenceItems.length + 1}`);
  syncJsonFromVisual();
}

function moveSequenceStep(index: number, dir: -1 | 1): void {
  const target = index + dir;
  if (target < 0 || target >= visual.sequenceItems.length) return;
  const [item] = visual.sequenceItems.splice(index, 1);
  if (item !== undefined) {
    visual.sequenceItems.splice(target, 0, item);
  }
  syncJsonFromVisual();
}

function removeSequenceStep(index: number): void {
  visual.sequenceItems.splice(index, 1);
  syncJsonFromVisual();
}

function startEdit(challenge: ChallengeAuthor): void {
  editingId.value = challenge.id;
  form.type = challenge.type;
  form.title = challenge.title;
  form.description = challenge.description ?? '';
  form.gameObjectId = challenge.game_object_id ? String(challenge.game_object_id) : '';
  form.status = challenge.status;
  const cleanedSecret = stripPlaceholderMarker(challenge.secret_config);
  form.publicConfigText = JSON.stringify(challenge.public_config, null, 2);
  form.secretConfigText = JSON.stringify(cleanedSecret, null, 2);
  syncVisualFromConfigs(challenge.public_config, cleanedSecret);
  error.value = null;
}

function resetForm(): void {
  editingId.value = null;
  form.type = 'multiple_choice';
  form.title = '';
  form.description = '';
  form.gameObjectId = '';
  form.status = 'active';
  visual.prompt = '';
  visual.options = ['Phương án A', 'Phương án B'];
  visual.selectedOptionIndex = -1;
  visual.correctAnswer = '';
  visual.acceptedAnswersText = '';
  visual.caseSensitive = false;
  visual.sequenceItems = ['Bước 1', 'Bước 2'];
  visual.requiredItemKey = '';
  visual.requiredGameObjectId = '';
  syncJsonFromVisual();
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
  if (
    form.type === 'multiple_choice' &&
    (!cleanedSecret.correct_answer || String(cleanedSecret.correct_answer).trim() === '') &&
    (!cleanedSecret.correct_option || String(cleanedSecret.correct_option).trim() === '')
  ) {
    error.value = 'Vui lòng tích chọn đáp án đúng cho câu hỏi trắc nghiệm.';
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
          <select v-model="form.type" :aria-label="vi.challengeEditor.typeLabel" @change="handleTypeChange">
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

      <div class="visual-builder" data-testid="challenge-visual-builder">
        <label class="field">
          <span>Câu hỏi hiển thị cho học sinh *</span>
          <input
            v-model="visual.prompt"
            type="text"
            aria-label="Câu hỏi hiển thị cho học sinh"
            placeholder="Nhập nội dung câu hỏi hoặc yêu cầu thử thách…"
            @input="syncJsonFromVisual"
          />
        </label>

        <!-- 1. Trắc nghiệm -->
        <div v-if="form.type === 'multiple_choice'" class="builder-section">
          <div class="builder-header">
            <span>Các phương án lựa chọn (tích chọn đáp án đúng)</span>
            <button type="button" class="btn-secondary" @click="addOption">+ Thêm lựa chọn</button>
          </div>
          <div v-for="(_opt, idx) in visual.options" :key="idx" class="option-row">
            <input
              type="radio"
              name="mc-correct-answer"
              :checked="visual.selectedOptionIndex === idx"
              :aria-label="`Chọn phương án ${idx + 1} là đáp án đúng`"
              @change="selectCorrectOption(idx)"
            />
            <input
              v-model="visual.options[idx]"
              type="text"
              :aria-label="`Phương án ${idx + 1}`"
              placeholder="Nhập nội dung phương án…"
              @input="syncJsonFromVisual"
            />
            <button
              v-if="visual.options.length > 2"
              type="button"
              class="btn-secondary"
              @click="removeOption(idx)"
            >
              Xóa
            </button>
          </div>
        </div>

        <!-- 2 & 3. Trả lời văn bản / Mật mã -->
        <div v-else-if="form.type === 'text_answer' || form.type === 'code_cipher'" class="builder-section">
          <label class="field">
            <span>{{ form.type === 'code_cipher' ? 'Mật mã đúng *' : 'Đáp án đúng *' }}</span>
            <input
              v-model="visual.correctAnswer"
              type="text"
              aria-label="Đáp án đúng"
              placeholder="Nhập đáp án chính xác…"
              @input="syncJsonFromVisual"
            />
          </label>
          <label v-if="form.type === 'text_answer'" class="field">
            <span>Các đáp án chấp nhận thêm (phân cách bằng dấu phẩy, không bắt buộc)</span>
            <input
              v-model="visual.acceptedAnswersText"
              type="text"
              placeholder="VD: đáp án phụ 1, đáp án phụ 2"
              @input="syncJsonFromVisual"
            />
          </label>
          <label class="checkbox-row">
            <input v-model="visual.caseSensitive" type="checkbox" @change="syncJsonFromVisual" />
            <span>Phân biệt chữ hoa / chữ thường</span>
          </label>
        </div>

        <!-- 4. Sắp xếp thứ tự -->
        <div v-else-if="form.type === 'sequence_order'" class="builder-section">
          <div class="builder-header">
            <span>Các bước theo đúng thứ tự (từ trên xuống dưới)</span>
            <button type="button" class="btn-secondary" @click="addSequenceStep">+ Thêm bước</button>
          </div>
          <div v-for="(_step, idx) in visual.sequenceItems" :key="idx" class="option-row">
            <span class="step-num">{{ idx + 1 }}.</span>
            <input
              v-model="visual.sequenceItems[idx]"
              type="text"
              :aria-label="`Bước ${idx + 1}`"
              placeholder="Nhập nội dung bước…"
              @input="syncJsonFromVisual"
            />
            <button v-if="idx > 0" type="button" class="btn-secondary" @click="moveSequenceStep(idx, -1)">↑</button>
            <button
              v-if="idx < visual.sequenceItems.length - 1"
              type="button"
              class="btn-secondary"
              @click="moveSequenceStep(idx, 1)"
            >
              ↓
            </button>
            <button
              v-if="visual.sequenceItems.length > 2"
              type="button"
              class="btn-secondary"
              @click="removeSequenceStep(idx)"
            >
              Xóa
            </button>
          </div>
        </div>

        <!-- 5. Tương tác vật phẩm -->
        <div v-else class="builder-section">
          <div class="form-grid">
            <label>
              <span>Vật phẩm yêu cầu trong phòng</span>
              <select
                v-model="visual.requiredGameObjectId"
                aria-label="Vật phẩm yêu cầu trong phòng"
                @change="syncJsonFromVisual"
              >
                <option value="">Dùng mã vật phẩm (item_key) bên cạnh</option>
                <option v-for="obj in objects" :key="obj.id" :value="String(obj.id)">
                  {{ obj.name }} ({{ vi.objectEditor.types[obj.type] }})
                </option>
              </select>
            </label>
            <label>
              <span>Hoặc mã vật phẩm (item_key)</span>
              <input
                v-model="visual.requiredItemKey"
                type="text"
                aria-label="Mã vật phẩm yêu cầu"
                placeholder="VD: ancient_stone_key"
                :disabled="Boolean(visual.requiredGameObjectId)"
                @input="syncJsonFromVisual"
              />
            </label>
          </div>
        </div>
      </div>

      <details class="advanced-json">
        <summary>Nâng cao: Xem / chỉnh sửa JSON trực tiếp</summary>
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
      </details>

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
.visual-builder {
  padding: 0.75rem;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  margin-bottom: 0.75rem;
}
.builder-section {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.builder-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.9rem;
  font-weight: 500;
}
.option-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.option-row input[type='text'] {
  flex: 1;
  padding: 0.4rem 0.6rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}
.step-num {
  min-width: 1.5rem;
  font-weight: 600;
  color: #475569;
}
.checkbox-row {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.9rem;
}
.advanced-json {
  margin-bottom: 0.75rem;
  font-size: 0.85rem;
  color: #475569;
}
.advanced-json summary {
  cursor: pointer;
  margin-bottom: 0.5rem;
  user-select: none;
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
