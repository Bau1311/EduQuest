<script setup lang="ts">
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
  dirty: boolean;
  readonly: boolean;
  pending: boolean;
  fields: Record<string, string[]>;
  error: string | null;
  success: string | null;
}>();
const emit = defineEmits<{ save: []; cancel: [] }>();
</script>

<template>
  <section aria-labelledby="object-inspector-heading">
    <div class="section-header">
      <div>
        <h2 id="object-inspector-heading">{{ mode === 'create' ? 'New object' : 'Object inspector' }}</h2>
        <p v-if="selected" class="meta-text">Saved position · {{ coordinatesText(selected) }}</p>
      </div>
      <span v-if="dirty" class="editor-dirty" role="status">Unsaved changes</span>
    </div>
    <p v-if="mode === 'edit' && !selected" class="warn-banner" role="status">
      This object is no longer in the room. Copy your changes or discard the draft.
    </p>
    <p v-if="error" class="error-banner" role="alert">{{ error }}</p>
    <p v-if="success" class="success-banner" role="status">{{ success }}</p>

    <form aria-label="Object details" novalidate @submit.prevent="emit('save')">
      <FormField v-slot="{ input }" label="Object name" :error="fields.name?.[0]">
        <input v-bind="input" v-model="draft.name" type="text" maxlength="255" aria-label="Object Name"
          :readonly="readonly" />
      </FormField>
      <FormField v-slot="{ input }" label="Object type" :error="fields.type?.[0]">
        <select v-bind="input" v-model="draft.type" :disabled="readonly">
          <option v-for="(label, key) in OBJECT_TYPE_LABELS" :key="key" :value="key">{{ label }}</option>
        </select>
      </FormField>
      <div class="coordinate-fields">
        <FormField v-slot="{ input }" label="X" :error="fields.x?.[0]">
          <input v-bind="input" v-model.number="draft.x" type="number" aria-label="Object X" :readonly="readonly"
            :min="OBJECT_COORDINATE_MIN" :max="OBJECT_COORDINATE_MAX" />
        </FormField>
        <FormField v-slot="{ input }" label="Y" :error="fields.y?.[0]">
          <input v-bind="input" v-model.number="draft.y" type="number" aria-label="Object Y" :readonly="readonly"
            :min="OBJECT_COORDINATE_MIN" :max="OBJECT_COORDINATE_MAX" />
        </FormField>
      </div>
      <JsonConfigField v-model="draft.configText" label="Object Config JSON"
        help="Use an object, array or null. Maximum 16 KB and 4 nesting levels."
        :error="fields.config?.[0]" :readonly="readonly" />
      <div class="actions-row">
        <button v-if="!readonly || pending" type="submit" class="btn-primary"
          :disabled="pending || (!dirty && mode === 'edit')">
          {{ pending ? 'Saving…' : mode === 'create' ? 'Create object' : 'Save object' }}
        </button>
        <button type="button" class="btn-secondary" :disabled="pending" @click="emit('cancel')">
          {{ dirty ? 'Discard draft' : 'Close inspector' }}
        </button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.coordinate-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-2); }
.section-header .meta-text { margin-top: .3rem; }
</style>
