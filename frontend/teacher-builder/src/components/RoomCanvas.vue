<script setup lang="ts">
import { computed, ref } from 'vue';
import type { GameObject } from '../types/api';
import AppIcon from './AppIcon.vue';

type PositionedObject = Pick<GameObject, 'id' | 'name' | 'type' | 'x' | 'y'>;
interface Position {
  x: number;
  y: number;
  objects: PositionedObject[];
}

const props = defineProps<{ objects: readonly PositionedObject[] }>();
const selectedPosition = ref<string | null>(null);

const positions = computed(() => {
  const groups = new Map<string, Position>();
  for (const object of props.objects) {
    if (!Number.isFinite(object.x) || !Number.isFinite(object.y)) continue;
    const key = `${object.x}:${object.y}`;
    let position = groups.get(key);
    if (!position) {
      position = { x: object.x, y: object.y, objects: [] };
      groups.set(key, position);
    }
    position.objects.push(object);
  }
  return groups;
});

const bounds = computed(() => {
  let minX = 0;
  let minY = 0;
  let maxX = 0;
  let maxY = 0;
  for (const { x, y } of positions.value.values()) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX: maxX === minX ? minX + 1 : maxX, maxY: maxY === minY ? minY + 1 : maxY };
});
const selection = computed(() => selectedPosition.value === null
  ? undefined : positions.value.get(selectedPosition.value));

function markerStyle({ x, y }: Position): { left: string; top: string } {
  const { minX, maxX, minY, maxY } = bounds.value;
  return {
    left: `${100 * (x - minX) / (maxX - minX)}%`,
    top: `${100 * (y - minY) / (maxY - minY)}%`,
  };
}
</script>

<template>
  <section class="card coordinate-card" aria-label="Room object positions">
    <div class="section-header">
      <div>
        <h2>Object positions</h2>
        <p class="meta-text">Saved X and Y coordinates</p>
      </div>
      <span class="map-mark" aria-hidden="true"><AppIcon name="room" /></span>
    </div>
    <div v-if="positions.size" class="plot">
      <span class="axis-name axis-x" aria-hidden="true">X</span>
      <span class="axis-name axis-y" aria-hidden="true">Y</span>
      <div class="plot-area">
        <span class="axis-tick x-start" aria-hidden="true">{{ bounds.minX }}</span>
        <span class="axis-tick x-end" aria-hidden="true">{{ bounds.maxX }}</span>
        <span class="axis-tick y-start" aria-hidden="true">{{ bounds.minY }}</span>
        <span class="axis-tick y-end" aria-hidden="true">{{ bounds.maxY }}</span>
        <button v-for="[key, point] in positions" :key="key" type="button" class="object-marker"
          :style="markerStyle(point)" :aria-pressed="selection === point"
          :aria-label="point.objects.length === 1
            ? `${point.objects[0]?.name}, X ${point.x}, Y ${point.y}`
            : `${point.objects.length} objects, X ${point.x}, Y ${point.y}`"
          @click="selectedPosition = selection === point ? null : key">
          <span v-if="point.objects.length > 1">{{ point.objects.length }}</span>
          <span v-else class="marker-dot" aria-hidden="true"></span>
        </button>
      </div>
    </div>
    <div v-else class="plot empty-plot">
      <div class="empty-plot-message">
        <AppIcon name="room" />
        <p class="meta-text">No saved object positions in this room.</p>
      </div>
    </div>
    <div v-if="positions.size" class="position-detail" aria-live="polite">
      <template v-if="selection">
        <p class="meta-text">X {{ selection.x }} · Y {{ selection.y }}</p>
        <ul class="position-objects">
          <li v-for="object in selection.objects" :key="object.id">
            <strong>{{ object.name }}</strong> <span class="meta-text">{{ object.type }}</span>
          </li>
        </ul>
      </template>
      <p v-else class="meta-text">Select a marker to inspect the objects at that position.</p>
    </div>
  </section>
</template>

<style scoped>
.coordinate-card { padding: var(--space-3); }
.coordinate-card .meta-text { margin-top: .3rem; }
.map-mark, .empty-plot-message {
  background: var(--surface);
  color: var(--accent-hover);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
}
.map-mark { width: 2.3rem; height: 2.3rem; display: grid; place-items: center; }
.plot {
  position: relative;
  height: clamp(16rem, 34vw, 25rem);
  border: 1px solid #dbe0ee;
  border-radius: var(--radius-sm);
  background-color: #f1f3fa;
  background-image: linear-gradient(#dfe3f0 1px, transparent 1px),
    linear-gradient(90deg, #dfe3f0 1px, transparent 1px);
  background-size: 22px 22px;
}
.plot-area { position: absolute; inset: 2rem 2.1rem 2.5rem 2.75rem; border-left: 1px solid #aeb6cc; border-bottom: 1px solid #aeb6cc; }
.axis-tick, .axis-name {
  position: absolute;
  color: var(--muted);
  font: .7rem ui-monospace, Consolas, monospace;
}
.axis-x { bottom: .55rem; left: 50%; }
.axis-y { left: .55rem; top: 50%; }
.x-start { left: 0; top: 100%; padding-top: .35rem; }
.x-end { right: 0; top: 100%; padding-top: .35rem; }
.y-start { right: 100%; top: -1rem; padding-right: .35rem; }
.y-end { right: 100%; bottom: -.1rem; padding-right: .35rem; }
.object-marker {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 2rem;
  height: 2rem;
  display: grid;
  place-items: center;
  border: 2px solid white;
  border-radius: 50%;
  background: var(--accent);
  color: white;
  font-size: .78rem;
  font-weight: 700;
  box-shadow: 0 2px 8px #29206145;
}
.object-marker:hover, .object-marker:focus-visible, .object-marker[aria-pressed="true"] {
  z-index: 1;
  background: var(--accent-hover);
}
.object-marker[aria-pressed="true"] { box-shadow: 0 0 0 3px #a59aff; }
.marker-dot { width: .42rem; height: .42rem; border-radius: 50%; background: white; }
.empty-plot { display: grid; place-items: center; padding: 1rem; }
.empty-plot-message { padding: .75rem 1rem; text-align: center; }
.position-detail { padding-top: var(--space-2); }
.position-objects { padding-left: 1.2rem; margin: .25rem 0 0; overflow-wrap: anywhere; }
</style>
