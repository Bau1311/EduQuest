<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  filterObjectPresets,
  OBJECT_LIBRARY_CATEGORY_LABELS,
  OBJECT_LIBRARY_PRESETS,
  type ObjectLibraryCategory,
  type ObjectPreset,
} from '../catalog/objectLibrary';
import type { GameObjectType } from '../types/api';
import { OBJECT_TYPE_LABELS } from '../utils/objectPresentation';
import AppIcon from './AppIcon.vue';
import CatalogSearch from './CatalogSearch.vue';

const props = defineProps<{
  disabled?: boolean;
}>();

const emit = defineEmits<{
  addPreset: [preset: ObjectPreset];
  dragStartPreset: [preset: ObjectPreset, event: DragEvent];
}>();

const search = ref('');
const typeFilter = ref<GameObjectType | ''>('');
const categoryFilter = ref<ObjectLibraryCategory | ''>('');
const selectedPresetId = ref<string>(OBJECT_LIBRARY_PRESETS[0]?.id ?? '');

const filtered = computed(() =>
  filterObjectPresets(OBJECT_LIBRARY_PRESETS, search.value, typeFilter.value, categoryFilter.value),
);

const selectedPreset = computed(
  () => filtered.value.find((p) => p.id === selectedPresetId.value) ?? filtered.value[0] ?? null,
);

function clearFilters(): void {
  search.value = '';
  typeFilter.value = '';
  categoryFilter.value = '';
}

function handleDragStart(preset: ObjectPreset, event: DragEvent): void {
  if (props.disabled) return;
  emit('dragStartPreset', preset, event);
}
</script>

<template>
  <section class="card object-library" aria-label="Thư viện vật thể">
    <header class="library-header">
      <div>
        <h2>Thư viện vật thể</h2>
        <p class="meta-text">Kéo vật thể vào phòng hoặc bấm “Thêm” để đặt nhanh.</p>
      </div>
      <span class="library-count">{{ filtered.length }} mẫu</span>
    </header>

    <div class="library-filters">
      <CatalogSearch
        v-model="search"
        label="Tìm kiếm vật thể mẫu"
        placeholder="Tìm theo tên hoặc mô tả…"
      />
      <div class="filter-row">
        <select v-model="categoryFilter" aria-label="Lọc theo nhóm vật thể">
          <option value="">Tất cả nhóm</option>
          <option v-for="(label, key) in OBJECT_LIBRARY_CATEGORY_LABELS" :key="key" :value="key">
            {{ label }}
          </option>
        </select>
        <select v-model="typeFilter" aria-label="Lọc theo loại vật thể mẫu">
          <option value="">Tất cả loại</option>
          <option v-for="(label, key) in OBJECT_TYPE_LABELS" :key="key" :value="key">
            {{ label }}
          </option>
        </select>
      </div>
    </div>

    <div v-if="!filtered.length" class="empty-library">
      <p class="empty-state">Không tìm thấy vật thể mẫu phù hợp.</p>
      <button type="button" class="btn-secondary" @click="clearFilters">Xóa bộ lọc</button>
    </div>

    <ul v-else class="preset-grid" aria-label="Danh sách vật thể mẫu">
      <li
        v-for="preset in filtered"
        :key="preset.id"
        class="preset-card"
        :class="{ 'is-selected': selectedPreset?.id === preset.id }"
        :draggable="!disabled"
        @click="selectedPresetId = preset.id"
        @dragstart="handleDragStart(preset, $event)"
      >
        <div class="preset-main">
          <span class="preset-icon" aria-hidden="true"><AppIcon :name="preset.type" /></span>
          <div class="preset-info">
            <div class="preset-title-row">
              <strong>{{ preset.name }}</strong>
              <span class="preset-type">{{ OBJECT_TYPE_LABELS[preset.type] }}</span>
            </div>
            <p class="preset-desc">{{ preset.description }}</p>
          </div>
        </div>
        <button
          type="button"
          class="btn-secondary preset-add-btn"
          :disabled="disabled"
          :aria-label="`Thêm nhanh ${preset.name}`"
          @click.stop="emit('addPreset', preset)"
        >
          + Thêm
        </button>
      </li>
    </ul>

    <aside v-if="selectedPreset" class="preset-detail" aria-label="Thông tin vật thể mẫu đã chọn">
      <div class="preset-detail-head">
        <strong>{{ selectedPreset.name }}</strong>
        <span class="meta-text">{{ OBJECT_LIBRARY_CATEGORY_LABELS[selectedPreset.category] }}</span>
      </div>
      <p class="meta-text">{{ selectedPreset.challengeHint }}</p>
    </aside>
  </section>
</template>

<style scoped>
.object-library { padding: var(--space-3); margin-bottom: var(--space-2); }
.library-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: .5rem;
  margin-bottom: .6rem;
}
.library-header h2 { font-size: 1rem; margin: 0; }
.library-header .meta-text { margin-top: .15rem; }
.library-count {
  background: var(--accent-soft);
  color: var(--accent-hover);
  border-radius: 999px;
  font-size: .75rem;
  font-weight: 700;
  padding: .15rem .5rem;
  white-space: nowrap;
}
.library-filters { display: grid; gap: .45rem; margin-bottom: .65rem; }
.filter-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .45rem; }
.empty-library { display: flex; flex-direction: column; align-items: center; gap: .45rem; padding: .6rem 0; }

.preset-grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(14.5rem, 1fr));
  gap: .45rem;
  max-height: 13.5rem;
  overflow-y: auto;
}
.preset-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .45rem;
  padding: .45rem .55rem;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  cursor: grab;
}
.preset-card:hover { border-color: var(--accent); }
.preset-card.is-selected { border-color: var(--accent); background: var(--accent-soft); }
.preset-card:active { cursor: grabbing; }
.preset-main { display: flex; align-items: flex-start; gap: .45rem; min-width: 0; flex: 1 1 auto; }
.preset-icon {
  display: grid;
  place-items: center;
  width: 1.9rem;
  height: 1.9rem;
  border-radius: .4rem;
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--accent-hover);
  flex-shrink: 0;
}
.preset-info { min-width: 0; }
.preset-title-row { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem; }
.preset-title-row strong { font-size: .82rem; }
.preset-type {
  font-size: .68rem;
  padding: .05rem .35rem;
  border-radius: 999px;
  background: var(--surface);
  color: var(--muted);
  border: 1px solid var(--line);
}
.preset-desc {
  margin: .18rem 0 0;
  font-size: .74rem;
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.preset-add-btn { padding: .24rem .48rem; font-size: .75rem; flex-shrink: 0; }
.preset-detail {
  margin-top: .55rem;
  padding: .45rem .65rem;
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  border: 1px solid var(--line);
}
.preset-detail-head { display: flex; align-items: center; justify-content: space-between; gap: .5rem; font-size: .82rem; }
.preset-detail .meta-text { margin-top: .15rem; font-size: .76rem; }
</style>
