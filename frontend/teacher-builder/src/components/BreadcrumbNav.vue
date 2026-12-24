<script setup lang="ts">
import { RouterLink } from 'vue-router';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

defineProps<{
  items: BreadcrumbItem[];
}>();
</script>

<template>
  <nav aria-label="Breadcrumb" class="breadcrumbs">
    <template v-for="(item, idx) in items" :key="`${item.label}-${idx}`">
      <RouterLink v-if="item.to" :to="item.to" class="crumb-link">{{ item.label }}</RouterLink>
      <span v-else class="crumb-current" aria-current="page">{{ item.label }}</span>
      <span v-if="idx < items.length - 1" class="crumb-sep" aria-hidden="true">/</span>
    </template>
  </nav>
</template>

<style scoped>
.breadcrumbs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
  margin-bottom: 1rem;
  font-size: 0.9rem;
}
.crumb-link {
  color: var(--accent);
  text-decoration: none;
}
.crumb-link:hover {
  text-decoration: underline;
}
.crumb-current {
  color: var(--ink);
  font-weight: 600;
}
.crumb-sep {
  color: var(--muted);
}
</style>
