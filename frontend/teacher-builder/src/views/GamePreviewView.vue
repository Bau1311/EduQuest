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
import type { GameObject, Room } from '../types/api';

type RoomPreview = { room: Room; objects: GameObject[]; error: null }
  | { room: Room; objects: null; error: string };

const route = useRoute();
const gameId = computed(() => routeId(route.params.gameId));
const showPublishConfirm = ref(false);
const publishMessage = ref<string | null>(null);
const publishError = ref<string | null>(null);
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
    return { room, objects: null, error: requestMessage(error, 'Unable to load all objects in this room.') };
  }
}

const { data, loading, loadError, accessLost, pending, canMutate, reload, mutate } = useResourceRequest(gameId, {
  invalidMessage: 'Invalid game ID.',
  loadMessage: 'Unable to load game preview.',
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
  void mutate('publish', ({ identity }) => gamesApi.publish(identity), ({ data: updated }, snapshot) => {
    data.value = { ...snapshot, game: updated };
    showPublishConfirm.value = false;
    publishMessage.value = 'Game published successfully.';
  }, (error) => {
    showPublishConfirm.value = false;
    publishError.value = requestMessage(error, 'Unable to publish game.');
  });
}
</script>

<template>
  <AppLayout>
    <BreadcrumbNav :items="[
      { label: 'Games', to: '/games' },
      ...(game ? [{ label: game.title, to: `/games/${game.id}` }] : []),
      { label: 'Structure Preview' },
    ]" />

    <p v-if="loading" class="card empty-state" role="status">Loading game structure preview…</p>
    <div v-else-if="loadError" class="error-banner">
      <p role="alert">{{ loadError }}</p>
      <button v-if="gameId !== null" type="button" class="btn-secondary" @click="reload">Retry</button>
    </div>

    <template v-else-if="game">
      <header class="page-header">
        <div>
          <div class="title-wrap">
            <h1>{{ game.title }} — Structure Preview</h1>
            <StatusBadge :status="game.status" />
          </div>
          <p>Review the room sequence and saved object positions before publishing.</p>
        </div>
        <div class="actions-row">
          <RouterLink :to="{ name: 'game-workspace', params: { gameId: game.id } }" class="btn-secondary">
            Back to game workspace
          </RouterLink>
          <button v-if="game.status === 'draft'" type="button" class="btn-primary" data-testid="preview-publish-btn"
            :disabled="!canMutate" @click="showPublishConfirm = true">Publish game</button>
        </div>
      </header>

      <p v-if="publishMessage" role="status" class="success-banner">{{ publishMessage }}</p>
      <p v-if="publishError" role="alert" class="error-banner">{{ publishError }}</p>
      <p v-if="pending === 'publish'" role="status">Publishing game…</p>

      <div class="preview-summary">
        <section class="card" aria-label="Structure summary">
          <h2 class="section-header">Structure summary</h2>
          <div class="summary-row read-summary">
            <span><strong>Rooms:</strong> {{ roomPreviews.length }}</span>
            <span v-if="incompleteRooms === 0"><strong>Objects:</strong> {{ totalObjects }}</span>
            <span v-else><strong>Object total:</strong> unavailable</span>
          </div>
          <p v-if="incompleteRooms" class="warn-banner" role="status">
            {{ incompleteRooms }} {{ incompleteRooms === 1 ? 'room has' : 'rooms have' }} incomplete object data.
            Reload the affected room previews to confirm the total.
          </p>
          <p class="note">Challenge previews are unavailable until safe author data is available.</p>
        </section>
        <aside class="card readiness-card" aria-label="Publish readiness">
          <div class="title-wrap"><AppIcon name="lock" /><h2>Publish readiness</h2></div>
          <p class="meta-text">Server readiness checks are unavailable. The server determines the result when you publish.</p>
        </aside>
      </div>

      <section aria-labelledby="room-sequence-heading">
        <h2 id="room-sequence-heading" class="sequence-heading">Room sequence</h2>
        <p v-if="!roomPreviews.length" class="card empty-state">This game has no rooms to preview yet.</p>
        <ol v-else class="preview-sequence">
          <li v-for="item in roomPreviews" :key="item.room.id">
            <StructureRoomCard :open="expanded.has(item.room.id)" :room="item.room" :objects="item.objects"
              :error="item.error" :busy="pending !== null"
              @update:open="setExpanded(item.room.id, $event)" @retry="reload" />
          </li>
        </ol>
      </section>

      <ConfirmDialog :open="showPublishConfirm" title="Publish game"
        message="Publishing makes this game available to enrolled students and locks editing."
        confirm-label="Publish" emphasis="primary" :busy="pending === 'publish'"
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
