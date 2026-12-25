<script setup lang="ts">
import { computed } from 'vue';
import { MAP_DIFFICULTY_LABELS, MAP_THEME_LABELS, cloneMapTemplate } from '../catalog/mapTemplates';
import { vi } from '../i18n';
import type { MapConnectionConditionType, MapTemplate } from '../types/mapTemplate';
import { validateMapTemplate } from '../utils/mapConnectivityValidator';
import { OBJECT_TYPE_LABELS } from '../utils/objectPresentation';
import AppIcon from './AppIcon.vue';
import TemplateMiniMapPreview from './TemplateMiniMapPreview.vue';

const props = defineProps<{
  template: MapTemplate;
  isSelected?: boolean;
}>();

const emit = defineEmits<{
  back: [];
  select: [template: MapTemplate];
}>();

const validation = computed(() => validateMapTemplate(props.template));
const allIssues = computed(() => [
  ...validation.value.errors,
  ...validation.value.warnings,
  ...validation.value.unverifiable,
]);

const totalChallenges = computed(() =>
  props.template.rooms.reduce((sum, room) => sum + room.challenges.length, 0),
);

const orderedRooms = computed(() =>
  [...props.template.rooms].sort((a, b) => a.sortOrder - b.sortOrder),
);

function roomName(roomKey: string): string {
  return props.template.rooms.find((r) => r.key === roomKey)?.name ?? roomKey;
}

function objectName(roomKey: string, objectKey: string): string {
  const room = props.template.rooms.find((r) => r.key === roomKey);
  return room?.objects.find((o) => o.key === objectKey)?.name ?? objectKey;
}

function conditionLabel(conditionType: MapConnectionConditionType, requiredKey?: string): string {
  if (conditionType === 'previous_room_cleared') return 'Hoàn thành phòng trước';
  if (conditionType === 'item_key') {
    return requiredKey ? `Cần vật phẩm (${requiredKey})` : 'Cần vật phẩm mở khóa';
  }
  return 'Mở tự do';
}

function handleSelect(): void {
  emit('select', cloneMapTemplate(props.template));
}
</script>

<template>
  <section class="card preview-panel" data-testid="map-preview-panel">
    <header class="preview-header">
      <div>
        <div class="title-wrap">
          <h2>{{ template.name }}</h2>
          <span class="badge">{{ MAP_THEME_LABELS[template.theme] }}</span>
          <span class="badge">{{ MAP_DIFFICULTY_LABELS[template.difficulty] }}</span>
        </div>
        <p class="description">{{ template.description }}</p>
      </div>
      <div class="actions-row">
        <button type="button" class="btn-secondary" data-testid="map-preview-back" @click="emit('back')">
          Quay lại danh sách
        </button>
        <button type="button" class="btn-primary" data-testid="map-preview-select" @click="handleSelect">
          {{ isSelected ? 'Đã chọn bản đồ này' : 'Chọn bản đồ này' }}
        </button>
      </div>
    </header>

    <div class="summary-grid" aria-label="Thông tin tổng quan bản đồ">
      <div class="stat-box">
        <span class="stat-label">Thời lượng dự kiến</span>
        <strong>{{ template.estimatedMinutes }} phút</strong>
      </div>
      <div class="stat-box">
        <span class="stat-label">Số phòng</span>
        <strong>{{ template.rooms.length }} phòng</strong>
      </div>
      <div class="stat-box">
        <span class="stat-label">Số thử thách</span>
        <strong>{{ totalChallenges }} thử thách</strong>
      </div>
      <div class="stat-box">
        <span class="stat-label">Phiên bản mẫu</span>
        <strong>v{{ template.version }}</strong>
      </div>
    </div>

    <section class="section-block" aria-label="Kiểm tra hợp lệ bản đồ">
      <h3>Kiểm tra cấu trúc & đường đi</h3>
      <p
        v-if="validation.valid && allIssues.length === 0"
        class="success-banner"
        role="status"
        data-testid="map-validation-status"
      >
        Hợp lệ: Bản đồ đạt chuẩn liên thông tuyến tính và không có lỗi cấu trúc.
      </p>
      <div v-else class="validation-list" data-testid="map-validation-status">
        <p :class="validation.valid ? 'warn-banner' : 'error-banner'" role="status">
          {{ validation.valid ? 'Hợp lệ kèm cảnh báo' : 'Không hợp lệ' }}:
          {{ validation.summary.errorCount }} lỗi,
          {{ validation.summary.warningCount }} cảnh báo,
          {{ validation.summary.unverifiableCount }} chưa thể xác minh.
        </p>
        <ul class="issue-items">
          <li v-for="(issue, idx) in allIssues" :key="`${issue.code}-${idx}`" :class="`severity-${issue.severity.toLowerCase()}`">
            <strong>[{{ issue.severity }}]</strong> {{ issue.message }}
          </li>
        </ul>
      </div>
    </section>

    <section class="section-block" aria-label="Sơ đồ minh họa 2D">
      <h3>Minh họa bố cục các phòng</h3>
      <TemplateMiniMapPreview :rooms="orderedRooms" />
    </section>

    <section class="section-block" aria-label="Tiến trình kết nối phòng">
      <h3>Sơ đồ tiến trình tuyến tính</h3>
      <p class="meta-text">
        Thể hiện thứ tự mở khóa qua phòng trong Runtime (Room đầu: <strong>{{ roomName(template.startRoomKey) }}</strong>
        → Room cuối: <strong>{{ roomName(template.endRoomKey) }}</strong>).
      </p>
      <ol class="connection-flow" data-testid="map-connections-list">
        <li v-for="(conn, idx) in template.connections" :key="`${conn.fromRoomKey}-${conn.toRoomKey}-${idx}`" class="connection-step">
          <span class="room-node">{{ roomName(conn.fromRoomKey) }}</span>
          <span class="conn-arrow">
            <AppIcon name="arrow" />
            <small>
              Qua {{ objectName(conn.fromRoomKey, conn.viaObjectKey) }} ·
              {{ conditionLabel(conn.conditionType, conn.requiredKey) }}
            </small>
          </span>
          <span class="room-node">{{ roomName(conn.toRoomKey) }}</span>
        </li>
      </ol>
    </section>

    <section class="section-block" aria-label="Chi tiết từng phòng">
      <h3>Cấu trúc các phòng</h3>
      <div class="room-cards">
        <article v-for="room in orderedRooms" :key="room.key" class="room-detail-card" data-testid="map-preview-room">
          <header class="room-detail-header">
            <div>
              <h4>#{{ room.sortOrder }} {{ room.name }}</h4>
              <p>{{ room.description }}</p>
            </div>
            <div class="room-meta">
              <span>Kích thước: {{ room.layout.width }} × {{ room.layout.height }}</span>
              <span>Điểm xuất phát: ({{ room.layout.spawn_x }}, {{ room.layout.spawn_y }})</span>
            </div>
          </header>

          <div class="room-columns">
            <div>
              <h5>Vật thể ({{ room.objects.length }})</h5>
              <ul class="detail-list">
                <li v-for="obj in room.objects" :key="obj.key">
                  <AppIcon :name="obj.type" />
                  <span><strong>{{ obj.name }}</strong> ({{ OBJECT_TYPE_LABELS[obj.type] ?? obj.type }})</span>
                </li>
              </ul>
            </div>
            <div>
              <h5>Vị trí thử thách ({{ room.challenges.length }})</h5>
              <ul class="detail-list">
                <li v-for="ch in room.challenges" :key="ch.key" class="challenge-slot-item">
                  <strong>{{ ch.defaultTitle }}</strong>
                  <span class="slot-meta">
                    {{ vi.challengeEditor.types[ch.type] ?? ch.type }}
                    <template v-if="ch.linkedObjectKey">
                      · Gắn với {{ objectName(room.key, ch.linkedObjectKey) }}
                    </template>
                  </span>
                  <p class="slot-desc">{{ ch.description }}</p>
                </li>
              </ul>
            </div>
          </div>
        </article>
      </div>
    </section>
  </section>
</template>

<style scoped>
.preview-panel { display: grid; gap: var(--space-4); }
.preview-header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--space-3); align-items: flex-start; }
.title-wrap { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
.description { margin-top: var(--space-2); color: var(--text-muted); }
.badge { padding: .2rem .55rem; border-radius: 999px; background: var(--bg-subtle, #f1f5f9); font-size: .82rem; font-weight: 600; }
.summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--space-3); }
.stat-box { padding: var(--space-3); border: 1px solid var(--border); border-radius: var(--radius); display: grid; gap: .25rem; }
.stat-label { font-size: .82rem; color: var(--text-muted); }
.section-block { display: grid; gap: var(--space-2); }
.connection-flow { list-style: none; padding: 0; margin: 0; display: grid; gap: var(--space-2); }
.connection-step { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-3); border: 1px solid var(--border); border-radius: var(--radius); }
.room-node { font-weight: 600; }
.conn-arrow { display: inline-flex; align-items: center; gap: .4rem; color: var(--text-muted); }
.room-cards { display: grid; gap: var(--space-3); }
.room-detail-card { border: 1px solid var(--border); border-radius: var(--radius); padding: var(--space-3); display: grid; gap: var(--space-3); }
.room-detail-header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--space-2); }
.room-meta { display: flex; flex-wrap: wrap; gap: var(--space-3); font-size: .85rem; color: var(--text-muted); }
.room-columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--space-3); }
.detail-list { list-style: none; padding: 0; margin: var(--space-2) 0 0; display: grid; gap: .5rem; }
.detail-list li { display: flex; align-items: flex-start; gap: .45rem; }
.challenge-slot-item { flex-direction: column; padding: .5rem; background: var(--bg-subtle, #f8fafc); border-radius: var(--radius); }
.slot-meta { font-size: .82rem; color: var(--text-muted); }
.slot-desc { margin: 0; font-size: .88rem; }
.issue-items { margin: var(--space-2) 0 0; padding-left: 1.25rem; display: grid; gap: .25rem; }
</style>
