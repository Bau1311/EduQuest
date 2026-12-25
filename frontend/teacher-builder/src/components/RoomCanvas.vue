<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useListPage } from '../composables/useListPage';
import { coordinatesText, OBJECT_TYPE_LABELS, type PositionedObject } from '../utils/objectPresentation';
import AppIcon from './AppIcon.vue';
import ListPagination from './ListPagination.vue';

interface PlotMarker {
  key: string;
  left: number;
  top: number;
  objects: PositionedObject[];
  groupedArea: boolean;
}

const props = defineProps<{
  objects: readonly PositionedObject[];
  selectedId: number | null;
  disabled?: boolean;
  compact?: boolean;
}>();
const emit = defineEmits<{ select: [id: number] }>();
const openGroup = ref<string | null>(null);
const validObjects = computed(() => props.objects.filter((object) => Number.isFinite(object.x) && Number.isFinite(object.y)));
const unavailable = computed(() => props.objects.length - validObjects.value.length);
const bounds = computed(() => {
  let minX = 0;
  let minY = 0;
  let maxX = 0;
  let maxY = 0;
  for (const { x, y } of validObjects.value) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX: maxX === minX ? 1 : maxX, maxY: maxY === minY ? 1 : maxY };
});

function fraction(value: number, min: number, max: number): number {
  const scale = Math.max(1, Math.abs(min), Math.abs(max));
  return Math.min(1, Math.max(0, (value / scale - min / scale) / (max / scale - min / scale)));
}

const MAX_INDIVIDUAL_MARKERS = 72;
const GROUP_COLUMNS = 8;
const GROUP_ROWS = 6;
const markers = computed(() => {
  const positions = new Map<string, PlotMarker>();
  const { minX, maxX, minY, maxY } = bounds.value;
  for (const object of validObjects.value) {
    const key = `${object.x}:${object.y}`;
    const existing = positions.get(key);
    if (existing) existing.objects.push(object);
    else positions.set(key, {
      key,
      left: fraction(object.x, minX, maxX),
      top: 1 - fraction(object.y, minY, maxY),
      objects: [object],
      groupedArea: false,
    });
  }
  if (positions.size <= MAX_INDIVIDUAL_MARKERS) return [...positions.values()];

  // Limit marker density while keeping every object selectable in a group.
  const areas = new Map<string, PlotMarker>();
  for (const marker of positions.values()) {
    const column = Math.min(GROUP_COLUMNS - 1, Math.floor(marker.left * GROUP_COLUMNS));
    const row = Math.min(GROUP_ROWS - 1, Math.floor(marker.top * GROUP_ROWS));
    const key = `area:${column}:${row}`;
    const area = areas.get(key);
    if (area) {
      for (const object of marker.objects) area.objects.push(object);
      area.groupedArea = true;
    } else areas.set(key, { ...marker, key });
  }
  return [...areas.values()];
});

const active = computed(() => markers.value.find((marker) => marker.objects.some((object) => object.id === props.selectedId)));
const selected = computed(() => props.objects.find((object) => object.id === props.selectedId));
const group = computed(() => {
  const opened = markers.value.find((marker) => marker.key === openGroup.value);
  const marker = opened ?? active.value;
  return marker && marker.objects.length > 1 ? marker : undefined;
});
const groupObjects = computed(() => group.value?.objects ?? []);
const groupPageSize = 5;
const { page: groupPage, count, start, end, pageCount, visible } = useListPage(groupObjects, groupPageSize);
watch([group, () => props.selectedId], () => {
  const index = groupObjects.value.findIndex((object) => object.id === props.selectedId);
  groupPage.value = index < 0 ? 1 : Math.floor(index / groupPageSize) + 1;
}, { immediate: true });

function markerLabel(marker: PlotMarker): string {
  const object = marker.objects[0];
  if (!object) return '';
  if (marker.objects.length === 1) return `${object.name}, ${coordinatesText(object)}`;
  if (marker.groupedArea) return `${marker.objects.length} nearby objects`;
  return `${marker.objects.length} objects at ${coordinatesText(object)}`;
}

function inspectMarker(marker: PlotMarker): void {
  if (props.disabled) return;
  if (marker.objects.length > 1) {
    openGroup.value = marker.key;
    return;
  }
  openGroup.value = null;
  const object = marker.objects[0];
  if (object) emit('select', object.id);
}

function axisNumber(value: number): string {
  return Math.abs(value) >= 1_000_000 ? value.toExponential(1) : String(value);
}

watch(() => props.selectedId, () => { openGroup.value = null; });
</script>

<template>
  <section class="card coordinate-card" :class="{ 'compact-plot': compact }" aria-label="Room object positions">
    <header class="section-header">
      <div>
        <h2>Object positions</h2>
        <p class="meta-text">{{ validObjects.length }} {{ validObjects.length === 1 ? 'object' : 'objects' }} plotted at saved coordinates</p>
      </div>
      <span class="map-mark" aria-hidden="true"><AppIcon name="room" /></span>
    </header>

    <div v-if="markers.length" class="plot">
      <span class="axis-name axis-x" aria-hidden="true">X</span>
      <span class="axis-name axis-y" aria-hidden="true">Y</span>
      <div class="plot-area">
        <span class="axis-tick x-start" aria-hidden="true">{{ axisNumber(bounds.minX) }}</span>
        <span class="axis-tick x-end" aria-hidden="true">{{ axisNumber(bounds.maxX) }}</span>
        <span class="axis-tick y-start" aria-hidden="true">{{ axisNumber(bounds.maxY) }}</span>
        <span class="axis-tick y-end" aria-hidden="true">{{ axisNumber(bounds.minY) }}</span>
        <button v-for="marker in markers" :key="marker.key" type="button" class="object-marker"
          :class="{ 'is-selected': active?.key === marker.key, 'is-group': marker.objects.length > 1 }"
          :style="{ left: marker.left * 100 + '%', top: marker.top * 100 + '%' }"
          :aria-pressed="marker.objects.length === 1 ? active?.key === marker.key : undefined"
          :aria-expanded="marker.objects.length > 1 ? group?.key === marker.key : undefined"
          :aria-label="markerLabel(marker)" :title="markerLabel(marker)" :disabled="disabled"
          @click="inspectMarker(marker)">
          <span v-if="marker.objects.length > 1" aria-hidden="true">{{ marker.objects.length }}</span>
          <AppIcon v-else-if="marker.objects[0]" :name="marker.objects[0].type" />
        </button>
      </div>
    </div>
    <div v-else class="plot empty-plot">
      <div class="empty-plot-message">
        <AppIcon name="room" />
        <p class="meta-text">No saved object positions in this room.</p>
      </div>
    </div>

    <p v-if="unavailable" class="warn-banner">{{ unavailable }} {{ unavailable === 1 ? 'object has' : 'objects have' }} unavailable coordinates.</p>

    <div v-if="selected || markers.length" class="position-detail">
      <div v-if="selected" class="plot-selection" role="status">
        <AppIcon :name="selected.type" />
        <div>
          <strong>{{ selected.name }}</strong>
          <p class="meta-text">{{ OBJECT_TYPE_LABELS[selected.type] }} · {{ coordinatesText(selected) }}</p>
        </div>
      </div>
      <p v-else-if="!group" class="meta-text">Select a marker to inspect the objects at that position.</p>
      <div v-if="group" class="position-group">
        <p class="meta-text">{{ markerLabel(group) }}</p>
        <ul class="position-objects">
          <li v-for="object in visible" :key="object.id">
            <button type="button" class="position-option" :aria-pressed="selectedId === object.id"
              :disabled="disabled" @click="emit('select', object.id)">
              <AppIcon :name="object.type" />
              <span><strong>{{ object.name }}</strong><small>{{ coordinatesText(object) }}</small></span>
            </button>
          </li>
        </ul>
        <ListPagination v-model="groupPage" label="Marker object pages"
          :total="count" :start="start" :end="end" :pages="pageCount" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.coordinate-card { min-width: 0; }
.coordinate-card .meta-text { margin-top: .25rem; }
.map-mark, .empty-plot-message {
  background: var(--surface);
  color: var(--accent-hover);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
}
.map-mark { width: 2.5rem; height: 2.5rem; display: grid; place-items: center; }
.plot {
  position: relative;
  height: clamp(18rem, 33vw, 30rem);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background-color: #f7f8fd;
  background-image: linear-gradient(#e6e8f4 1px, transparent 1px),
    linear-gradient(90deg, #e6e8f4 1px, transparent 1px);
  background-size: 24px 24px;
}
.compact-plot .plot { height: clamp(15rem, 28vw, 24rem); }
.plot-area {
  position: absolute;
  inset: 2.2rem 2rem 2.6rem 3.4rem;
  border-left: 1px solid var(--control-line);
  border-bottom: 1px solid var(--control-line);
}
.axis-tick, .axis-name {
  position: absolute;
  color: var(--muted);
  font: .67rem ui-monospace, Consolas, monospace;
}
.axis-x { bottom: .6rem; left: 50%; }
.axis-y { left: .45rem; top: 50%; }
.x-start { left: 0; top: calc(100% + 1.18rem); }
.x-end { right: 0; top: calc(100% + 1.18rem); }
.y-start { right: calc(100% + 1rem); top: -.4rem; }
.y-end { right: calc(100% + 1rem); bottom: -.4rem; }
.object-marker {
  position: absolute;
  transform: translate(-50%, -50%);
  min-width: 2.15rem;
  height: 2.15rem;
  padding: 0 .3rem;
  display: grid;
  place-items: center;
  border: 2px solid var(--accent);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--accent-hover);
  font-size: .78rem;
  font-weight: 700;
  box-shadow: 0 2px 6px #29206126;
}
.object-marker.is-group { border-radius: 999px; background: var(--accent-soft); }
.object-marker:hover, .object-marker:focus-visible { z-index: 2; background: var(--accent-soft); }
.object-marker.is-selected {
  z-index: 1;
  background: var(--accent);
  color: white;
  box-shadow: 0 0 0 3px #a89ffa;
}
.object-marker.is-selected:focus-visible { z-index: 2; outline-color: var(--ink); }
.empty-plot { display: grid; place-items: center; padding: 1rem; }
.empty-plot-message { padding: .75rem 1rem; text-align: center; }
.position-detail { padding-top: var(--space-3); }
.plot-selection { display: flex; gap: .65rem; align-items: center; overflow-wrap: anywhere; }
.plot-selection > .app-icon { color: var(--accent-hover); }
.position-group { margin-top: .65rem; }
.position-objects { list-style: none; margin: .35rem 0 0; padding: 0; display: grid; gap: .35rem; }
.position-option {
  display: flex;
  align-items: center;
  gap: .55rem;
  width: 100%;
  text-align: left;
  padding: .45rem .55rem;
  border: 1px solid var(--control-line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--ink);
  overflow-wrap: anywhere;
  font-size: .85rem;
}
.position-option small { display: block; color: var(--muted); }
.position-option:hover, .position-option[aria-pressed="true"] {
  background: var(--accent-soft);
  border-color: var(--accent);
}
</style>
