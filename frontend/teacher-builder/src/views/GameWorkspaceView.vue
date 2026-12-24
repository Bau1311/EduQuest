<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { gamesApi } from '../api/games';
import { moveSibling } from '../api/reorder';
import { roomsApi } from '../api/rooms';
import AppLayout from '../components/AppLayout.vue';
import BreadcrumbNav from '../components/BreadcrumbNav.vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { requestMessage, routeId, useResourceRequest, validationErrors } from '../composables/useResourceRequest';
import { useUnsavedGuard } from '../composables/useUnsavedGuard';
import type { Game } from '../types/api';

const route = useRoute();
const gameId = computed(() => routeId(route.params.gameId));
const editForm = reactive({ title: '', description: '' });
const newRoomName = ref('');
const newRoomDescription = ref('');
const saveMessage = ref<string | null>(null);
const saveError = ref<string | null>(null);
const roomError = ref<string | null>(null);
const saveFields = ref<Record<string, string[]>>({});
const roomFields = ref<Record<string, string[]>>({});
const confirmAction = ref<'publish' | 'archive' | null>(null);

function fillGame(game: Game): void {
  editForm.title = game.title;
  editForm.description = game.description ?? '';
}

function gameChanged(game: Game): boolean {
  return editForm.title !== game.title || editForm.description !== (game.description ?? '');
}

const { data, loading, loadError, pending, canMutate, reload, mutate } = useResourceRequest(gameId, {
  invalidMessage: 'Invalid game ID.',
  loadMessage: 'Unable to load game workspace.',
  async load(id, signal) {
    const [game, rooms] = await Promise.all([gamesApi.get(id, signal), roomsApi.list(id, signal)]);
    if (game.data.id !== id) throw new Error('Unexpected game identity');
    return { game: game.data, rooms };
  },
  loaded(current, previous) {
    if (!previous || !gameChanged(previous.game)) fillGame(current.game);
  },
  reset() {
    Object.assign(editForm, { title: '', description: '' });
    newRoomName.value = newRoomDescription.value = '';
    confirmAction.value = saveMessage.value = saveError.value = roomError.value = null;
    saveFields.value = roomFields.value = {};
  },
});
const game = computed(() => data.value?.game);
const rooms = computed(() => data.value?.rooms ?? []);
const isDraft = computed(() => game.value?.status === 'draft');
const isDirty = computed(() => isDraft.value && game.value !== undefined && gameChanged(game.value));
useUnsavedGuard(computed(() =>
  isDirty.value || (isDraft.value && (newRoomName.value !== '' || newRoomDescription.value !== '')),
));

function handleSaveGame(): void {
  if (!isDraft.value || !canMutate.value || !isDirty.value) return;
  saveError.value = saveMessage.value = null;
  saveFields.value = {};
  void mutate('save', ({ identity }) => gamesApi.update(identity, {
    title: editForm.title.trim(),
    description: editForm.description.trim() || null,
  }), ({ data: updated }, snapshot) => {
    data.value = { ...snapshot, game: updated };
    fillGame(updated);
    saveMessage.value = 'Game saved.';
  }, (error) => {
    saveError.value = requestMessage(error, 'Unable to save game.');
    saveFields.value = validationErrors(error);
  });
}

function executeLifecycleAction(): void {
  const action = confirmAction.value;
  if (!canMutate.value || !action ||
      (action === 'publish' ? !isDraft.value : game.value?.status === 'archived')) return;
  confirmAction.value = null;
  saveError.value = saveMessage.value = null;
  saveFields.value = {};
  void mutate(action, ({ identity }) => gamesApi[action](identity), ({ data: updated }, snapshot) => {
    data.value = { ...snapshot, game: updated };
    fillGame(updated);
    newRoomName.value = newRoomDescription.value = '';
    saveMessage.value = action === 'publish' ? 'Game published.' : 'Game archived.';
  }, (error) => {
    saveError.value = requestMessage(error, 'Lifecycle transition failed.');
  });
}

function handleCreateRoom(): void {
  if (!isDraft.value || !canMutate.value) return;
  roomError.value = null;
  roomFields.value = {};
  if (!newRoomName.value.trim()) {
    roomError.value = 'Room name is required.';
    return;
  }

  void mutate('room-create', ({ identity }) => roomsApi.create(identity, {
    name: newRoomName.value.trim(),
    description: newRoomDescription.value.trim() || null,
  }), ({ data: added }, snapshot) => {
    const items = snapshot.rooms.filter((room) => room.id !== added.id);
    data.value = { ...snapshot, rooms: [...items, added].sort((a, b) => a.sort_order - b.sort_order) };
    newRoomName.value = newRoomDescription.value = '';
  }, (error) => {
    roomError.value = requestMessage(error, 'Unable to create room.');
    roomFields.value = validationErrors(error);
  });
}

function handleMoveRoom(roomId: number, direction: -1 | 1): void {
  if (!isDraft.value || !canMutate.value) return;
  roomError.value = null;
  roomFields.value = {};
  void mutate('room-reorder', ({ identity, signal, data: snapshot }) => moveSibling(
    snapshot.rooms, roomId, direction, signal,
    () => roomsApi.list(identity, signal),
    (ids) => roomsApi.reorder(identity, ids),
  ), ({ items, changed }, snapshot) => {
    data.value = { ...snapshot, rooms: items };
    if (changed) roomError.value = 'The room order changed. Review the list and try the move again.';
  }, (error) => {
    roomError.value = requestMessage(error, 'Failed to reorder rooms.');
  }, true);
}

function handleDeleteRoom(roomId: number): void {
  if (!isDraft.value || !canMutate.value || !rooms.value.some((room) => room.id === roomId)) return;
  roomError.value = null;
  roomFields.value = {};
  void mutate('room-delete', ({ identity }) => roomsApi.remove(identity, roomId), (_, snapshot) => {
    data.value = { ...snapshot, rooms: snapshot.rooms.filter((room) => room.id !== roomId) };
  }, (error) => {
    roomError.value = requestMessage(error, 'Failed to delete room.');
  });
}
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

    <p v-if="loading" role="status">Loading game workspace...</p>
    <div v-else-if="loadError" class="error-banner">
      <p role="alert">{{ loadError }}</p>
      <button v-if="gameId !== null" type="button" class="btn-secondary" @click="reload">Retry</button>
    </div>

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
              :disabled="!canMutate"
              @click="confirmAction = 'publish'"
            >
              Publish Game
            </button>
            <button
              v-if="game.status !== 'archived'"
              type="button"
              class="btn-danger"
              data-testid="archive-game-btn"
              :disabled="!canMutate"
              @click="confirmAction = 'archive'"
            >
              Archive Game
            </button>
          </div>
        </div>

        <p v-if="saveMessage" class="success-banner">{{ saveMessage }}</p>
        <p v-if="saveError" role="alert" class="error-banner">{{ saveError }}</p>
        <p v-if="pending === 'publish' || pending === 'archive'" role="status">Updating game status…</p>

        <form @submit.prevent="handleSaveGame">
          <label class="field">
            <span>Game Title</span>
            <input v-model="editForm.title" type="text" :disabled="!isDraft || !canMutate" />
            <small v-if="saveFields.title">{{ saveFields.title[0] }}</small>
          </label>
          <label class="field">
            <span>Description</span>
            <textarea v-model="editForm.description" rows="2" :disabled="!isDraft || !canMutate" />
            <small v-if="saveFields.description">{{ saveFields.description[0] }}</small>
          </label>
          <button
            v-if="isDraft"
            type="submit"
            class="btn-primary"
            :disabled="!canMutate || !isDirty"
          >
            {{ pending === 'save' ? 'Saving...' : 'Save Changes' }}
          </button>
        </form>
      </section>

      <section class="card">
        <h2>Rooms ({{ rooms.length }})</h2>
        <p v-if="roomError" role="alert" class="error-banner">{{ roomError }}</p>
        <p v-if="pending === 'room-reorder' || pending === 'room-delete'" role="status">Updating rooms…</p>

        <form v-if="isDraft" class="inline-form" @submit.prevent="handleCreateRoom">
          <input v-model="newRoomName" type="text" placeholder="New room name" aria-label="Room Name" :disabled="!canMutate" />
          <small v-if="roomFields.name">{{ roomFields.name[0] }}</small>
          <input v-model="newRoomDescription" type="text" placeholder="Optional description" aria-label="Room Description" :disabled="!canMutate" />
          <small v-if="roomFields.description">{{ roomFields.description[0] }}</small>
          <button type="submit" class="btn-primary" :disabled="!canMutate">
            {{ pending === 'room-create' ? 'Adding...' : '+ Add Room' }}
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
                :disabled="!canMutate"
                @click="handleMoveRoom(room.id, -1)"
              >
                ↑
              </button>
              <button
                v-if="isDraft && idx < rooms.length - 1"
                type="button"
                class="btn-secondary"
                :disabled="!canMutate"
                @click="handleMoveRoom(room.id, 1)"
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
                :disabled="!canMutate"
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
        :busy="pending === 'publish' || pending === 'archive'"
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
