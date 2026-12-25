<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { gamesApi } from '../api/games';
import { getAllPages } from '../api/pagination';
import { roomsApi } from '../api/rooms';
import AppLayout from '../components/AppLayout.vue';
import BreadcrumbNav from '../components/BreadcrumbNav.vue';
import ChallengeEditorPanel from '../components/ChallengeEditorPanel.vue';
import FormField from '../components/FormField.vue';
import GameObjectEditorPanel from '../components/GameObjectEditorPanel.vue';
import JsonConfigField from '../components/JsonConfigField.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { requestMessage, routeId, useResourceRequest, validationErrors } from '../composables/useResourceRequest';
import { useUnsavedGuard } from '../composables/useUnsavedGuard';
import { tf, vi } from '../i18n';
import type { ChallengeAuthor, GameObject, Room, RoomPayload } from '../types/api';
import { formatOpaqueJson, validateOpaqueJson } from '../utils/jsonValidation';

const route = useRoute();
const roomIdentity = computed<{ gameId: number; roomId: number } | null>((previous) => {
  const gameId = routeId(route.params.gameId);
  const roomId = routeId(route.params.roomId);
  if (gameId === null || roomId === null) return null;
  if (previous && previous.gameId === gameId && previous.roomId === roomId) return previous;
  return { gameId, roomId };
});
const editForm = reactive({ name: '', description: '', layoutText: 'null' });
const saveMessage = ref<string | null>(null);
const saveError = ref<string | null>(null);
const fieldErrors = ref<Record<string, string[]>>({});
const inspector = ref<'room' | 'object'>('room');
const objectDirty = ref(false);
const roomObjects = ref<GameObject[]>([]);
const challenges = ref<ChallengeAuthor[]>([]);
const challengesError = ref<string | null>(null);

function fillRoom(room: Room): void {
  editForm.name = room.name;
  editForm.description = room.description ?? '';
  editForm.layoutText = formatOpaqueJson(room.layout);
}

function roomChanged(room: Room): boolean {
  return editForm.name !== room.name ||
    editForm.description !== (room.description ?? '') ||
    editForm.layoutText !== formatOpaqueJson(room.layout);
}

const { data, loading, loadError, accessLost, pending, canMutate, reload, mutate } = useResourceRequest(roomIdentity, {
  invalidMessage: vi.roomEditor.invalidId,
  loadMessage: vi.roomEditor.unableToLoad,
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
    Object.assign(editForm, { name: '', description: '', layoutText: 'null' });
    saveMessage.value = saveError.value = null;
    fieldErrors.value = {};
    inspector.value = 'room';
    objectDirty.value = false;
    challenges.value = [];
    challengesError.value = null;
  },
});
const game = computed(() => accessLost.value ? undefined : data.value?.game);
const room = computed(() => accessLost.value ? undefined : data.value?.room);
const isDraft = computed(() => game.value?.status === 'draft');
const isDirty = computed(() => room.value !== undefined && roomChanged(room.value));
useUnsavedGuard(isDirty);

watch(
  () => room.value?.id,
  async (nextRoomId, _prev, onCleanup) => {
    if (!nextRoomId) {
      challenges.value = [];
      challengesError.value = null;
      return;
    }
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    challengesError.value = null;
    try {
      challenges.value = await getAllPages<ChallengeAuthor>(`/rooms/${nextRoomId}/challenges`, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) return;
      challenges.value = [];
      challengesError.value = requestMessage(error, vi.roomEditor.unableToLoadChallenges);
    }
  },
  { immediate: true },
);

function discardRoomDraft(): void {
  if (!room.value || pending.value) return;
  fillRoom(room.value);
  saveError.value = saveMessage.value = null;
  fieldErrors.value = {};
}

function handleSaveRoom(): void {
  const saved = room.value;
  if (!saved || !isDraft.value || !canMutate.value || !isDirty.value) return;
  saveError.value = saveMessage.value = null;
  fieldErrors.value = {};

  const changes: Partial<RoomPayload> = {};
  if (editForm.name !== saved.name) {
    const name = editForm.name.trim();
    if (!name) {
      fieldErrors.value = { name: [vi.roomEditor.enterRoomName] };
      return;
    }
    changes.name = name;
  }
  if (editForm.description !== (saved.description ?? '')) {
    changes.description = editForm.description.trim() || null;
  }
  if (editForm.layoutText !== formatOpaqueJson(saved.layout)) {
    const layout = validateOpaqueJson(editForm.layoutText);
    if (!layout.valid) {
      fieldErrors.value = { layout: [layout.error] };
      return;
    }
    changes.layout = layout.parsed;
  }

  void mutate('save', ({ identity }) => roomsApi.update(identity.gameId, identity.roomId, changes), ({ data: updated }, snapshot) => {
    data.value = { ...snapshot, room: updated };
    fillRoom(updated);
    saveMessage.value = vi.roomEditor.saved;
  }, (error) => {
    saveError.value = requestMessage(error, vi.roomEditor.unableToSave);
    fieldErrors.value = validationErrors(error);
  });
}
</script>

<template>
  <AppLayout>
    <BreadcrumbNav
      :items="[
        { label: vi.nav.games, to: '/games' },
        ...(game
          ? [
              { label: tf(vi.dashboard.courseLabel, { id: game.course_id }), to: `/courses/${game.course_id}` },
              { label: game.title, to: `/games/${game.id}` },
            ]
          : []),
        { label: room ? room.name : vi.roomEditor.breadcrumbFallback },
      ]"
    />

    <p v-if="loading && !room" class="card empty-state" role="status">{{ vi.roomEditor.loading }}</p>
    <div v-else-if="loadError" class="error-banner">
      <p role="alert">{{ loadError }}</p>
      <button v-if="roomIdentity" type="button" class="btn-secondary" @click="reload">{{ vi.common.retry }}</button>
    </div>

    <template v-if="game && room">
      <header class="page-header">
        <div>
          <div class="title-wrap">
            <h1>{{ room.name }}</h1>
            <StatusBadge :status="game.status" />
            <span v-if="isDirty" class="editor-dirty" role="status">{{ vi.roomEditor.unsavedRoom }}</span>
            <span v-if="objectDirty" class="editor-dirty" role="status">{{ vi.roomEditor.unsavedObject }}</span>
          </div>
          <p>{{ game.title }}</p>
        </div>
        <div class="actions-row">
          <RouterLink :to="{ name: 'game-workspace', params: { gameId: game.id } }" class="btn-secondary">
            {{ vi.roomEditor.backToWorkspace }}
          </RouterLink>
          <button v-if="isDraft" type="submit" form="room-details-form" class="btn-primary"
            :disabled="!canMutate || !isDirty" @click="inspector = 'room'">
            {{ pending === 'save' ? vi.common.saving : vi.roomEditor.saveRoom }}
          </button>
        </div>
      </header>
      <p v-if="!isDraft" class="info-banner">{{ tf(vi.roomEditor.readOnlyNotice, { status: vi.status[game.status] ?? game.status }) }}</p>
      <GameObjectEditorPanel :key="`${game.id}:${room.id}`" v-model:inspector="inspector"
        :game-id="game.id" :room-id="room.id" :is-draft="isDraft" :disabled="!canMutate"
        :layout="room.layout" :challenges="challenges"
        @dirty-change="objectDirty = $event" @objects-change="roomObjects = $event" @refresh-room="reload">
        <template #room-inspector>
          <h2 class="section-header">{{ vi.roomEditor.inspectorHeading }}</h2>

          <p v-if="saveMessage" role="status" class="success-banner">{{ saveMessage }}</p>
          <p v-if="saveError" role="alert" class="error-banner">{{ saveError }}</p>

          <form id="room-details-form" aria-label="Thông tin phòng" @submit.prevent="handleSaveRoom">
            <FormField v-slot="{ input }" :label="vi.roomEditor.roomName" :error="fieldErrors.name?.[0]">
              <input v-bind="input" v-model="editForm.name" type="text" maxlength="255" :readonly="!isDraft || !canMutate" />
            </FormField>
            <FormField v-slot="{ input }" :label="vi.roomEditor.description" :error="fieldErrors.description?.[0]">
              <textarea v-bind="input" v-model="editForm.description" rows="3" maxlength="5000" :readonly="!isDraft || !canMutate" />
            </FormField>
            <JsonConfigField v-model="editForm.layoutText" :label="vi.roomEditor.layoutJson"
              :help="vi.roomEditor.layoutHelp"
              :error="fieldErrors.layout?.[0]" :readonly="!isDraft || !canMutate" />
            <div v-if="isDirty" class="actions-row">
              <p v-if="!isDraft" class="note">{{ vi.roomEditor.readOnlyDraftNote }}</p>
              <button type="button" class="btn-secondary" :disabled="pending !== null" @click="discardRoomDraft">
                {{ vi.roomEditor.discardRoomDraft }}
              </button>
            </div>
          </form>
        </template>
      </GameObjectEditorPanel>

      <p v-if="challengesError" role="alert" class="error-banner">{{ challengesError }}</p>
      <ChallengeEditorPanel
        :room-id="room.id"
        :objects="roomObjects"
        :challenges="challenges"
        :is-draft="isDraft"
        @update:challenges="challenges = $event"
      />
    </template>
  </AppLayout>
</template>
