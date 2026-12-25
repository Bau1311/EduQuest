<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useListPage } from '../composables/useListPage';
import type { GameObject, GameObjectType } from '../types/api';
import { coordinatesText, OBJECT_TYPE_LABELS } from '../utils/objectPresentation';
import AppIcon from './AppIcon.vue';
import CatalogSearch from './CatalogSearch.vue';
import ListPagination from './ListPagination.vue';

const props = defineProps<{
  objects: readonly GameObject[];
  selectedId: number | null;
  loading: boolean;
  loadError: string | null;
  feedback: string | null;
  draftGame: boolean;
  canInspect: boolean;
  canEdit: boolean;
  updating: boolean;
}>();
const emit = defineEmits<{
  select: [id: number];
  add: [];
  move: [id: number, direction: -1 | 1];
  delete: [id: number];
  retry: [];
}>();
const search = ref('');
const type = ref<GameObjectType | ''>('');
const filtered = computed(() => props.objects.filter((object) =>
  (type.value === '' || object.type === type.value) &&
  object.name.toLowerCase().includes(search.value.trim().toLowerCase()),
));
const position = computed(() => new Map(props.objects.map((object, index) => [object.id, index])));
const pageSize = 7;
const { page, count, pageCount, start, end, visible } = useListPage(filtered, pageSize);

watch([search, type], () => { page.value = 1; }, { flush: 'sync' });
watch(() => props.selectedId, (id) => {
  if (id === null) return;
  if (!filtered.value.some((object) => object.id === id)) {
    search.value = '';
    type.value = '';
  }
  const index = filtered.value.findIndex((object) => object.id === id);
  if (index >= 0) page.value = Math.floor(index / pageSize) + 1;
});

function canMove(id: number, direction: -1 | 1): boolean {
  const index = position.value.get(id);
  return props.canEdit && index !== undefined && index + direction >= 0 && index + direction < props.objects.length;
}
</script>

<template>
  <section id="room-objects" class="card object-navigator" aria-labelledby="room-objects-heading" tabindex="-1">
    <header class="section-header">
      <div class="title-wrap">
        <h2 id="room-objects-heading">Vật thể</h2>
        <span v-if="!loading && !loadError" class="object-count">{{ objects.length }}</span>
      </div>
      <button v-if="draftGame" type="button" class="btn-primary navigator-add" :disabled="!canEdit" @click="emit('add')">
        <AppIcon name="plus" /> Thêm vật thể
      </button>
    </header>

    <p v-if="loading" class="meta-text" role="status">Đang tải vật thể…</p>
    <div v-if="loadError" class="error-banner">
      <p role="alert">{{ loadError }}</p>
      <button type="button" class="btn-secondary" :disabled="loading || updating" @click="emit('retry')">Tải lại vật thể</button>
    </div>
    <p v-if="feedback" class="warn-banner" role="status">{{ feedback }}</p>
    <p v-if="updating" class="meta-text" role="status">Đang cập nhật vật thể…</p>

    <div v-if="objects.length" class="navigator-filters">
      <CatalogSearch v-model="search" label="Tìm vật thể trong phòng" placeholder="Tìm vật thể" />
      <select v-model="type" aria-label="Lọc vật thể theo loại">
        <option value="">Tất cả loại vật thể</option>
        <option v-for="(label, code) in OBJECT_TYPE_LABELS" :key="code" :value="code">{{ label }}</option>
      </select>
    </div>

    <p v-if="!loading && !loadError && !objects.length" class="empty-state">Chưa có vật thể nào trong phòng này.</p>
    <p v-else-if="objects.length && !count" class="empty-state">Không có vật thể nào khớp bộ lọc.</p>
    <ul v-if="visible.length" class="object-list" aria-label="Vật thể theo thứ tự phòng">
      <li v-for="object in visible" :key="object.id" class="object-row" :class="{ 'is-selected': selectedId === object.id }">
        <button type="button" class="object-select" :aria-pressed="selectedId === object.id" :disabled="!canInspect"
          :aria-label="`${draftGame ? 'Chỉnh sửa' : 'Xem'} ${object.name}`" @click="emit('select', object.id)">
          <span class="object-icon"><AppIcon :name="object.type" /></span>
          <span class="object-label">
            <strong>{{ object.name }}</strong>
            <small>{{ OBJECT_TYPE_LABELS[object.type] }} · {{ coordinatesText(object) }}</small>
          </span>
          <span class="meta-text object-order" :aria-label="`Thứ tự ${object.sort_order}`">#{{ object.sort_order }}</span>
        </button>
        <div v-if="draftGame && selectedId === object.id" class="object-actions">
          <button type="button" class="icon-button" :disabled="!canMove(object.id, -1)"
            :aria-label="`Đưa ${object.name} lên`" @click="emit('move', object.id, -1)">↑</button>
          <button type="button" class="icon-button" :disabled="!canMove(object.id, 1)"
            :aria-label="`Đưa ${object.name} xuống`" @click="emit('move', object.id, 1)">↓</button>
          <button type="button" class="btn-danger-sm" :disabled="!canEdit"
            :aria-label="`Xóa ${object.name}`" @click="emit('delete', object.id)">Xóa</button>
        </div>
      </li>
    </ul>
    <p v-if="draftGame && selectedId !== null && (search || type)" class="meta-text order-note">Thay đổi thứ tự áp dụng trên toàn bộ phòng.</p>
    <ListPagination v-model="page" label="Phân trang vật thể trong phòng" :total="count" :start="start" :end="end" :pages="pageCount" />
  </section>
</template>

<style scoped>
.object-navigator { padding: var(--space-3); }
.object-navigator .section-header { gap: .5rem; }
.object-count {
  background: var(--accent-soft);
  color: var(--accent-hover);
  border-radius: 999px;
  font-size: .76rem;
  font-weight: 700;
  padding: .12rem .45rem;
}
.navigator-add { padding-inline: .55rem; }
.navigator-filters { display: grid; gap: .45rem; margin-bottom: var(--space-2); }
.object-list { padding: 0; margin: 0; list-style: none; display: grid; gap: .25rem; }
.object-row { border: 1px solid var(--line); border-radius: var(--radius-sm); }
.object-row.is-selected { border-color: var(--accent); background: var(--accent-soft); }
.object-select {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  text-align: left;
  gap: .5rem;
  min-width: 0;
  width: 100%;
  padding: .55rem;
  background: transparent;
  border: 0;
  border-radius: var(--radius-sm);
  color: var(--ink);
}
.object-select:hover:not(:disabled) { background: var(--surface-alt); }
.object-row.is-selected .object-select:hover:not(:disabled) { background: var(--accent-soft); }
.object-icon {
  display: grid;
  place-items: center;
  width: 1.85rem;
  height: 1.85rem;
  border-radius: .45rem;
  color: var(--accent-hover);
  background: var(--surface-alt);
}
.object-label { min-width: 0; overflow-wrap: anywhere; font-size: .83rem; }
.object-label small { display: block; color: var(--muted); }
.object-order { font-size: .72rem; font-variant-numeric: tabular-nums; }
.object-actions { display: flex; flex-wrap: wrap; gap: .35rem; padding: 0 .55rem .55rem; }
.object-actions .icon-button, .object-actions button { min-height: 2rem; }
.object-actions .icon-button { width: 2rem; }
.order-note { margin-top: .4rem; }
</style>
