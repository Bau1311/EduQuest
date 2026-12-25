<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { gamesApi } from '../api/games';
import { moveSibling } from '../api/reorder';
import { roomsApi } from '../api/rooms';
import AppLayout from '../components/AppLayout.vue';
import BreadcrumbNav from '../components/BreadcrumbNav.vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import FormField from '../components/FormField.vue';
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
const isDirty = computed(() => game.value !== undefined && gameChanged(game.value));
const hasRoomDraft = computed(() => newRoomName.value !== '' || newRoomDescription.value !== '');
const lifecycleDrafts = computed(() => [
  isDirty.value ? 'unsaved game details' : '',
  hasRoomDraft.value ? 'the new room draft' : '',
].filter(Boolean));
const lifecycleTitle = computed(() => confirmAction.value === 'publish' ? 'Publish game' : 'Archive game');
const lifecycleMessage = computed(() => {
  const effect = confirmAction.value === 'publish'
    ? 'Publishing makes this game visible to enrolled students and locks content editing.'
    : 'Archiving hides this game from new student access.';
  if (!lifecycleDrafts.value.length) return effect;
  return `${effect}\n\nContinuing will discard ${lifecycleDrafts.value.join(' and ')} only after the action succeeds. Cancel to save or keep editing.`;
});
useUnsavedGuard(computed(() => isDirty.value || hasRoomDraft.value));

function clearRoomDraft(): void {
  newRoomName.value = '';
  newRoomDescription.value = '';
  roomError.value = null;
  roomFields.value = {};
}

function discardGameDraft(): void {
  if (game.value) fillGame(game.value);
}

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
  saveError.value = saveMessage.value = null;
  saveFields.value = {};
  void mutate(action, ({ identity }) => gamesApi[action](identity), ({ data: updated }, snapshot) => {
    data.value = { ...snapshot, game: updated };
    fillGame(updated);
    clearRoomDraft();
    confirmAction.value = null;
    saveMessage.value = action === 'publish' ? 'Game published.' : 'Game archived.';
  }, (error) => {
    confirmAction.value = null;
    saveError.value = requestMessage(error, 'Lifecycle transition failed.');
  });
}

function handleCreateRoom(): void {
  if (!isDraft.value || !canMutate.value) return;
  roomError.value = null;
  roomFields.value = {};
  if (!newRoomName.value.trim()) {
    roomFields.value = { name: ['Enter a room name.'] };
    return;
  }

  void mutate('room-create', ({ identity }) => roomsApi.create(identity, {
    name: newRoomName.value.trim(),
    description: newRoomDescription.value.trim() || null,
  }), ({ data: added }, snapshot) => {
    const items = snapshot.rooms.filter((room) => room.id !== added.id);
    data.value = { ...snapshot, rooms: [...items, added].sort((a, b) => a.sort_order - b.sort_order) };
    clearRoomDraft();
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
  const room = rooms.value.find((item) => item.id === roomId);
  if (!isDraft.value || !canMutate.value || !room) return;
  if (!window.confirm(`Delete “${room.name}” and its contents?`)) return;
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
        { label: 'Games', to: '/games' },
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
      <header class="page-header">
        <div>
          <div class="title-wrap">
            <h1>{{ game.title }}</h1>
            <StatusBadge :status="game.status" />
          </div>
          <p>Version {{ game.version }}</p>
        </div>
        <div class="actions-row">
          <RouterLink :to="`/games/${game.id}/preview`" class="btn-secondary">Preview structure</RouterLink>
          <button v-if="isDraft" type="button" class="btn-primary" data-testid="publish-game-btn"
            :disabled="!canMutate" @click="confirmAction = 'publish'">
            Publish game
          </button>
        </div>
      </header>
      <div v-if="!isDraft" class="info-banner" data-testid="readonly-banner">
        This game is <strong>{{ game.status }}</strong>. Published and archived games cannot be edited directly.
      </div>

      <section class="card">
        <h2 class="section-header">Game details</h2>

        <p v-if="saveMessage" class="success-banner">{{ saveMessage }}</p>
        <p v-if="saveError" role="alert" class="error-banner">{{ saveError }}</p>
        <p v-if="pending === 'publish' || pending === 'archive'" role="status">Updating game status…</p>

        <form aria-label="Game details" @submit.prevent="handleSaveGame">
          <FormField v-slot="{ input }" label="Game title" :error="saveFields.title?.[0]">
            <input v-bind="input" v-model="editForm.title" type="text" :readonly="!isDraft" :disabled="isDraft && !canMutate" />
          </FormField>
          <FormField v-slot="{ input }" label="Description" :error="saveFields.description?.[0]">
            <textarea v-bind="input" v-model="editForm.description" rows="2" :readonly="!isDraft" :disabled="isDraft && !canMutate" />
          </FormField>
          <button
            v-if="isDraft"
            type="submit"
            class="btn-primary"
            :disabled="!canMutate || !isDirty"
          >
            {{ pending === 'save' ? 'Saving…' : 'Save changes' }}
          </button>
          <div v-else-if="isDirty" class="actions-row">
            <p class="note">Your unsaved game details are retained here for copying.</p>
            <button type="button" class="btn-secondary" @click="discardGameDraft">Discard game draft</button>
          </div>
        </form>
      </section>

      <section class="card">
        <div class="section-header title-wrap">
          <h2>Rooms</h2>
          <span class="meta-text">{{ rooms.length }} {{ rooms.length === 1 ? 'room' : 'rooms' }} in play order</span>
        </div>
        <p v-if="roomError" role="alert" class="error-banner">{{ roomError }}</p>
        <p v-if="pending === 'room-reorder' || pending === 'room-delete'" role="status">Updating rooms…</p>

        <form v-if="isDraft || hasRoomDraft" class="subform" aria-label="New room" @submit.prevent="handleCreateRoom">
          <p v-if="!isDraft" class="note">Your room draft is retained here for copying.</p>
          <div class="form-grid">
            <FormField v-slot="{ input }" label="Room name" :error="roomFields.name?.[0]">
              <input v-bind="input" v-model="newRoomName" type="text" :readonly="!isDraft" :disabled="isDraft && !canMutate" />
            </FormField>
            <FormField v-slot="{ input }" label="Room description" :error="roomFields.description?.[0]">
              <input v-bind="input" v-model="newRoomDescription" type="text" :readonly="!isDraft" :disabled="isDraft && !canMutate" />
            </FormField>
          </div>
          <button v-if="isDraft" type="submit" class="btn-secondary" :disabled="!canMutate">
            {{ pending === 'room-create' ? 'Adding…' : 'Add room' }}
          </button>
          <button v-else type="button" class="btn-secondary" @click="clearRoomDraft">Discard room draft</button>
        </form>

        <p v-if="rooms.length === 0" class="empty-state">No rooms yet. Add your first room above.</p>
        <div v-else class="list-stack">
          <article v-for="(room, idx) in rooms" :key="room.id" class="item-row">
            <div>
              <div class="title-wrap">
                <span class="order-index" :aria-label="`Order ${room.sort_order}`">{{ room.sort_order }}</span>
                <strong>{{ room.name }}</strong>
              </div>
              <p v-if="room.description" class="meta-text">{{ room.description }}</p>
            </div>
            <div class="actions-row">
              <button
                v-if="isDraft && idx > 0"
                type="button"
                class="btn-secondary"
                :aria-label="`Move ${room.name} up`"
                :disabled="!canMutate"
                @click="handleMoveRoom(room.id, -1)"
              >
                ↑
              </button>
              <button
                v-if="isDraft && idx < rooms.length - 1"
                type="button"
                class="btn-secondary"
                :aria-label="`Move ${room.name} down`"
                :disabled="!canMutate"
                @click="handleMoveRoom(room.id, 1)"
              >
                ↓
              </button>
              <RouterLink :to="`/games/${game.id}/rooms/${room.id}`" class="btn-link"
                :aria-label="`Open room ${room.name}`">
                Open room →
              </RouterLink>
              <button
                v-if="isDraft"
                type="button"
                class="btn-danger-sm"
                :aria-label="`Delete ${room.name}`"
                :disabled="!canMutate"
                @click="handleDeleteRoom(room.id)"
              >
                Delete
              </button>
            </div>
          </article>
        </div>
      </section>

      <section v-if="game.status !== 'archived'" class="card danger-section" aria-label="Archive game">
        <div>
          <h2>Archive game</h2>
          <p class="meta-text">Hide this game from new student access.</p>
        </div>
        <button type="button" class="btn-danger-sm" data-testid="archive-game-btn"
          :disabled="!canMutate" @click="confirmAction = 'archive'">
          Archive game
        </button>
      </section>

      <ConfirmDialog
        :open="confirmAction !== null"
        :title="lifecycleTitle"
        :message="lifecycleMessage"
        :confirm-label="lifecycleDrafts.length
          ? confirmAction === 'publish' ? 'Discard and publish' : 'Discard and archive'
          : confirmAction === 'publish' ? 'Publish' : 'Archive'"
        :emphasis="confirmAction === 'publish' && !lifecycleDrafts.length ? 'primary' : 'danger'"
        :busy="pending === 'publish' || pending === 'archive'"
        @confirm="executeLifecycleAction"
        @cancel="confirmAction = null"
      />
    </template>
  </AppLayout>
</template>
