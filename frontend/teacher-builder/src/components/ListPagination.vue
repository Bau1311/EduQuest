<script setup lang="ts">
const page = defineModel<number>({ required: true });
defineProps<{ label: string; total: number; start: number; end: number; pages: number }>();
</script>

<template>
  <nav v-if="pages > 1" class="pagination" :aria-label="label">
    <p role="status">{{ start + 1 }}–{{ end }} of {{ total }} <span class="visually-hidden">results</span></p>
    <div class="actions-row">
      <button type="button" class="btn-secondary" :disabled="page <= 1" @click="page -= 1">Previous</button>
      <span class="meta-text">{{ page }} / {{ pages }}</span>
      <button type="button" class="btn-secondary" :disabled="page >= pages" @click="page += 1">Next</button>
    </div>
  </nav>
</template>

<style scoped>
.pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: .65rem;
  border-top: 1px solid var(--line);
  padding-top: .8rem;
  margin-top: .6rem;
  color: var(--muted);
  font-size: .85rem;
}
</style>
