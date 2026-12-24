import { computed, ref, watch, type Ref } from 'vue';

/** Paginate an already loaded collection, after filtering and sorting. */
export function useListPage<T>(items: Readonly<Ref<readonly T[]>>, pageSize = 8) {
  const page = ref(1);
  const count = computed(() => items.value.length);
  const pageCount = computed(() => Math.max(1, Math.ceil(count.value / pageSize)));
  const start = computed(() => (page.value - 1) * pageSize);
  const end = computed(() => Math.min(start.value + pageSize, count.value));
  const visible = computed(() => items.value.slice(start.value, end.value));

  watch(pageCount, (last) => { page.value = Math.min(page.value, last); }, { flush: 'sync' });
  return { page, count, pageCount, start, end, visible };
}
