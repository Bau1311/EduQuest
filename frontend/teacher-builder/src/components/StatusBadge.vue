<script setup lang="ts">
const props = defineProps<{
  status: string;
}>();

const labelMap: Record<string, string> = {
  active: 'Active',
  archived: 'Archived',
  draft: 'Draft',
  published: 'Published',
  inactive: 'Inactive',
  removed: 'Removed',
};
</script>

<template>
  <span class="badge" :class="`badge--${props.status}`">
    {{ labelMap[props.status] ?? props.status }}
  </span>
</template>

<style scoped>
.badge {
  display: inline-flex;
  align-items: center;
  gap: .35rem;
  width: fit-content;
  padding: 0.25rem 0.55rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  background: var(--surface-alt);
  color: var(--muted);
}
.badge::before {
  content: '';
  width: .35rem;
  height: .35rem;
  border-radius: 50%;
  background: currentColor;
}
.badge--active,
.badge--published {
  background: var(--success-soft);
  color: var(--success-ink);
}
.badge--draft {
  background: var(--warning-soft);
  color: var(--warning-ink);
}
.badge--archived,
.badge--inactive,
.badge--removed {
  background: #eef0f6;
  color: var(--muted);
}
</style>
