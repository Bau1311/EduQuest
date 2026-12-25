<script setup lang="ts">
import { computed, useId } from 'vue';

const props = defineProps<{ label: string; hint?: string; error?: string }>();
const id = useId();
const input = computed(() => ({
  id,
  'aria-invalid': props.error ? true : undefined,
  'aria-describedby': [
    props.hint ? `${id}-hint` : '',
    props.error ? `${id}-error` : '',
  ].filter(Boolean).join(' ') || undefined,
}));
</script>

<template>
  <div class="field">
    <label :for="id">{{ label }}</label>
    <p v-if="hint" :id="`${id}-hint`" class="meta-text">{{ hint }}</p>
    <slot :input="input" />
    <small v-if="error" :id="`${id}-error`" class="field-err" role="alert">{{ error }}</small>
  </div>
</template>
