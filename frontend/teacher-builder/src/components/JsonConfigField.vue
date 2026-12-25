<script setup lang="ts">
import { ref, watch } from 'vue';
import FormField from './FormField.vue';

const text = defineModel<string>({ required: true });
const props = defineProps<{
  label: string;
  help?: string;
  error?: string;
  disabled?: boolean;
  readonly?: boolean;
  rows?: number;
}>();
const expanded = ref(false);
watch(() => props.error, (error) => {
  if (error) expanded.value = true;
}, { immediate: true });
</script>

<template>
  <details class="advanced-json" :open="expanded" @toggle="expanded = ($event.currentTarget as HTMLDetailsElement).open">
    <summary>Nâng cao <span class="meta-text">{{ label }}</span></summary>
    <FormField v-slot="{ input }" :label="label" :hint="help" :error="error">
      <textarea v-bind="input" v-model="text" class="mono" :aria-label="label" :rows="rows ?? 4"
        :readonly="readonly" :disabled="disabled" spellcheck="false" />
    </FormField>
  </details>
</template>

<style scoped>
.advanced-json { border: 1px solid var(--line); border-radius: var(--radius-sm); margin-bottom: var(--space-3); }
.advanced-json summary { cursor: pointer; padding: .65rem .75rem; font-weight: 650; }
.advanced-json summary span { margin-left: .35rem; font-weight: 400; }
.advanced-json .field { padding: 0 .75rem .75rem; margin-bottom: 0; }
</style>
