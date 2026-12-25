<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { routeId } from '../composables/useResourceRequest';
import { useRoomObjects } from '../composables/useRoomObjects';
import type { GameObject } from '../types/api';
import ConfirmDialog from './ConfirmDialog.vue';
import ObjectInspector from './ObjectInspector.vue';
import RoomCanvas from './RoomCanvas.vue';
import RoomObjectNavigator from './RoomObjectNavigator.vue';

const props = defineProps<{ gameId: number; roomId: number; isDraft: boolean; disabled: boolean }>();
const inspector = defineModel<'room' | 'object'>('inspector', { required: true });
const emit = defineEmits<{
  dirtyChange: [dirty: boolean];
  refreshRoom: [];
  objectsChange: [objects: GameObject[]];
}>();
const route = useRoute();
const roomId = computed(() =>
  routeId(route.params.gameId) === props.gameId && routeId(route.params.roomId) === props.roomId
    ? props.roomId : null,
);
const inspectorPane = ref<HTMLElement | null>(null);
const {
  objects, selected, mode, draft, isDirty, fields, error, success, listFeedback,
  canInspect, canEdit, accessLost, loading, loadError, pending, reload,
  selectObject, addObject, saveObject, moveObject, clearDraft,
  deleteTarget, requestDelete, deleteObject, cancelDelete,
} = useRoomObjects(roomId, computed(() => props.isDraft && !props.disabled), () => emit('refreshRoom'));

watch(isDirty, (dirty) => emit('dirtyChange', dirty), { immediate: true });
watch(objects, (next) => emit('objectsChange', next), { immediate: true });
watch([mode, accessLost], ([next, lost]) => {
  if (!next || lost) inspector.value = 'room';
});

function handleSelect(id: number): void {
  if (selectObject(id)) inspector.value = 'object';
}

async function handleAdd(): Promise<void> {
  if (!addObject()) return;
  inspector.value = 'object';
  await nextTick();
  inspectorPane.value?.querySelector<HTMLInputElement>('input[aria-label="Tên vật thể"]')?.focus();
}

const deleteMessage = computed(() => {
  const name = deleteTarget.value?.name ?? '';
  const hasDraft = selected.value?.id === deleteTarget.value?.id && isDirty.value;
  return hasDraft
    ? `Xóa “${name}”? Các thay đổi chưa lưu của vật thể này sẽ bị hủy sau khi xóa.`
    : `Xóa “${name}” khỏi phòng này?`;
});
</script>

<template>
  <div data-testid="object-editor-panel">
    <nav class="section-nav workspace-jumps" aria-label="Các khu vực chỉnh sửa phòng">
      <a href="#room-objects">Vật thể</a>
      <a href="#room-canvas">Bản đồ</a>
      <a href="#room-inspector">Chi tiết</a>
    </nav>

    <div class="visual-workspace">
      <RoomObjectNavigator :objects="objects" :selected-id="selected?.id ?? null"
        :loading="loading" :load-error="loadError" :feedback="listFeedback" :draft-game="isDraft"
        :can-inspect="canInspect" :can-edit="canEdit" :updating="pending === 'reorder' || pending === 'delete'"
        @select="handleSelect" @add="handleAdd" @move="moveObject" @delete="requestDelete" @retry="reload" />

      <div id="room-canvas" tabindex="-1" class="canvas-pane">
        <RoomCanvas v-if="!accessLost && (!loading || objects.length) && (!loadError || objects.length)"
          :objects="objects" :selected-id="selected?.id ?? null" :disabled="!canInspect" @select="handleSelect" />
        <section v-else class="card" aria-label="Vị trí vật thể trong phòng">
          <h2>Vị trí vật thể</h2>
          <p class="empty-state" :role="loading ? 'status' : undefined">
            {{ loading ? 'Đang tải vị trí đã lưu…' : 'Không tải được vị trí vật thể. Hãy thử lại từ danh sách vật thể.' }}
          </p>
        </section>
      </div>

      <section id="room-inspector" ref="inspectorPane" class="card inspector-pane" aria-label="Chi tiết phòng và vật thể" tabindex="-1">
        <div class="inspector-switch" role="group" aria-label="Chế độ xem chi tiết">
          <button type="button" :aria-pressed="inspector === 'room'" @click="inspector = 'room'">Phòng</button>
          <button type="button" :aria-pressed="inspector === 'object'" :disabled="!mode || accessLost"
            @click="inspector = 'object'">Vật thể <span v-if="isDirty" aria-label="có thay đổi chưa lưu">•</span></button>
        </div>
        <div v-show="inspector === 'room'">
          <slot name="room-inspector" />
        </div>
        <ObjectInspector v-if="mode && !accessLost" v-show="inspector === 'object'"
          v-model="draft" :mode="mode" :selected="selected" :dirty="isDirty"
          :readonly="!canEdit || (mode === 'edit' && !selected)" :pending="pending === 'save'"
          :fields="fields" :error="error" :success="success" @save="saveObject" @cancel="clearDraft" />
      </section>
    </div>

    <ConfirmDialog :open="!!deleteTarget" title="Xóa vật thể" :message="deleteMessage"
      confirm-label="Xóa vật thể" :busy="pending === 'delete'" @confirm="deleteObject" @cancel="cancelDelete" />
  </div>
</template>

<style scoped>
.visual-workspace {
  display: grid;
  grid-template-columns: minmax(13rem, .82fr) minmax(0, 1.58fr) minmax(16rem, 1fr);
  align-items: start;
  gap: var(--space-3);
}
.canvas-pane, .inspector-pane { min-width: 0; }
.inspector-pane { padding: var(--space-3); }
.inspector-switch {
  display: flex;
  gap: .25rem;
  padding: .28rem;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  margin-bottom: var(--space-3);
}
.inspector-switch button {
  flex: 1 1 0;
  min-height: 2.1rem;
  border: 1px solid transparent;
  border-radius: .42rem;
  background: transparent;
  color: var(--muted);
  font-size: .85rem;
  font-weight: 650;
}
.inspector-switch button[aria-pressed="true"] {
  color: var(--accent-hover);
  border-color: var(--line);
  background: var(--surface);
}
.workspace-jumps { display: none; }
@media (max-width: 1160px) {
  .visual-workspace { grid-template-columns: minmax(0, 1fr); gap: 0; }
  .workspace-jumps { display: flex; }
}
</style>
