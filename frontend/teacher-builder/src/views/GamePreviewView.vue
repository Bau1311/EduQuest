<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { gamesApi } from '../api/games';
import { objectsApi } from '../api/objects';
import { roomsApi } from '../api/rooms';
import AppLayout from '../components/AppLayout.vue';
import BreadcrumbNav from '../components/BreadcrumbNav.vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { requestMessage, routeId, useResourceRequest } from '../composables/useResourceRequest';
import type { GameObject, Room } from '../types/api';

interface RoomPreview {
  room: Room;
  objects: GameObject[];
}

const route = useRoute();
const gameId = computed(() => routeId(route.params.gameId));
const showPublishConfirm = ref(false);
const publishMessage = ref<string | null>(null);
const publishError = ref<string | null>(null);

const { data, loading, loadError, pending, canMutate, reload, mutate } = useResourceRequest(gameId, {
  invalidMessage: 'Invalid game ID.',
  loadMessage: 'Unable to load game preview.',
  async load(id, signal) {
    const [game, rooms] = await Promise.all([gamesApi.get(id, signal), roomsApi.list(id, signal)]);
    if (game.data.id !== id) throw new Error('Unexpected game identity');
    const previews: RoomPreview[] = [];
    for (const room of rooms) {
      previews.push({ room, objects: await objectsApi.list(room.id, signal) });
    }
    return { game: game.data, previews };
  },
  reset() {
    showPublishConfirm.value = false;
    publishMessage.value = publishError.value = null;
  },
});
const game = computed(() => data.value?.game);
const roomPreviews = computed(() => data.value?.previews ?? []);
const totalObjects = computed(() =>
  roomPreviews.value.reduce((sum, item) => sum + item.objects.length, 0),
);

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
    <BreadcrumbNav
      :items="[
        { label: 'Games', to: '/games' },
        ...(game ? [{ label: game.title, to: `/games/${game.id}` }] : []),
        { label: 'Structure Preview' },
      ]"
    />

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
          <p>Review the rooms and saved object positions in this game.</p>
        </div>
          <div class="actions-row">
            <RouterLink :to="`/games/${game.id}`" class="btn-secondary">
              Back to Workspace
            </RouterLink>
            <button
              v-if="game.status === 'draft'"
              type="button"
              class="btn-primary"
              data-testid="preview-publish-btn"
              :disabled="!canMutate"
              @click="showPublishConfirm = true"
            >
              Publish Game
            </button>
          </div>
      </header>
      <section class="card" aria-label="Structure summary">
        <p v-if="publishMessage" role="status" class="success-banner">{{ publishMessage }}</p>
        <p v-if="publishError" role="alert" class="error-banner">{{ publishError }}</p>
        <p v-if="pending === 'publish'" role="status">Publishing game…</p>

        <div class="summary-row read-summary">
          <span><strong>Rooms:</strong> {{ roomPreviews.length }}</span>
          <span><strong>Objects:</strong> {{ totalObjects }}</span>
        </div>
        <p class="note">Challenge previews are unavailable pending a response that protects existing answers.</p>

        <p v-if="roomPreviews.length === 0" class="empty-state">
          This game has no rooms to preview yet.
        </p>
      </section>

      <section v-for="item in roomPreviews" :key="item.room.id" class="card preview-room">
        <h2>Room #{{ item.room.sort_order }}: {{ item.room.name }}</h2>
        <p v-if="item.room.description" class="meta-text">{{ item.room.description }}</p>

        <h3 class="section-header">Objects ({{ item.objects.length }})</h3>
        <ul v-if="item.objects.length > 0" class="list-stack preview-object-list">
          <li v-for="obj in item.objects" :key="obj.id" class="item-row">
            <span>{{ obj.name }}</span>
            <span class="meta-text">{{ obj.type }} · X {{ obj.x }} · Y {{ obj.y }}</span>
          </li>
        </ul>
        <p v-else class="meta-text">No objects in this room yet.</p>
      </section>

      <ConfirmDialog
        :open="showPublishConfirm"
        title="Publish Game"
        message="Publishing makes this game available to enrolled students and locks editing."
        confirm-label="Publish"
        emphasis="primary"
        :busy="pending === 'publish'"
        @confirm="handlePublish"
        @cancel="showPublishConfirm = false"
      />
    </template>
  </AppLayout>
</template>
