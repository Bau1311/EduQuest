<script setup lang="ts">
import { useId } from 'vue';

const text = defineModel<string>({ required: true });
defineProps<{ label: string; help?: string; error?: string; disabled?: boolean; rows?: number }>();
const inputId = useId();
</script>

<template>
  <label class="field" :for="inputId">
    <span>{{ label }}</span>
    <small v-if="help" :id="`${inputId}-help`" class="meta-text">{{ help }}</small>
    <textarea :id="inputId" v-model="text" class="mono" :rows="rows ?? 3" :disabled="disabled"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="[help ? `${inputId}-help` : '', error ? `${inputId}-error` : ''].filter(Boolean).join(' ') || undefined" />
    <small v-if="error" :id="`${inputId}-error`" class="field-err">{{ error }}</small>
  </label>
</template>
