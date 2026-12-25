<script setup lang="ts">
import AppIcon from './AppIcon.vue';

const query = defineModel<string>({ required: true });
defineProps<{ label: string; placeholder: string }>();
</script>

<template>
  <label class="catalog-search">
    <span class="visually-hidden">{{ label }}</span>
    <AppIcon name="search" />
    <input v-model="query" type="search" :aria-label="label" :placeholder="placeholder" />
  </label>
</template>

<style scoped>
.catalog-search { display: grid; align-items: center; position: relative; min-width: 0; }
.catalog-search input { width: 100%; padding-left: 2.2rem; }
.catalog-search .app-icon { position: absolute; left: .7rem; color: var(--muted); pointer-events: none; }
</style>
