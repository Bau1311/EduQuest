<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { useListPage } from '../composables/useListPage';
import type { GameObject, Room } from '../types/api';
import { coordinatesText, OBJECT_TYPE_LABELS } from '../utils/objectPresentation';
import AppIcon from './AppIcon.vue';
import ListPagination from './ListPagination.vue';
import RoomCanvas from './RoomCanvas.vue';

const props = defineProps<{ room: Room; objects: GameObject[] | null; error: string | null; busy: boolean }>();
const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{ retry: [] }>();
const selection = ref<number | null>(null);
const items = computed(() => props.objects ?? []);
const perPage = 10;
const { page, count, pageCount, start, end, visible } = useListPage(items, perPage);
watch([items, selection], () => {
  const index = items.value.findIndex((item) => item.id === selection.value);
  if (index >= 0) page.value = Math.floor(index / perPage) + 1;
  else selection.value = null;
});
</script>

<template>
  <details class="card sequence-card" :open="open" @toggle="open = ($event.currentTarget as HTMLDetailsElement).open">
    <summary>
      <span class="order-index" :aria-label="`Thứ tự phòng ${room.sort_order}`">{{ room.sort_order }}</span>
      <span class="sequence-name">{{ room.name }}</span>
      <span class="meta-text">{{ objects === null ? 'Không tải được vật thể' : `${count} vật thể` }}</span>
    </summary>

    <div v-if="open" class="sequence-body">
      <div class="section-header">
        <p v-if="room.description" class="meta-text">{{ room.description }}</p>
        <RouterLink class="btn-secondary" :to="{ name: 'room-editor', params: { gameId: room.game_id, roomId: room.id } }"
          :aria-label="`Mở trình chỉnh sửa cho ${room.name}`">Mở trình chỉnh sửa phòng <AppIcon name="arrow" /></RouterLink>
      </div>
      <div v-if="objects === null" class="error-banner">
        <p role="alert">{{ error }}</p>
        <button type="button" class="btn-secondary" :disabled="busy" @click="emit('retry')">Tải lại xem trước</button>
      </div>
      <p v-else-if="!count" class="empty-state">Phòng này chưa có vật thể nào.</p>
      <div v-else class="preview-room-grid">
        <RoomCanvas compact :objects="objects" :layout="room.layout" :selected-id="selection" @select="selection = $event" />
        <section class="card preview-object-card" aria-label="Vật thể trong phòng này">
          <h3 class="section-header">Vật thể theo thứ tự phòng</h3>
          <ul class="list-stack preview-object-list">
            <li v-for="item in visible" :key="item.id" class="item-row">
              <button type="button" class="preview-select" :aria-pressed="selection === item.id"
                :aria-label="`Xác định vị trí ${item.name} trên bản đồ`" @click="selection = item.id">
                <AppIcon :name="item.type" />
                <span><strong>{{ item.name }}</strong><small>{{ OBJECT_TYPE_LABELS[item.type] }} · {{ coordinatesText(item) }}</small></span>
              </button>
            </li>
          </ul>
          <ListPagination v-model="page" label="Phân trang vật thể xem trước"
            :total="count" :start="start" :end="end" :pages="pageCount" />
        </section>
      </div>
    </div>
  </details>
</template>

<style scoped>
.sequence-card { margin: 0; padding: 0; }
.sequence-card summary {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: .65rem;
  padding: .85rem var(--space-3);
  cursor: pointer;
}
.sequence-card summary::-webkit-details-marker { display: none; }
.sequence-card summary::after {
  content: '';
  width: .5rem;
  height: .5rem;
  border-right: 2px solid var(--muted);
  border-bottom: 2px solid var(--muted);
  transform: rotate(-45deg);
}
.sequence-card[open] summary::after { transform: rotate(45deg); }
.sequence-name { color: var(--ink); font-weight: 700; overflow-wrap: anywhere; }
.sequence-body { border-top: 1px solid var(--line); padding: var(--space-3); }
.sequence-body .section-header { flex-wrap: wrap; }
.preview-room-grid { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(13rem, 1fr); gap: var(--space-3); align-items: start; }
.preview-room-grid .card { margin-bottom: 0; }
.preview-object-card { padding: var(--space-3); }
.preview-object-list { list-style: none; margin: 0; padding: 0; }
.preview-object-list .item-row { padding: .25rem 0; }
.preview-select {
  display: flex;
  width: 100%;
  align-items: center;
  gap: .55rem;
  text-align: left;
  padding: .35rem;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--ink);
  overflow-wrap: anywhere;
  font-size: .875rem;
}
.preview-select small { display: block; color: var(--muted); }
.preview-select:hover, .preview-select[aria-pressed="true"] { background: var(--accent-soft); }
@media (max-width: 900px) { .preview-room-grid { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 480px) {
  .sequence-card summary { grid-template-columns: auto minmax(0, 1fr) auto; }
  .sequence-card summary .meta-text { grid-column: 2; grid-row: 2; }
  .sequence-card summary::after { grid-column: 3; grid-row: 1; }
}
</style>
