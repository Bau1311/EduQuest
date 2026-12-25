<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ApiClientError } from '../api/client';
import { gamesApi } from '../api/games';
import { objectsApi } from '../api/objects';
import { roomsApi } from '../api/rooms';
import AppIcon from '../components/AppIcon.vue';
import AppLayout from '../components/AppLayout.vue';
import BreadcrumbNav from '../components/BreadcrumbNav.vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import StatusBadge from '../components/StatusBadge.vue';
import StructureRoomCard from '../components/StructureRoomCard.vue';
import { requestMessage, routeId, useResourceRequest } from '../composables/useResourceRequest';
import { vi } from '../i18n';
import type { GameObject, Room } from '../types/api';
import type { IncompleteChallengeInfo } from '../utils/challengePlaceholder';
import { verifyGamePublishReadiness } from '../utils/publishGuard';

type RoomPreview = { room: Room; objects: GameObject[]; error: null }
  | { room: Room; objects: null; error: string };

const route = useRoute();
const gameId = computed(() => routeId(route.params.gameId));
const showPublishConfirm = ref(false);
const publishMessage = ref<string | null>(null);
const publishError = ref<string | null>(null);
const incompleteChallenges = ref<IncompleteChallengeInfo[]>([]);
const expanded = reactive(new Set<number>());
const ROOM_READ_CONCURRENCY = 4;

async function loadRoomPreview(room: Room, signal: AbortSignal): Promise<RoomPreview> {
  try {
    const objects = await objectsApi.list(room.id, signal);
    if (objects.some((object) => object.room_id !== room.id)) throw new Error('Unexpected object room identity');
    return { room, objects, error: null };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof ApiClientError && (error.status === 401 || error.status === 403)) throw error;
    return { room, objects: null, error: requestMessage(error, vi.preview.roomLoadFailed) };
  }
}

const { data, loading, loadError, accessLost, pending, canMutate, reload, mutate } = useResourceRequest(gameId, {
  invalidMessage: vi.preview.invalidId,
  loadMessage: vi.preview.unableToLoad,
  async load(id, signal) {
    const [game, rooms] = await Promise.all([gamesApi.get(id, signal), roomsApi.list(id, signal)]);
    if (game.data.id !== id || rooms.some((room) => room.game_id !== id)) throw new Error('Unexpected game identity');
    const previews: RoomPreview[] = [];
    for (let start = 0; start < rooms.length; start += ROOM_READ_CONCURRENCY) {
      signal.throwIfAborted();
      const batch = rooms.slice(start, start + ROOM_READ_CONCURRENCY);
      previews.push(...await Promise.all(batch.map((room) => loadRoomPreview(room, signal))));
    }
    return { game: game.data, previews };
  },
  loaded(result, previous) {
    if (!previous && result.previews[0]) expanded.add(result.previews[0].room.id);
  },
  reset() {
    expanded.clear();
    showPublishConfirm.value = false;
    publishMessage.value = publishError.value = null;
    incompleteChallenges.value = [];
  },
});
const game = computed(() => accessLost.value ? undefined : data.value?.game);
const roomPreviews = computed(() => data.value?.previews ?? []);
const incompleteRooms = computed(() => roomPreviews.value.filter((item) => item.objects === null).length);
const totalObjects = computed(() => roomPreviews.value.reduce((sum, item) => sum + (item.objects?.length ?? 0), 0));

function setExpanded(roomId: number, open: boolean): void {
  if (open) expanded.add(roomId);
  else expanded.delete(roomId);
}

function handlePublish(): void {
  if (!canMutate.value || !showPublishConfirm.value || game.value?.status !== 'draft') return;
  publishMessage.value = publishError.value = null;
  incompleteChallenges.value = [];
  void mutate('publish', async ({ identity, data: snapshot }) => {
    const check = await verifyGamePublishReadiness(identity, undefined, snapshot.previews.map((p) => p.room));
    if (!check.allowed) {
      incompleteChallenges.value = check.incomplete;
      throw new ApiClientError(422, 'INCOMPLETE_CHALLENGES', check.message);
    }
    return gamesApi.publish(identity);
  }, ({ data: updated }, snapshot) => {
    data.value = { ...snapshot, game: updated };
    showPublishConfirm.value = false;
    publishMessage.value = vi.gameWorkspace.publishedSuccess;
  }, (error) => {
    showPublishConfirm.value = false;
    publishError.value = requestMessage(error, vi.gameWorkspace.unableToPublish);
  });
}
</script>

<template>
  <AppLayout>
    <BreadcrumbNav :items="[
      { label: vi.nav.games, to: '/games' },
      ...(game ? [{ label: game.title, to: `/games/${game.id}` }] : []),
      { label: vi.preview.title },
    ]" />

    <p v-if="loading" class="card empty-state" role="status">{{ vi.preview.loading }}</p>
    <div v-else-if="loadError" class="error-banner">
      <p role="alert">{{ loadError }}</p>
      <button v-if="gameId !== null" type="button" class="btn-secondary" @click="reload">{{ vi.common.retry }}</button>
    </div>

    <template v-else-if="game">
      <header class="page-header">
        <div>
          <div class="title-wrap">
            <h1>{{ game.title }} — {{ vi.preview.title }}</h1>
            <StatusBadge :status="game.status" />
          </div>
          <p>Kiểm tra thứ tự phòng và vị trí vật thể đã lưu trước khi xuất bản.</p>
        </div>
        <div class="actions-row">
          <RouterLink :to="{ name: 'game-workspace', params: { gameId: game.id } }" class="btn-secondary">
            {{ vi.preview.backToWorkspace }}
          </RouterLink>
          <button v-if="game.status === 'draft'" type="button" class="btn-primary" data-testid="preview-publish-btn"
            :disabled="!canMutate" @click="showPublishConfirm = true">{{ vi.gameWorkspace.publishBtn }}</button>
        </div>
      </header>

      <p v-if="publishMessage" role="status" class="success-banner">{{ publishMessage }}</p>
      <div v-if="publishError" role="alert" class="error-banner">
        <p>{{ publishError }}</p>
        <ul v-if="incompleteChallenges.length">
          <li v-for="item in incompleteChallenges" :key="item.challengeId">
            <strong>{{ item.roomName }}</strong> — {{ item.challengeTitle }}
            <RouterLink :to="`/games/${game.id}/rooms/${item.roomId}`" class="btn-link">Mở phòng →</RouterLink>
          </li>
        </ul>
      </div>
      <p v-if="pending === 'publish'" role="status">{{ vi.gameWorkspace.publishing }}</p>

      <div class="preview-summary">
        <section class="card" aria-label="Tóm tắt cấu trúc">
          <h2 class="section-header">Tóm tắt cấu trúc</h2>
          <div class="summary-row read-summary">
            <span><strong>Phòng:</strong> {{ roomPreviews.length }}</span>
            <span v-if="incompleteRooms === 0"><strong>Vật thể:</strong> {{ totalObjects }}</span>
            <span v-else><strong>Tổng số vật thể:</strong> chưa khả dụng</span>
          </div>
          <p v-if="incompleteRooms" class="warn-banner" role="status">
            {{ incompleteRooms }} phòng chưa tải đủ dữ liệu vật thể. Hãy tải lại các phòng bị lỗi để xác nhận tổng số.
          </p>
          <p class="note">Bạn có thể xem và chỉnh sửa chi tiết thử thách trực tiếp trong từng phòng.</p>
        </section>
        <aside class="card readiness-card" aria-label="Trạng thái xuất bản">
          <div class="title-wrap"><AppIcon name="lock" /><h2>{{ vi.preview.readinessHeading }}</h2></div>
          <p class="meta-text">{{ vi.preview.readinessNote }}</p>
        </aside>
      </div>

      <section aria-labelledby="room-sequence-heading">
        <h2 id="room-sequence-heading" class="sequence-heading">Thứ tự phòng</h2>
        <p v-if="!roomPreviews.length" class="card empty-state">{{ vi.preview.noRooms }}</p>
        <ol v-else class="preview-sequence">
          <li v-for="item in roomPreviews" :key="item.room.id">
            <StructureRoomCard :open="expanded.has(item.room.id)" :room="item.room" :objects="item.objects"
              :error="item.error" :busy="pending !== null"
              @update:open="setExpanded(item.room.id, $event)" @retry="reload" />
          </li>
        </ol>
      </section>

      <ConfirmDialog :open="showPublishConfirm" :title="vi.gameWorkspace.publishConfirmTitle"
        :message="vi.gameWorkspace.publishConfirmMessage"
        :confirm-label="vi.gameWorkspace.publishBtn" emphasis="primary" :busy="pending === 'publish'"
        @confirm="handlePublish" @cancel="showPublishConfirm = false" />
    </template>
  </AppLayout>
</template>

<style scoped>
.preview-summary { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(14rem, 1fr); gap: var(--space-3); }
.readiness-card .title-wrap { color: var(--accent-hover); }
.readiness-card p { margin-top: var(--space-2); }
.sequence-heading { margin: .4rem 0 var(--space-3); }
.preview-sequence { padding: 0; margin: 0; list-style: none; display: grid; gap: var(--space-2); }
@media (max-width: 850px) { .preview-summary { grid-template-columns: minmax(0, 1fr); gap: 0; } }
</style>
