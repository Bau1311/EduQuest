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
  showPublishConfirm.value = false;
  publishMessage.value = publishError.value = null;
  void mutate('publish', ({ identity }) => gamesApi.publish(identity), ({ data: updated }, snapshot) => {
    data.value = { ...snapshot, game: updated };
    publishMessage.value = 'Game published successfully.';
  }, (error) => {
    publishError.value = requestMessage(error, 'Unable to publish game.');
  });
}
</script>

<template>
  <AppLayout>
    <BreadcrumbNav
      :items="[
        { label: 'Dashboard', to: '/' },
        ...(game ? [{ label: game.title, to: `/games/${game.id}` }] : []),
        { label: 'Structure Preview' },
      ]"
    />

    <p v-if="loading" role="status">Loading game structure preview...</p>
    <div v-else-if="loadError" class="error-banner">
      <p role="alert">{{ loadError }}</p>
      <button v-if="gameId !== null" type="button" class="btn-secondary" @click="reload">Retry</button>
    </div>

    <template v-else-if="game">
      <section class="card">
        <div class="section-header">
          <div class="title-wrap">
            <h1>{{ game.title }} — Structure Preview</h1>
            <StatusBadge :status="game.status" />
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
        </div>

        <p class="note">
          This is a structural content preview for authoring verification (gameplay, scoring, and answer evaluation run in the Phaser Game Client + Game Engines).
        </p>
        <p v-if="publishMessage" class="success-banner">{{ publishMessage }}</p>
        <p v-if="publishError" role="alert" class="error-banner">{{ publishError }}</p>
        <p v-if="pending === 'publish'" role="status">Publishing game…</p>

        <div class="summary-row">
          <span><strong>Rooms:</strong> {{ roomPreviews.length }}</span>
          <span><strong>Objects:</strong> {{ totalObjects }}</span>
        </div>
        <p class="note">Challenge previews are unavailable pending a response that protects existing answers.</p>

        <p v-if="roomPreviews.length === 0" class="warn-banner">
          This game has no rooms yet. Add at least one room before publishing.
        </p>
      </section>

      <section v-for="item in roomPreviews" :key="item.room.id" class="card">
        <h2>Room #{{ item.room.sort_order }}: {{ item.room.name }}</h2>
        <p v-if="item.room.description" class="meta-text">{{ item.room.description }}</p>

        <div class="preview-cols">
          <div>
            <h3>Objects ({{ item.objects.length }})</h3>
            <ul v-if="item.objects.length > 0">
              <li v-for="obj in item.objects" :key="obj.id">
                {{ obj.name }} (<code>{{ obj.type }}</code> at {{ obj.x }}, {{ obj.y }})
              </li>
            </ul>
            <p v-else class="meta-text">None</p>
          </div>
        </div>
      </section>

      <ConfirmDialog
        :open="showPublishConfirm"
        title="Publish Game"
        message="Publishing makes this game available to enrolled students and locks editing."
        confirm-label="Publish"
        :busy="pending === 'publish'"
        @confirm="handlePublish"
        @cancel="showPublishConfirm = false"
      />
    </template>
  </AppLayout>
</template>

<style scoped>
.card {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 1.25rem;
  margin-bottom: 1.25rem;
}
.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}
.title-wrap,
.actions-row,
.summary-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.summary-row {
  margin-top: 0.75rem;
}
.preview-cols {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 1rem;
  margin-top: 0.75rem;
}
.note,
.meta-text {
  color: #475569;
  font-size: 0.9rem;
}
.btn-primary {
  padding: 0.45rem 0.9rem;
  border: none;
  background: #2563eb;
  color: #fff;
  border-radius: 6px;
  cursor: pointer;
}
.btn-secondary {
  padding: 0.4rem 0.85rem;
  border: 1px solid #cbd5e1;
  background: #fff;
  color: #0f172a;
  text-decoration: none;
  border-radius: 6px;
}
.warn-banner {
  margin-top: 0.75rem;
  padding: 0.6rem;
  background: #fef3c7;
  color: #92400e;
  border-radius: 6px;
}
.error-banner {
  padding: 0.6rem;
  background: #fee2e2;
  color: #991b1b;
  border-radius: 6px;
}
.success-banner {
  padding: 0.6rem;
  background: #dcfce7;
  color: #166534;
  border-radius: 6px;
}
</style>
