<script setup lang="ts">
import type { ChallengeAuthor } from '../types/api';
import { vi } from '../i18n';
import {
  coordinatesText, OBJECT_COORDINATE_MAX, OBJECT_COORDINATE_MIN, OBJECT_TYPE_LABELS,
  type ObjectDraft, type PositionedObject,
} from '../utils/objectPresentation';
import FormField from './FormField.vue';
import JsonConfigField from './JsonConfigField.vue';

const draft = defineModel<ObjectDraft>({ required: true });
defineProps<{
  mode: 'create' | 'edit';
  selected?: PositionedObject;
  linkedChallenges?: readonly ChallengeAuthor[];
  dirty: boolean;
  readonly: boolean;
  pending: boolean;
  fields: Record<string, string[]>;
  error: string | null;
  success: string | null;
}>();
const emit = defineEmits<{ save: []; cancel: []; duplicate: []; delete: [] }>();
</script>

<template>
  <section aria-labelledby="object-inspector-heading">
    <div class="section-header">
      <div>
        <h2 id="object-inspector-heading">{{ mode === 'create' ? 'Vật thể mới' : 'Chi tiết vật thể' }}</h2>
        <p v-if="selected" class="meta-text">Vị trí đã lưu · {{ coordinatesText(selected) }}</p>
      </div>
      <span v-if="dirty" class="editor-dirty" role="status">Có thay đổi chưa lưu</span>
    </div>
    <p v-if="mode === 'edit' && !selected" class="warn-banner" role="status">
      Vật thể này không còn trong phòng. Hãy sao chép nội dung hoặc hủy bản nháp.
    </p>
    <p v-if="error" class="error-banner" role="alert">{{ error }}</p>
    <p v-if="success" class="success-banner" role="status">{{ success }}</p>

    <form aria-label="Thông tin vật thể" novalidate @submit.prevent="emit('save')">
      <FormField v-slot="{ input }" label="Tên vật thể" :error="fields.name?.[0]">
        <input v-bind="input" v-model="draft.name" type="text" maxlength="255" aria-label="Tên vật thể"
          :readonly="readonly" />
      </FormField>
      <FormField v-slot="{ input }" label="Loại vật thể" :error="fields.type?.[0]">
        <select v-bind="input" v-model="draft.type" :disabled="readonly">
          <option v-for="(label, key) in OBJECT_TYPE_LABELS" :key="key" :value="key">{{ label }}</option>
        </select>
      </FormField>

      <div v-if="mode === 'edit' && linkedChallenges?.length" class="linked-challenges">
        <p class="meta-text"><strong>Thử thách liên kết ({{ linkedChallenges.length }}):</strong></p>
        <ul>
          <li v-for="ch in linkedChallenges" :key="ch.id">
            {{ ch.title }} ({{ vi.challengeEditor.types[ch.type] ?? ch.type }})
          </li>
        </ul>
      </div>

      <details class="advanced-coords">
        <summary>Nâng cao <span class="meta-text">Tọa độ X / Y</span></summary>
        <div class="coordinate-fields">
          <FormField v-slot="{ input }" label="Tọa độ X" :error="fields.x?.[0]">
            <input v-bind="input" v-model.number="draft.x" type="number" aria-label="Tọa độ X" :readonly="readonly"
              :min="OBJECT_COORDINATE_MIN" :max="OBJECT_COORDINATE_MAX" />
          </FormField>
          <FormField v-slot="{ input }" label="Tọa độ Y" :error="fields.y?.[0]">
            <input v-bind="input" v-model.number="draft.y" type="number" aria-label="Tọa độ Y" :readonly="readonly"
              :min="OBJECT_COORDINATE_MIN" :max="OBJECT_COORDINATE_MAX" />
          </FormField>
        </div>
      </details>

      <JsonConfigField v-model="draft.configText" label="Cấu hình vật thể (JSON)"
        help="Dùng đối tượng JSON, mảng hoặc null. Tối đa 16 KB và 4 cấp lồng nhau."
        :error="fields.config?.[0]" :readonly="readonly" />
      <div class="actions-row">
        <button v-if="!readonly || pending" type="submit" class="btn-primary"
          :disabled="pending || (!dirty && mode === 'edit')">
          {{ pending ? 'Đang lưu…' : mode === 'create' ? 'Tạo vật thể' : 'Lưu vật thể' }}
        </button>
        <button v-if="mode === 'edit' && !readonly && selected" type="button" class="btn-secondary"
          :disabled="pending" @click="emit('duplicate')">
          Nhân bản
        </button>
        <button v-if="mode === 'edit' && !readonly && selected" type="button" class="btn-danger-sm"
          :disabled="pending" @click="emit('delete')">
          Xóa
        </button>
        <button type="button" class="btn-secondary" :disabled="pending" @click="emit('cancel')">
          {{ dirty ? 'Hủy bản nháp' : 'Đóng chi tiết' }}
        </button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.coordinate-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-2); padding: 0 .75rem .75rem; }
.section-header .meta-text { margin-top: .3rem; }
.advanced-coords { border: 1px solid var(--line); border-radius: var(--radius-sm); margin-bottom: var(--space-3); }
.advanced-coords summary { cursor: pointer; padding: .65rem .75rem; font-weight: 650; }
.advanced-coords summary span { margin-left: .35rem; font-weight: 400; }
.linked-challenges {
  padding: .55rem .75rem;
  margin-bottom: var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  border: 1px solid var(--line);
  font-size: .84rem;
}
.linked-challenges ul { margin: .25rem 0 0; padding-left: 1.15rem; }
</style>
