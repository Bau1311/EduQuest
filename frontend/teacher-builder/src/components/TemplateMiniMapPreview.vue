<script setup lang="ts">
import { computed } from 'vue';
import type { GameObjectType } from '../types/api';

interface PreviewObject {
  readonly key: string;
  readonly type: GameObjectType;
  readonly name: string;
  readonly x: number;
  readonly y: number;
}

interface PreviewRoom {
  readonly key: string;
  readonly name: string;
  readonly layout?: Record<string, unknown>;
  readonly objects: readonly PreviewObject[];
}

const props = withDefaults(
  defineProps<{
    rooms: readonly PreviewRoom[];
    compact?: boolean;
  }>(),
  { compact: false },
);

const TYPE_COLORS: Record<GameObjectType, string> = {
  door: '#d97706',
  chest: '#ca8a04',
  key: '#eab308',
  note: '#fde047',
  book: '#38bdf8',
  switch: '#06b6d4',
  npc: '#22c55e',
  terminal: '#818cf8',
  prop: '#64748b',
};

const normalizedRooms = computed(() =>
  props.rooms.map((room) => {
    const w = typeof room.layout?.width === 'number' ? room.layout.width : 960;
    const h = typeof room.layout?.height === 'number' ? room.layout.height : 540;
    const sx = typeof room.layout?.spawn_x === 'number' ? room.layout.spawn_x : 96;
    const sy = typeof room.layout?.spawn_y === 'number' ? room.layout.spawn_y : 270;
    return { ...room, width: w, height: h, spawnX: sx, spawnY: sy };
  }),
);
</script>

<template>
  <div class="mini-map-strip" :class="{ 'is-compact': compact }" data-testid="template-minimap-preview">
    <div v-for="room in normalizedRooms" :key="room.key" class="mini-room">
      <svg
        :viewBox="`0 0 ${room.width} ${room.height}`"
        class="mini-svg"
        role="img"
        :aria-label="`Minh họa phòng ${room.name}`"
      >
        <rect x="0" y="0" :width="room.width" :height="room.height" fill="#0f172a" rx="18" />
        <rect
          x="10"
          y="10"
          :width="room.width - 20"
          :height="room.height - 20"
          fill="none"
          stroke="#334155"
          stroke-width="8"
          rx="12"
        />
        <!-- Spawn marker -->
        <circle :cx="room.spawnX" :cy="room.spawnY" r="22" fill="#22c55e" opacity="0.28" />
        <circle :cx="room.spawnX" :cy="room.spawnY" r="11" fill="#4ade80" stroke="#0f172a" stroke-width="3" />
        <!-- Objects -->
        <g v-for="obj in room.objects" :key="obj.key">
          <rect
            :x="obj.x - 18"
            :y="obj.y - 18"
            width="36"
            height="36"
            rx="8"
            :fill="TYPE_COLORS[obj.type] ?? '#94a3b8'"
            stroke="#0f172a"
            stroke-width="4"
          />
          <text
            v-if="!compact"
            :x="obj.x"
            :y="obj.y - 26"
            text-anchor="middle"
            fill="#e2e8f0"
            font-size="24"
            font-family="system-ui, sans-serif"
          >
            {{ obj.name.slice(0, 14) }}
          </text>
        </g>
      </svg>
      <span v-if="!compact" class="mini-room-caption">{{ room.name }}</span>
    </div>
  </div>
</template>

<style scoped>
.mini-map-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.5rem;
}
.mini-map-strip.is-compact {
  grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  gap: 0.35rem;
}
.mini-room {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}
.mini-svg {
  width: 100%;
  height: auto;
  display: block;
  border-radius: 6px;
  border: 1px solid #334155;
}
.mini-room-caption {
  font-size: 0.78rem;
  color: var(--text-muted);
  text-align: center;
}
</style>
