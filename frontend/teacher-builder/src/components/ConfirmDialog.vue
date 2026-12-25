<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue';

const props = defineProps<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  busy?: boolean;
  emphasis?: 'primary' | 'danger';
}>();

const emit = defineEmits<{
  confirm: [];
  cancel: [];
}>();
const titleId = useId();
const messageId = useId();
const dialog = ref<HTMLElement | null>(null);
const cancelButton = ref<HTMLButtonElement | null>(null);
let opener: HTMLElement | null = null;

watch(() => props.open, async (open) => {
  if (open) {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    await nextTick();
    if (props.open) focusDialog();
  } else if (opener) {
    await nextTick();
    if (props.open) return;
    const target = opener.isConnected && !opener.matches(':disabled')
      ? opener : document.getElementById('workspace-content');
    target?.focus();
    opener = null;
  }
}, { immediate: true });

function focusDialog(): void {
  const target = props.busy ? dialog.value : cancelButton.value;
  target?.focus();
}

watch(() => props.busy, () => {
  if (props.open) focusDialog();
}, { flush: 'post' });

function handleKey(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    if (!props.busy) emit('cancel');
  }
  if (event.key !== 'Tab') return;
  if (props.busy) {
    event.preventDefault();
    return;
  }
  const buttons = Array.from(dialog.value?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
  const first = buttons[0];
  const last = buttons.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
}
</script>

<template>
  <div v-if="open" class="dialog-backdrop">
    <div ref="dialog" class="dialog-box" role="dialog" aria-modal="true" tabindex="-1"
      :aria-busy="busy || undefined" :aria-labelledby="titleId" :aria-describedby="messageId" @keydown="handleKey">
      <h2 :id="titleId">{{ title }}</h2>
      <p :id="messageId" class="meta-text">{{ message }}</p>
      <div class="dialog-actions">
        <button ref="cancelButton" type="button" class="btn-secondary" :disabled="busy" @click="emit('cancel')">
          Cancel
        </button>
        <button type="button" :class="emphasis === 'primary' ? 'btn-primary' : 'btn-danger'"
          data-testid="dialog-confirm" :disabled="busy" @click="emit('confirm')">
          {{ busy ? 'Working...' : confirmLabel ?? 'Confirm' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dialog-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 50;
}
.dialog-box {
  background: var(--surface);
  max-width: 420px;
  width: 92%;
  max-height: calc(100dvh - 2rem);
  overflow: auto;
  padding: 1.5rem;
  border-radius: var(--radius);
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.15);
}
.dialog-box p { margin-top: .55rem; white-space: pre-line; }
.dialog-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: 1.25rem;
}
</style>
