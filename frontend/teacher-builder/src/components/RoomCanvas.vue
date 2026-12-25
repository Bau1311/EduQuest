<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import type { GameObjectType, OpaqueJson } from '../types/api';
import { getObjectPresetById } from '../catalog/objectLibrary';
import { coordinatesText, OBJECT_TYPE_LABELS, type PositionedObject } from '../utils/objectPresentation';
import {
  computeFitTransform,
  DEFAULT_GRID_SIZE,
  getRoomDimensions,
  isOutsideRoomBounds,
  MAX_ZOOM,
  MIN_ZOOM,
  screenToRoomCoords,
  snapAndClampCoord,
} from '../utils/roomCanvasCoords';
import AppIcon from './AppIcon.vue';

export type CanvasTool = 'select' | 'pan';

const props = withDefaults(
  defineProps<{
    objects: readonly PositionedObject[];
    selectedId: number | null;
    layout?: OpaqueJson | null;
    disabled?: boolean;
    compact?: boolean;
    canEdit?: boolean;
    canUndo?: boolean;
    canRedo?: boolean;
    saveStatus?: 'idle' | 'saving' | 'saved' | 'error';
    saveError?: string | null;
    hasPendingSave?: boolean;
  }>(),
  {
    layout: null,
    disabled: false,
    compact: false,
    canEdit: false,
    canUndo: false,
    canRedo: false,
    saveStatus: 'idle',
    saveError: null,
    hasPendingSave: false,
  },
);

const emit = defineEmits<{
  select: [id: number];
  previewMove: [id: number, pos: { x: number; y: number }];
  commitMove: [id: number, before: { x: number; y: number }, after: { x: number; y: number }];
  dropCreate: [type: GameObjectType, pos: { x: number; y: number }];
  dropPreset: [presetId: string, pos: { x: number; y: number }];
  undo: [];
  redo: [];
  save: [];
}>();

const viewport = ref<HTMLElement | null>(null);
const tool = ref<CanvasTool>('select');
const showGrid = ref(true);
const gridSnap = ref(true);
const snapStep = ref(DEFAULT_GRID_SIZE);
const zoom = ref(1);
const panX = ref(16);
const panY = ref(16);
const dropActive = ref(false);

const bounds = computed(() => getRoomDimensions(props.layout));
const validObjects = computed(() =>
  props.objects.filter((object) => Number.isFinite(object.x) && Number.isFinite(object.y)),
);
const unavailableCount = computed(() => props.objects.length - validObjects.value.length);
const outOfBoundsCount = computed(
  () => validObjects.value.filter((obj) => isOutsideRoomBounds(obj.x, obj.y, bounds.value)).length,
);
const selected = computed(() => props.objects.find((object) => object.id === props.selectedId));

const dragState = ref<{
  kind: 'object';
  id: number;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  moved: boolean;
} | {
  kind: 'pan';
  startClientX: number;
  startClientY: number;
  startPanX: number;
  startPanY: number;
} | null>(null);

function fitRoom(): void {
  const el = viewport.value;
  const vw = el?.clientWidth || (props.compact ? 420 : 640);
  const vh = el?.clientHeight || (props.compact ? 260 : 400);
  const next = computeFitTransform(vw, vh, bounds.value, props.compact ? 12 : 20);
  zoom.value = next.zoom;
  panX.value = next.panX;
  panY.value = next.panY;
}

onMounted(() => {
  void nextTick(fitRoom);
});

watch(() => [bounds.value.width, bounds.value.height, props.compact], () => {
  void nextTick(fitRoom);
});

function setZoom(nextZoom: number): void {
  zoom.value = Number(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom)).toFixed(2));
}

function zoomIn(): void {
  setZoom(zoom.value + 0.15);
}

function zoomOut(): void {
  setZoom(zoom.value - 0.15);
}

function handleObjectPointerDown(object: PositionedObject, event: PointerEvent): void {
  if (props.disabled) return;
  if (tool.value === 'pan' || event.button === 1) {
    startPan(event);
    return;
  }
  if (event.button !== 0) return;

  event.stopPropagation();
  emit('select', object.id);

  if (!props.canEdit || props.compact) return;
  (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
  dragState.value = {
    kind: 'object',
    id: object.id,
    startClientX: event.clientX,
    startClientY: event.clientY,
    startX: object.x,
    startY: object.y,
    currentX: object.x,
    currentY: object.y,
    moved: false,
  };
}

function startPan(event: PointerEvent): void {
  if (props.disabled) return;
  if (event.button !== 0 && event.button !== 1) return;
  (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
  dragState.value = {
    kind: 'pan',
    startClientX: event.clientX,
    startClientY: event.clientY,
    startPanX: panX.value,
    startPanY: panY.value,
  };
}

function handlePointerMove(event: PointerEvent): void {
  const drag = dragState.value;
  if (!drag) return;

  if (drag.kind === 'pan') {
    panX.value = Math.round(drag.startPanX + (event.clientX - drag.startClientX));
    panY.value = Math.round(drag.startPanY + (event.clientY - drag.startClientY));
    return;
  }

  const dx = (event.clientX - drag.startClientX) / zoom.value;
  const dy = (event.clientY - drag.startClientY) / zoom.value;
  if (!drag.moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) {
    return;
  }

  const next = snapAndClampCoord(
    drag.startX + dx,
    drag.startY + dy,
    bounds.value,
    gridSnap.value,
    snapStep.value,
  );
  drag.moved = true;
  if (next.x !== drag.currentX || next.y !== drag.currentY) {
    drag.currentX = next.x;
    drag.currentY = next.y;
    emit('previewMove', drag.id, next);
  }
}

function finishPointerDrag(): void {
  const drag = dragState.value;
  dragState.value = null;
  if (!drag || drag.kind !== 'object') return;
  if (drag.moved && (drag.currentX !== drag.startX || drag.currentY !== drag.startY)) {
    emit(
      'commitMove',
      drag.id,
      { x: drag.startX, y: drag.startY },
      { x: drag.currentX, y: drag.currentY },
    );
  }
}

function handleDragOver(event: DragEvent): void {
  if (!props.canEdit || props.compact || props.disabled) return;
  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'copy';
  }
  dropActive.value = true;
}

function handleDragLeave(): void {
  dropActive.value = false;
}

function handleDrop(event: DragEvent): void {
  dropActive.value = false;
  if (!props.canEdit || props.compact || props.disabled) return;
  event.preventDefault();

  const presetId = event.dataTransfer?.getData('application/x-eduquest-object-preset-id');
  const type = event.dataTransfer?.getData('application/x-eduquest-object-type') as GameObjectType | undefined;
  const preset = presetId ? getObjectPresetById(presetId) : undefined;
  if (!preset && (!type || !(type in OBJECT_TYPE_LABELS))) return;

  const el = viewport.value;
  const rect = el?.getBoundingClientRect() ?? { left: 0, top: 0 };
  const origin = {
    left: rect.left + (el?.clientLeft ?? 0),
    top: rect.top + (el?.clientTop ?? 0),
  };
  const raw = screenToRoomCoords(event.clientX, event.clientY, origin, {
    zoom: zoom.value,
    panX: panX.value,
    panY: panY.value,
  });
  const pos = snapAndClampCoord(raw.x, raw.y, bounds.value, gridSnap.value, snapStep.value);
  if (preset) {
    emit('dropPreset', preset.id, pos);
  } else if (type) {
    emit('dropCreate', type, pos);
  }
}

const zoomPercent = computed(() => `${Math.round(zoom.value * 100)}%`);
const gridBackgroundStyle = computed(() => {
  if (!showGrid.value) return {};
  return {
    backgroundSize: `${snapStep.value}px ${snapStep.value}px`,
    backgroundImage:
      'linear-gradient(to right, rgba(148, 163, 184, 0.22) 1px, transparent 1px), ' +
      'linear-gradient(to bottom, rgba(148, 163, 184, 0.22) 1px, transparent 1px)',
  };
});
</script>

<template>
  <section
    class="card coordinate-card"
    :class="{ 'compact-plot': compact }"
    aria-label="Bản đồ phòng chơi"
  >
    <header class="section-header">
      <div>
        <h2>Phòng chơi ({{ bounds.width }} × {{ bounds.height }})</h2>
        <p class="meta-text">
          {{ validObjects.length }} vật thể
          <template v-if="!compact && canEdit"> · Kéo vật thể vào phòng hoặc kéo trực tiếp để đổi vị trí</template>
        </p>
      </div>
      <div v-if="!compact" class="save-pill-wrap" aria-live="polite">
        <span v-if="saveStatus === 'saving'" class="save-pill is-saving">Đang lưu…</span>
        <span v-else-if="saveStatus === 'saved'" class="save-pill is-saved">Đã lưu</span>
        <span v-else-if="saveStatus === 'error'" class="save-pill is-error">Lưu thất bại</span>
      </div>
    </header>

    <div v-if="!compact" class="canvas-toolbar" role="toolbar" aria-label="Công cụ chỉnh sửa phòng">
      <div class="tool-group" role="group" aria-label="Chọn công cụ">
        <button
          type="button"
          class="tool-btn"
          :class="{ 'is-active': tool === 'select' }"
          :aria-pressed="tool === 'select'"
          @click="tool = 'select'"
        >
          Chọn vật thể
        </button>
        <button
          type="button"
          class="tool-btn"
          :class="{ 'is-active': tool === 'pan' }"
          :aria-pressed="tool === 'pan'"
          @click="tool = 'pan'"
        >
          Di chuyển khung nhìn
        </button>
      </div>

      <div class="tool-group" role="group" aria-label="Thu phóng">
        <button type="button" class="tool-btn" aria-label="Thu nhỏ" title="Thu nhỏ" @click="zoomOut">−</button>
        <span class="zoom-readout">{{ zoomPercent }}</span>
        <button type="button" class="tool-btn" aria-label="Phóng to" title="Phóng to" @click="zoomIn">+</button>
        <button type="button" class="tool-btn" @click="fitRoom">Vừa khung</button>
      </div>

      <div class="tool-group" role="group" aria-label="Lưới">
        <label class="tool-check">
          <input v-model="showGrid" type="checkbox" />
          <span>Lưới</span>
        </label>
        <label class="tool-check">
          <input v-model="gridSnap" type="checkbox" />
          <span>Căn lưới</span>
        </label>
        <select v-model.number="snapStep" aria-label="Kích thước bước lưới" :disabled="!gridSnap">
          <option :value="24">24 px</option>
          <option :value="48">48 px</option>
        </select>
      </div>

      <div v-if="canEdit || canUndo || canRedo || hasPendingSave || saveStatus === 'error'" class="tool-group" role="group" aria-label="Lịch sử thao tác">
        <button type="button" class="tool-btn" :disabled="!canEdit || !canUndo" @click="emit('undo')">Hoàn tác</button>
        <button type="button" class="tool-btn" :disabled="!canEdit || !canRedo" @click="emit('redo')">Làm lại</button>
        <button
          v-if="hasPendingSave || saveStatus === 'error'"
          type="button"
          class="btn-primary tool-save"
          :disabled="!canEdit || saveStatus === 'saving'"
          @click="emit('save')"
        >
          {{ saveStatus === 'saving' ? 'Đang lưu…' : 'Lưu' }}
        </button>
      </div>
    </div>

    <p v-if="saveStatus === 'error' && saveError" role="alert" class="error-banner">
      {{ saveError }}
    </p>

    <div
      ref="viewport"
      class="canvas-viewport"
      :class="{ 'is-pan-mode': tool === 'pan', 'is-drop-active': dropActive }"
      data-testid="room-canvas-viewport"
      @pointerdown="startPan"
      @pointermove="handlePointerMove"
      @pointerup="finishPointerDrag"
      @pointercancel="finishPointerDrag"
      @dragover="handleDragOver"
      @dragleave="handleDragLeave"
      @drop="handleDrop"
    >
      <div
        class="room-stage"
        data-testid="room-canvas-stage"
        :style="{
          width: `${bounds.width}px`,
          height: `${bounds.height}px`,
          transform: `translate(${panX}px, ${panY}px) scale(${zoom})`,
          ...gridBackgroundStyle,
        }"
      >
        <button
          v-for="object in validObjects"
          :key="object.id"
          type="button"
          class="room-object-node"
          :class="{
            'is-selected': selectedId === object.id,
            'is-out-of-bounds': isOutsideRoomBounds(object.x, object.y, bounds),
          }"
          :style="{ left: `${object.x}px`, top: `${object.y}px` }"
          :aria-pressed="selectedId === object.id"
          :aria-label="`${object.name}, ${coordinatesText(object)}`"
          :title="`${object.name} (${OBJECT_TYPE_LABELS[object.type]}) · ${coordinatesText(object)}`"
          :disabled="disabled"
          @pointerdown="handleObjectPointerDown(object, $event)"
          @click.stop="emit('select', object.id)"
        >
          <span class="node-icon"><AppIcon :name="object.type" /></span>
          <span class="node-name">{{ object.name }}</span>
        </button>
      </div>
    </div>

    <p v-if="unavailableCount" class="warn-banner">
      {{ unavailableCount }} vật thể chưa có tọa độ hợp lệ.
    </p>
    <p v-if="outOfBoundsCount" class="warn-banner">
      {{ outOfBoundsCount }} vật thể đang nằm ngoài khung phòng ({{ bounds.width }} × {{ bounds.height }}). Tọa độ gốc vẫn được giữ nguyên.
    </p>

    <div v-if="selected" class="plot-selection" role="status">
      <AppIcon :name="selected.type" />
      <div>
        <strong>{{ selected.name }}</strong>
        <p class="meta-text">{{ OBJECT_TYPE_LABELS[selected.type] }} · {{ coordinatesText(selected) }}</p>
      </div>
    </div>
    <p v-else-if="validObjects.length === 0" class="meta-text empty-hint">
      Chưa có vật thể nào trong phòng. Hãy kéo vật thể từ Thư viện vật thể vào khung phòng ở trên.
    </p>
  </section>
</template>

<style scoped>
.coordinate-card { min-width: 0; }
.coordinate-card .meta-text { margin-top: .2rem; }
.save-pill {
  display: inline-flex;
  align-items: center;
  padding: .25rem .6rem;
  border-radius: 999px;
  font-size: .78rem;
  font-weight: 650;
}
.save-pill.is-saving { background: var(--warning-soft); color: var(--warning-ink); }
.save-pill.is-saved { background: var(--success-soft); color: var(--success-ink); }
.save-pill.is-error { background: #fee2e2; color: #991b1b; }

.canvas-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .45rem;
  padding: .5rem;
  margin-bottom: .65rem;
  background: var(--surface-alt);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
}
.tool-group {
  display: inline-flex;
  align-items: center;
  gap: .3rem;
  padding-right: .45rem;
  border-right: 1px solid var(--line);
}
.tool-group:last-child { border-right: 0; padding-right: 0; }
.tool-btn {
  padding: .32rem .55rem;
  font-size: .8rem;
  font-weight: 600;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--ink);
  cursor: pointer;
}
.tool-btn.is-active {
  background: var(--accent-soft);
  color: var(--accent-hover);
  border-color: var(--accent);
}
.tool-btn:disabled { opacity: .45; cursor: not-allowed; }
.tool-save { padding: .32rem .7rem; font-size: .8rem; }
.zoom-readout { font-size: .78rem; font-weight: 650; min-width: 2.7rem; text-align: center; color: var(--muted); }
.tool-check { display: inline-flex; align-items: center; gap: .25rem; font-size: .8rem; cursor: pointer; }
.tool-group select { padding: .22rem .35rem; font-size: .78rem; }

.canvas-viewport {
  position: relative;
  height: clamp(20rem, 36vw, 32rem);
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: #0f172a;
  user-select: none;
  touch-action: none;
  cursor: default;
}
.compact-plot .canvas-viewport { height: 15rem; }
.canvas-viewport.is-pan-mode { cursor: grab; }
.canvas-viewport.is-drop-active { outline: 2px dashed #60a5fa; outline-offset: -4px; }

.room-stage {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;
  background-color: #1e293b;
  border: 2px solid #475569;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
}

.room-object-node {
  position: absolute;
  transform: translate(-50%, -50%);
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: .15rem;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: grab;
  color: #f8fafc;
}
.room-object-node:active { cursor: grabbing; }
.node-icon {
  display: grid;
  place-items: center;
  width: 2.15rem;
  height: 2.15rem;
  border-radius: .5rem;
  background: #334155;
  border: 2px solid #94a3b8;
  color: #f8fafc;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
}
.room-object-node.is-selected .node-icon {
  background: var(--accent);
  border-color: #fff;
  box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.45);
}
.room-object-node.is-out-of-bounds .node-icon {
  border-color: #f59e0b;
}
.node-name {
  padding: .08rem .35rem;
  border-radius: .25rem;
  background: rgba(15, 23, 42, 0.88);
  font-size: .72rem;
  font-weight: 600;
  white-space: nowrap;
  max-width: 8rem;
  overflow: hidden;
  text-overflow: ellipsis;
}
.plot-selection {
  display: flex;
  align-items: center;
  gap: .65rem;
  margin-top: .7rem;
  padding: .55rem .75rem;
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  border: 1px solid var(--line);
}
.empty-hint { margin-top: .65rem; }
</style>
