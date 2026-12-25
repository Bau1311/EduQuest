<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { gamesApi } from '../api/games';
import { roomsApi } from '../api/rooms';
import AppLayout from '../components/AppLayout.vue';
import BreadcrumbNav from '../components/BreadcrumbNav.vue';
import FormField from '../components/FormField.vue';
import GameObjectEditorPanel from '../components/GameObjectEditorPanel.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { requestMessage, routeId, useResourceRequest, validationErrors } from '../composables/useResourceRequest';
import { useUnsavedGuard } from '../composables/useUnsavedGuard';
import type { Room } from '../types/api';
import { validateJsonConfigText } from '../utils/jsonValidation';

const route = useRoute();
const roomIdentity = computed<{ gameId: number; roomId: number } | null>((previous) => {
  const gameId = routeId(route.params.gameId);
  const roomId = routeId(route.params.roomId);
  if (gameId === null || roomId === null) return null;
  if (previous && previous.gameId === gameId && previous.roomId === roomId) return previous;
  return { gameId, roomId };
});
const editForm = reactive({ name: '', description: '', layoutText: '{}' });
const saveMessage = ref<string | null>(null);
const saveError = ref<string | null>(null);
const fieldErrors = ref<Record<string, string[]>>({});

function fillRoom(room: Room): void {
  editForm.name = room.name;
  editForm.description = room.description ?? '';
  editForm.layoutText = JSON.stringify(room.layout ?? {}, null, 2);
}

function roomChanged(room: Room): boolean {
  return editForm.name !== room.name ||
    editForm.description !== (room.description ?? '') ||
    editForm.layoutText !== JSON.stringify(room.layout ?? {}, null, 2);
}

const { data, loading, loadError, pending, canMutate, reload, mutate } = useResourceRequest(roomIdentity, {
  invalidMessage: 'Invalid game or room ID.',
  loadMessage: 'Unable to load room.',
  async load({ gameId, roomId }, signal) {
    const [game, room] = await Promise.all([
      gamesApi.get(gameId, signal),
      roomsApi.get(gameId, roomId, signal),
    ]);
    if (game.data.id !== gameId || room.data.id !== roomId || room.data.game_id !== gameId) {
      throw new Error('Unexpected room identity');
    }
    return { game: game.data, room: room.data };
  },
  loaded(current, previous) {
    if (!previous || !roomChanged(previous.room)) fillRoom(current.room);
  },
  reset() {
    Object.assign(editForm, { name: '', description: '', layoutText: '{}' });
    saveMessage.value = saveError.value = null;
    fieldErrors.value = {};
  },
});
const game = computed(() => data.value?.game);
const room = computed(() => data.value?.room);
const isDraft = computed(() => game.value?.status === 'draft');
const isDirty = computed(() => room.value !== undefined && roomChanged(room.value));
useUnsavedGuard(isDirty);

function discardRoomDraft(): void {
  if (room.value) fillRoom(room.value);
}

function handleSaveRoom(): void {
  if (!isDraft.value || !canMutate.value || !isDirty.value) return;
  saveError.value = saveMessage.value = null;
  fieldErrors.value = {};

  const layoutCheck = validateJsonConfigText(editForm.layoutText, true);
  if (!layoutCheck.valid) {
    fieldErrors.value = { layout: [layoutCheck.error] };
    return;
  }

  void mutate('save', ({ identity }) => roomsApi.update(identity.gameId, identity.roomId, {
    name: editForm.name.trim(),
    description: editForm.description.trim() || null,
    layout: layoutCheck.parsed,
  }), ({ data: updated }, snapshot) => {
    data.value = { ...snapshot, room: updated };
    fillRoom(updated);
    saveMessage.value = 'Room saved.';
  }, (error) => {
    saveError.value = requestMessage(error, 'Unable to save room.');
    fieldErrors.value = validationErrors(error);
  });
}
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

    <p v-if="loading" class="card empty-state" role="status">Loading room editor…</p>
    <div v-else-if="loadError" class="error-banner">
      <p role="alert">{{ loadError }}</p>
      <button v-if="roomIdentity" type="button" class="btn-secondary" @click="reload">Retry</button>
    </div>

    <template v-if="game && room && !loadError">
      <header class="page-header">
        <div class="title-wrap">
          <h1>{{ room.name }}</h1>
          <StatusBadge :status="game.status" />
        </div>
      </header>
      <section class="card">
        <h2 class="section-header">Room details</h2>

        <p v-if="saveMessage" role="status" class="success-banner">{{ saveMessage }}</p>
        <p v-if="saveError" role="alert" class="error-banner">{{ saveError }}</p>

        <form @submit.prevent="handleSaveRoom">
          <FormField v-slot="{ input }" label="Room name" :error="fieldErrors.name?.[0]">
            <input v-bind="input" v-model="editForm.name" type="text" :readonly="!isDraft" :disabled="isDraft && !canMutate" />
          </FormField>
          <FormField v-slot="{ input }" label="Description" :error="fieldErrors.description?.[0]">
            <textarea v-bind="input" v-model="editForm.description" rows="2" :readonly="!isDraft" :disabled="isDraft && !canMutate" />
          </FormField>
          <FormField v-slot="{ input }" label="Layout JSON" :error="fieldErrors.layout?.[0]">
            <textarea v-bind="input" v-model="editForm.layoutText" rows="3" class="mono" :readonly="!isDraft" :disabled="isDraft && !canMutate" />
          </FormField>
          <button
            v-if="isDraft"
            type="submit"
            class="btn-primary"
            :disabled="!canMutate || !isDirty"
          >
            {{ pending === 'save' ? 'Saving…' : 'Save room' }}
          </button>
          <div v-else-if="isDirty" class="actions-row">
            <p class="note">Your unsaved room details are retained here for copying.</p>
            <button type="button" class="btn-secondary" @click="discardRoomDraft">Discard room draft</button>
          </div>
        </form>
      </section>

      <GameObjectEditorPanel
        :key="room.id"
        :game-id="game.id"
        :room-id="room.id"
        :is-draft="isDraft"
        :disabled="!canMutate"
      />

      <section class="card">
        <h2>Challenges</h2>
        <p class="meta-text">Challenge authoring is unavailable pending a response that protects existing answers.</p>
      </section>
    </template>
  </AppLayout>
</template>
