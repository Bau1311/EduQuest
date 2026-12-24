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
  display: inline-block;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}
.badge--active,
.badge--published {
  background: #dcfce7;
  color: #166534;
}
.badge--draft {
  background: #fef3c7;
  color: #92400e;
}
.badge--archived,
.badge--inactive,
.badge--removed {
  background: #e2e8f0;
  color: #475569;
}
</style>
