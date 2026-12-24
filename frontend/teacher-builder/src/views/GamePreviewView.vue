<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { challengesApi } from '../api/challenges';
import { ApiClientError } from '../api/client';
import { gamesApi } from '../api/games';
import { objectsApi } from '../api/objects';
import { roomsApi } from '../api/rooms';
import AppLayout from '../components/AppLayout.vue';
import BreadcrumbNav from '../components/BreadcrumbNav.vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import StatusBadge from '../components/StatusBadge.vue';
import type { ChallengeAuthor, Game, GameObject, Room } from '../types/api';

interface RoomPreview {
  room: Room;
  objects: GameObject[];
  challenges: ChallengeAuthor[];
}

const route = useRoute();
const gameId = computed(() => Number(route.params.gameId));

const game = ref<Game | null>(null);
const roomPreviews = ref<RoomPreview[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);

const showPublishConfirm = ref(false);
const publishing = ref(false);
const publishMessage = ref<string | null>(null);

const totalObjects = computed(() =>
  roomPreviews.value.reduce((sum, rp) => sum + rp.objects.length, 0),
);
const totalChallenges = computed(() =>
  roomPreviews.value.reduce((sum, rp) => sum + rp.challenges.length, 0),
);

async function loadPreview(): Promise<void> {
  loading.value = true;
  error.value = null;

  try {
    const [gameRes, roomsRes] = await Promise.all([
      gamesApi.get(gameId.value),
      roomsApi.list(gameId.value, 1),
    ]);
    game.value = gameRes.data;

    const details = await Promise.all(
      roomsRes.data.map(async (room) => {
        const [objRes, chRes] = await Promise.all([
          objectsApi.list(room.id, 1),
          challengesApi.list(room.id, 1),
        ]);
        return {
          room,
          objects: objRes.data,
          challenges: chRes.data,
        };
      }),
    );
    roomPreviews.value = details;
  } catch (err) {
    error.value = err instanceof ApiClientError ? err.message : 'Unable to load game preview.';
  } finally {
    loading.value = false;
  }
}

async function handlePublish(): Promise<void> {
  publishing.value = true;
  error.value = null;
  publishMessage.value = null;
  try {
    const res = await gamesApi.publish(gameId.value);
    game.value = res.data;
    publishMessage.value = 'Game published successfully.';
  } catch (err) {
    error.value = err instanceof ApiClientError ? err.message : 'Unable to publish game.';
  } finally {
    publishing.value = false;
    showPublishConfirm.value = false;
  }
}

onMounted(() => {
  void loadPreview();
});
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

    <p v-if="loading">Loading game structure preview...</p>
    <p v-else-if="error" role="alert" class="error-banner">{{ error }}</p>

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

        <div class="summary-row">
          <span><strong>Rooms:</strong> {{ roomPreviews.length }}</span>
          <span><strong>Objects:</strong> {{ totalObjects }}</span>
          <span><strong>Challenges:</strong> {{ totalChallenges }}</span>
        </div>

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
          <div>
            <h3>Challenges ({{ item.challenges.length }})</h3>
            <ul v-if="item.challenges.length > 0">
              <li v-for="ch in item.challenges" :key="ch.id">
                <strong>{{ ch.title }}</strong> (<code>{{ ch.type }}</code>)
                <div class="meta-text">
                  Public prompt: {{ ch.public_config.prompt ?? JSON.stringify(ch.public_config) }}
                </div>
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
        :busy="publishing"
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
