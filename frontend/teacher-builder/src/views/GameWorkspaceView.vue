<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ApiClientError } from '../api/client';
import { gamesApi } from '../api/games';
import { roomsApi } from '../api/rooms';
import AppLayout from '../components/AppLayout.vue';
import BreadcrumbNav from '../components/BreadcrumbNav.vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { useUnsavedGuard } from '../composables/useUnsavedGuard';
import type { Game, Room } from '../types/api';

const route = useRoute();
const gameId = computed(() => Number(route.params.gameId));

const game = ref<Game | null>(null);
const rooms = ref<Room[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);

const editForm = reactive({ title: '', description: '' });
const isDraft = computed(() => game.value?.status === 'draft');
const isDirty = computed(
  () =>
    game.value !== null &&
    (editForm.title !== game.value.title ||
      editForm.description !== (game.value.description ?? '')),
);
useUnsavedGuard(isDirty);

const saving = ref(false);
const saveMessage = ref<string | null>(null);
const saveError = ref<string | null>(null);

const confirmAction = ref<'publish' | 'archive' | null>(null);
const lifecycleBusy = ref(false);

const newRoomName = ref('');
const newRoomDescription = ref('');
const creatingRoom = ref(false);
const roomError = ref<string | null>(null);

async function loadGameWorkspace(): Promise<void> {
  loading.value = true;
  loadError.value = null;

  try {
    const [gameRes, roomsRes] = await Promise.all([
      gamesApi.get(gameId.value),
      roomsApi.list(gameId.value, 1),
    ]);
    game.value = gameRes.data;
    editForm.title = gameRes.data.title;
    editForm.description = gameRes.data.description ?? '';
    rooms.value = roomsRes.data;
  } catch (err) {
    loadError.value =
      err instanceof ApiClientError ? err.message : 'Unable to load game workspace.';
  } finally {
    loading.value = false;
  }
}

async function handleSaveGame(): Promise<void> {
  saveError.value = null;
  saveMessage.value = null;
  saving.value = true;

  try {
    const res = await gamesApi.update(gameId.value, {
      title: editForm.title.trim(),
      description: editForm.description.trim() || null,
    });
    game.value = res.data;
    editForm.title = res.data.title;
    editForm.description = res.data.description ?? '';
    saveMessage.value = 'Game saved.';
  } catch (err) {
    saveError.value = err instanceof ApiClientError ? err.message : 'Unable to save game.';
  } finally {
    saving.value = false;
  }
}

async function executeLifecycleAction(): Promise<void> {
  if (!confirmAction.value) {
    return;
  }
  lifecycleBusy.value = true;
  saveError.value = null;
  saveMessage.value = null;

  try {
    const res =
      confirmAction.value === 'publish'
        ? await gamesApi.publish(gameId.value)
        : await gamesApi.archive(gameId.value);
    game.value = res.data;
    saveMessage.value =
      confirmAction.value === 'publish' ? 'Game published.' : 'Game archived.';
  } catch (err) {
    saveError.value =
      err instanceof ApiClientError ? err.message : 'Lifecycle transition failed.';
  } finally {
    lifecycleBusy.value = false;
    confirmAction.value = null;
  }
}

async function handleCreateRoom(): Promise<void> {
  roomError.value = null;
  if (!newRoomName.value.trim()) {
    roomError.value = 'Room name is required.';
    return;
  }

  creatingRoom.value = true;
  try {
    const res = await roomsApi.create(gameId.value, {
      name: newRoomName.value.trim(),
      description: newRoomDescription.value.trim() || null,
    });
    rooms.value = [...rooms.value, res.data];
    newRoomName.value = '';
    newRoomDescription.value = '';
  } catch (err) {
    roomError.value = err instanceof ApiClientError ? err.message : 'Unable to create room.';
  } finally {
    creatingRoom.value = false;
  }
}

async function handleMoveRoom(index: number, direction: -1 | 1): Promise<void> {
  const targetIndex = index + direction;
  if (targetIndex < 0 || targetIndex >= rooms.value.length) {
    return;
  }
  const reordered = [...rooms.value];
  const [moved] = reordered.splice(index, 1);
  if (!moved) {
    return;
  }
  reordered.splice(targetIndex, 0, moved);
  roomError.value = null;

  try {
    const res = await roomsApi.reorder(
      gameId.value,
      reordered.map((r) => r.id),
    );
    rooms.value = res.data;
  } catch (err) {
    roomError.value = err instanceof ApiClientError ? err.message : 'Failed to reorder rooms.';
  }
}

async function handleDeleteRoom(roomId: number): Promise<void> {
  roomError.value = null;
  try {
    await roomsApi.remove(gameId.value, roomId);
    rooms.value = rooms.value.filter((r) => r.id !== roomId);
  } catch (err) {
    roomError.value = err instanceof ApiClientError ? err.message : 'Failed to delete room.';
  }
}

onMounted(() => {
  void loadGameWorkspace();
});
</script>

<template>
  <AppLayout>
    <BreadcrumbNav
      :items="[
        { label: 'Dashboard', to: '/' },
        ...(game ? [{ label: `Course #${game.course_id}`, to: `/courses/${game.course_id}` }] : []),
        { label: game ? game.title : 'Game Workspace' },
      ]"
    />

    <p v-if="loading">Loading game workspace...</p>
    <p v-else-if="loadError" role="alert" class="error-banner">{{ loadError }}</p>

    <template v-else-if="game">
      <div v-if="!isDraft" class="info-banner" data-testid="readonly-banner">
        This game is <strong>{{ game.status }}</strong>. Published and archived games cannot be edited directly.
      </div>

      <section class="card">
        <div class="section-header">
          <div class="title-wrap">
            <h1>{{ game.title }}</h1>
            <StatusBadge :status="game.status" />
            <span class="meta-text">v{{ game.version }}</span>
          </div>
          <div class="actions-row">
            <RouterLink :to="`/games/${game.id}/preview`" class="btn-secondary">
              Preview Structure
            </RouterLink>
            <button
              v-if="game.status === 'draft'"
              type="button"
              class="btn-primary"
              data-testid="publish-game-btn"
              @click="confirmAction = 'publish'"
            >
              Publish Game
            </button>
            <button
              v-if="game.status !== 'archived'"
              type="button"
              class="btn-danger"
              data-testid="archive-game-btn"
              @click="confirmAction = 'archive'"
            >
              Archive Game
            </button>
          </div>
        </div>

        <p v-if="saveMessage" class="success-banner">{{ saveMessage }}</p>
        <p v-if="saveError" role="alert" class="error-banner">{{ saveError }}</p>

        <form @submit.prevent="handleSaveGame">
          <label class="field">
            <span>Game Title</span>
            <input v-model="editForm.title" type="text" :disabled="!isDraft" />
          </label>
          <label class="field">
            <span>Description</span>
            <textarea v-model="editForm.description" rows="2" :disabled="!isDraft" />
          </label>
          <button
            v-if="isDraft"
            type="submit"
            class="btn-primary"
            :disabled="saving || !isDirty"
          >
            {{ saving ? 'Saving...' : 'Save Changes' }}
          </button>
        </form>
      </section>

      <section class="card">
        <h2>Rooms ({{ rooms.length }})</h2>
        <p v-if="roomError" role="alert" class="error-banner">{{ roomError }}</p>

        <form v-if="isDraft" class="inline-form" @submit.prevent="handleCreateRoom">
          <input v-model="newRoomName" type="text" placeholder="New room name" aria-label="Room Name" />
          <input v-model="newRoomDescription" type="text" placeholder="Optional description" aria-label="Room Description" />
          <button type="submit" class="btn-primary" :disabled="creatingRoom">
            {{ creatingRoom ? 'Adding...' : '+ Add Room' }}
          </button>
        </form>

        <p v-if="rooms.length === 0" class="empty-state">No rooms yet. Add your first room above.</p>
        <div v-else class="list-stack">
          <article v-for="(room, idx) in rooms" :key="room.id" class="item-row">
            <div>
              <strong>#{{ room.sort_order }} — {{ room.name }}</strong>
              <p v-if="room.description" class="meta-text">{{ room.description }}</p>
            </div>
            <div class="actions-row">
              <button
                v-if="isDraft && idx > 0"
                type="button"
                class="btn-secondary"
                @click="handleMoveRoom(idx, -1)"
              >
                ↑
              </button>
              <button
                v-if="isDraft && idx < rooms.length - 1"
                type="button"
                class="btn-secondary"
                @click="handleMoveRoom(idx, 1)"
              >
                ↓
              </button>
              <RouterLink :to="`/games/${game.id}/rooms/${room.id}`" class="btn-link">
                Edit Room →
              </RouterLink>
              <button
                v-if="isDraft"
                type="button"
                class="btn-danger-sm"
                @click="handleDeleteRoom(room.id)"
              >
                Delete
              </button>
            </div>
          </article>
        </div>
      </section>

      <ConfirmDialog
        :open="confirmAction !== null"
        :title="confirmAction === 'publish' ? 'Publish Game' : 'Archive Game'"
        :message="
          confirmAction === 'publish'
            ? 'Publishing makes this game visible to enrolled students and locks content editing.'
            : 'Archiving hides this game from new student access.'
        "
        :confirm-label="confirmAction === 'publish' ? 'Publish' : 'Archive'"
        :busy="lifecycleBusy"
        @confirm="executeLifecycleAction"
        @cancel="confirmAction = null"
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
.title-wrap,
.actions-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-bottom: 0.85rem;
}
.field input,
.field textarea,
.inline-form input {
  padding: 0.45rem 0.65rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}
.inline-form {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1rem;
}
.list-stack {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.item-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.85rem;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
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
  padding: 0.3rem 0.55rem;
  border: 1px solid #cbd5e1;
  background: #fff;
  border-radius: 4px;
  cursor: pointer;
}
.btn-danger,
.btn-danger-sm {
  padding: 0.45rem 0.9rem;
  border: none;
  background: #dc2626;
  color: #fff;
  border-radius: 6px;
  cursor: pointer;
}
.btn-danger-sm {
  padding: 0.3rem 0.65rem;
  font-size: 0.8rem;
}
.btn-link {
  color: #2563eb;
  text-decoration: none;
  font-weight: 500;
}
.info-banner {
  padding: 0.75rem 1rem;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  color: #1e3a8a;
  border-radius: 6px;
  margin-bottom: 1rem;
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
.meta-text,
.empty-state {
  color: #64748b;
  font-size: 0.9rem;
}
</style>
