<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { challengesApi } from '../api/challenges';
import { ApiClientError } from '../api/client';
import { gamesApi } from '../api/games';
import { objectsApi } from '../api/objects';
import { roomsApi } from '../api/rooms';
import AppLayout from '../components/AppLayout.vue';
import BreadcrumbNav from '../components/BreadcrumbNav.vue';
import ChallengeEditorPanel from '../components/ChallengeEditorPanel.vue';
import GameObjectEditorPanel from '../components/GameObjectEditorPanel.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { useUnsavedGuard } from '../composables/useUnsavedGuard';
import type { ChallengeAuthor, Game, GameObject, Room } from '../types/api';
import { validateJsonConfigText } from '../utils/jsonValidation';

const route = useRoute();
const gameId = computed(() => Number(route.params.gameId));
const roomId = computed(() => Number(route.params.roomId));

const game = ref<Game | null>(null);
const room = ref<Room | null>(null);
const objects = ref<GameObject[]>([]);
const challenges = ref<ChallengeAuthor[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);

const editForm = reactive({ name: '', description: '', layoutText: '{}' });
const isDraft = computed(() => game.value?.status === 'draft');
const isDirty = computed(
  () =>
    room.value !== null &&
    (editForm.name !== room.value.name ||
      editForm.description !== (room.value.description ?? '') ||
      editForm.layoutText !== JSON.stringify(room.value.layout ?? {}, null, 2)),
);
useUnsavedGuard(isDirty);

const savingRoom = ref(false);
const saveMessage = ref<string | null>(null);
const saveError = ref<string | null>(null);

async function loadRoomData(): Promise<void> {
  loading.value = true;
  loadError.value = null;

  try {
    const [gameRes, roomRes, objectsRes, challengesRes] = await Promise.all([
      gamesApi.get(gameId.value),
      roomsApi.get(gameId.value, roomId.value),
      objectsApi.list(roomId.value, 1),
      challengesApi.list(roomId.value, 1),
    ]);
    game.value = gameRes.data;
    room.value = roomRes.data;
    editForm.name = roomRes.data.name;
    editForm.description = roomRes.data.description ?? '';
    editForm.layoutText = JSON.stringify(roomRes.data.layout ?? {}, null, 2);
    objects.value = objectsRes.data;
    challenges.value = challengesRes.data;
  } catch (err) {
    loadError.value = err instanceof ApiClientError ? err.message : 'Unable to load room.';
  } finally {
    loading.value = false;
  }
}

async function handleSaveRoom(): Promise<void> {
  saveError.value = null;
  saveMessage.value = null;

  const layoutCheck = validateJsonConfigText(editForm.layoutText, true);
  if (!layoutCheck.valid) {
    saveError.value = layoutCheck.error;
    return;
  }

  savingRoom.value = true;
  try {
    const res = await roomsApi.update(gameId.value, roomId.value, {
      name: editForm.name.trim(),
      description: editForm.description.trim() || null,
      layout: layoutCheck.parsed,
    });
    room.value = res.data;
    editForm.name = res.data.name;
    editForm.description = res.data.description ?? '';
    editForm.layoutText = JSON.stringify(res.data.layout ?? {}, null, 2);
    saveMessage.value = 'Room saved.';
  } catch (err) {
    saveError.value = err instanceof ApiClientError ? err.message : 'Unable to save room.';
  } finally {
    savingRoom.value = false;
  }
}

onMounted(() => {
  void loadRoomData();
});
</script>

<template>
  <AppLayout>
    <BreadcrumbNav
      :items="[
        { label: 'Dashboard', to: '/' },
        ...(game
          ? [
              { label: `Course #${game.course_id}`, to: `/courses/${game.course_id}` },
              { label: game.title, to: `/games/${game.id}` },
            ]
          : []),
        { label: room ? room.name : 'Room Editor' },
      ]"
    />

    <p v-if="loading">Loading room editor...</p>
    <p v-else-if="loadError" role="alert" class="error-banner">{{ loadError }}</p>

    <template v-else-if="game && room">
      <section class="card">
        <div class="section-header">
          <h1>{{ room.name }}</h1>
          <StatusBadge :status="game.status" />
        </div>

        <p v-if="saveMessage" class="success-banner">{{ saveMessage }}</p>
        <p v-if="saveError" role="alert" class="error-banner">{{ saveError }}</p>

        <form @submit.prevent="handleSaveRoom">
          <label class="field">
            <span>Room Name</span>
            <input v-model="editForm.name" type="text" :disabled="!isDraft" />
          </label>
          <label class="field">
            <span>Description</span>
            <textarea v-model="editForm.description" rows="2" :disabled="!isDraft" />
          </label>
          <label class="field">
            <span>Layout JSON</span>
            <textarea v-model="editForm.layoutText" rows="3" class="mono" :disabled="!isDraft" />
          </label>
          <button
            v-if="isDraft"
            type="submit"
            class="btn-primary"
            :disabled="savingRoom || !isDirty"
          >
            {{ savingRoom ? 'Saving...' : 'Save Room' }}
          </button>
        </form>
      </section>

      <GameObjectEditorPanel
        :room-id="room.id"
        :objects="objects"
        :is-draft="isDraft"
        @update:objects="objects = $event"
      />

      <ChallengeEditorPanel
        :room-id="room.id"
        :objects="objects"
        :challenges="challenges"
        :is-draft="isDraft"
        @update:challenges="challenges = $event"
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
  margin-bottom: 1rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-bottom: 0.85rem;
}
.field input,
.field textarea {
  padding: 0.45rem 0.65rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}
.mono {
  font-family: ui-monospace, monospace;
  font-size: 0.85rem;
}
.btn-primary {
  padding: 0.45rem 0.9rem;
  border: none;
  background: #2563eb;
  color: #fff;
  border-radius: 6px;
  cursor: pointer;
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
