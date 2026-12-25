<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ApiClientError } from '../api/client';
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
import { tf, vi } from '../i18n';
import type { Game } from '../types/api';
import type { IncompleteChallengeInfo } from '../utils/challengePlaceholder';
import { verifyGamePublishReadiness } from '../utils/publishGuard';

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
const incompleteChallenges = ref<IncompleteChallengeInfo[]>([]);
const readinessStatus = ref<'unknown' | 'ready' | 'incomplete'>('unknown');

function fillGame(game: Game): void {
  editForm.title = game.title;
  editForm.description = game.description ?? '';
}

function gameChanged(game: Game): boolean {
  return editForm.title !== game.title || editForm.description !== (game.description ?? '');
}

const { data, loading, loadError, pending, canMutate, reload, mutate } = useResourceRequest(gameId, {
  invalidMessage: vi.gameWorkspace.invalidId,
  loadMessage: vi.gameWorkspace.unableToLoad,
  async load(id, signal) {
    const [game, rooms] = await Promise.all([gamesApi.get(id, signal), roomsApi.list(id, signal)]);
    if (game.data.id !== id) throw new Error('Unexpected game identity');
    return { game: game.data, rooms };
  },
  loaded(current, previous) {
    if (!previous || !gameChanged(previous.game)) fillGame(current.game);
    if (!previous && current.game.status === 'draft' && current.rooms.length > 0) {
      void verifyGamePublishReadiness(current.game.id, undefined, current.rooms)
        .then((res) => {
          if (res.allowed) {
            incompleteChallenges.value = [];
            readinessStatus.value = 'ready';
          } else if (res.reason === 'incomplete_challenges') {
            incompleteChallenges.value = res.incomplete;
            readinessStatus.value = 'incomplete';
          }
        })
        .catch(() => {});
    } else if (current.rooms.length === 0) {
      incompleteChallenges.value = [];
      readinessStatus.value = current.game.status === 'draft' ? 'ready' : 'unknown';
    }
  },
  reset() {
    Object.assign(editForm, { title: '', description: '' });
    newRoomName.value = newRoomDescription.value = '';
    confirmAction.value = saveMessage.value = saveError.value = roomError.value = null;
    saveFields.value = roomFields.value = {};
    incompleteChallenges.value = [];
    readinessStatus.value = 'unknown';
  },
});
const game = computed(() => data.value?.game);
const rooms = computed(() => data.value?.rooms ?? []);
const isDraft = computed(() => game.value?.status === 'draft');
const isDirty = computed(() => game.value !== undefined && gameChanged(game.value));
const hasRoomDraft = computed(() => newRoomName.value !== '' || newRoomDescription.value !== '');
const lifecycleDrafts = computed(() => [
  isDirty.value ? 'thông tin trò chơi chưa lưu' : '',
  hasRoomDraft.value ? 'bản nháp phòng mới' : '',
].filter(Boolean));
const lifecycleTitle = computed(() => confirmAction.value === 'publish' ? vi.gameWorkspace.publishConfirmTitle : vi.gameWorkspace.archiveConfirmTitle);
const lifecycleMessage = computed(() => {
  const effect = confirmAction.value === 'publish'
    ? vi.gameWorkspace.publishConfirmMessage
    : vi.gameWorkspace.archiveConfirmMessage;
  if (!lifecycleDrafts.value.length) return effect;
  return `${effect}\n\nNếu tiếp tục, ${lifecycleDrafts.value.join(' và ')} sẽ bị hủy sau khi thao tác thành công. Nhấn Hủy để quay lại lưu hoặc chỉnh sửa tiếp.`;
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
    saveMessage.value = vi.gameWorkspace.saved;
  }, (error) => {
    saveError.value = requestMessage(error, vi.gameWorkspace.unableToSave);
    saveFields.value = validationErrors(error);
  });
}

function executeLifecycleAction(): void {
  const action = confirmAction.value;
  if (!canMutate.value || !action ||
      (action === 'publish' ? !isDraft.value : game.value?.status === 'archived')) return;
  saveError.value = saveMessage.value = null;
  saveFields.value = {};
  void mutate(action, async ({ identity, data: snapshot }) => {
    if (action === 'publish') {
      const check = await verifyGamePublishReadiness(identity, undefined, snapshot.rooms);
      if (!check.allowed) {
        incompleteChallenges.value = check.incomplete;
        readinessStatus.value = check.reason === 'incomplete_challenges' ? 'incomplete' : 'unknown';
        throw new ApiClientError(422, 'INCOMPLETE_CHALLENGES', check.message);
      }
      incompleteChallenges.value = [];
      readinessStatus.value = 'ready';
    }
    return gamesApi[action](identity);
  }, ({ data: updated }, snapshot) => {
    data.value = { ...snapshot, game: updated };
    fillGame(updated);
    clearRoomDraft();
    confirmAction.value = null;
    saveMessage.value = action === 'publish' ? vi.gameWorkspace.publishedSuccess : vi.gameWorkspace.archivedSuccess;
  }, (error) => {
    confirmAction.value = null;
    saveError.value = requestMessage(error, 'Không thể thay đổi trạng thái trò chơi.');
  });
}

function handleCreateRoom(): void {
  if (!isDraft.value || !canMutate.value) return;
  roomError.value = null;
  roomFields.value = {};
  if (!newRoomName.value.trim()) {
    roomFields.value = { name: [vi.roomEditor.enterRoomName] };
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
    roomError.value = requestMessage(error, vi.gameWorkspace.unableToCreateRoom);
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
    if (changed) roomError.value = vi.gameWorkspace.reorderConflict;
  }, (error) => {
    roomError.value = requestMessage(error, vi.gameWorkspace.unableToReorderRooms);
  }, true);
}

function handleDeleteRoom(roomId: number): void {
  const room = rooms.value.find((item) => item.id === roomId);
  if (!isDraft.value || !canMutate.value || !room) return;
  if (!window.confirm(tf(vi.gameWorkspace.deleteRoomTitle, { name: room.name }))) return;
  roomError.value = null;
  roomFields.value = {};
  void mutate('room-delete', ({ identity }) => roomsApi.remove(identity, roomId), (_, snapshot) => {
    data.value = { ...snapshot, rooms: snapshot.rooms.filter((room) => room.id !== roomId) };
  }, (error) => {
    roomError.value = requestMessage(error, vi.gameWorkspace.unableToDeleteRoom);
  });
}
</script>

<template>
  <AppLayout>
    <BreadcrumbNav
      :items="[
        { label: vi.nav.games, to: '/games' },
        ...(game ? [{ label: tf(vi.dashboard.courseLabel, { id: game.course_id }), to: `/courses/${game.course_id}` }] : []),
        { label: game ? game.title : 'Không gian trò chơi' },
      ]"
    />

    <p v-if="loading" role="status">{{ vi.gameWorkspace.loading }}</p>
    <div v-else-if="loadError" class="error-banner">
      <p role="alert">{{ loadError }}</p>
      <button v-if="gameId !== null" type="button" class="btn-secondary" @click="reload">{{ vi.common.retry }}</button>
    </div>

    <template v-else-if="game">
      <header class="page-header">
        <div>
          <div class="title-wrap">
            <h1>{{ game.title }}</h1>
            <StatusBadge :status="game.status" />
          </div>
          <p>Phiên bản {{ game.version }}</p>
        </div>
        <div class="actions-row">
          <RouterLink :to="`/games/${game.id}/preview`" class="btn-secondary">{{ vi.gameWorkspace.previewBtn }}</RouterLink>
          <button v-if="isDraft" type="button" class="btn-primary" data-testid="publish-game-btn"
            :disabled="!canMutate" @click="confirmAction = 'publish'">
            {{ vi.gameWorkspace.publishBtn }}
          </button>
        </div>
      </header>
      <div v-if="!isDraft" class="info-banner" data-testid="readonly-banner">
        Trò chơi đang ở trạng thái <strong>{{ vi.status[game.status] ?? game.status }}</strong>. Trò chơi đã xuất bản hoặc lưu trữ không thể chỉnh sửa trực tiếp.
      </div>
      <section v-else-if="incompleteChallenges.length > 0" class="card warn-banner" data-testid="incomplete-challenges-banner" role="status">
        <h2>Cần hoàn thiện nội dung trước khi xuất bản</h2>
        <p>Còn {{ incompleteChallenges.length }} thử thách từ mẫu đang dùng đáp án tạm:</p>
        <ul>
          <li v-for="item in incompleteChallenges" :key="item.challengeId">
            <strong>{{ item.roomName }}</strong> — {{ item.challengeTitle }}
            <RouterLink :to="`/games/${game.id}/rooms/${item.roomId}`" class="btn-link">
              Mở phòng chỉnh sửa →
            </RouterLink>
          </li>
        </ul>
      </section>
      <p v-else-if="readinessStatus === 'ready' && rooms.length > 0" class="success-banner" role="status">
        Trạng thái: Đã hoàn thiện nội dung, sẵn sàng xuất bản.
      </p>

      <section class="card">
        <h2 class="section-header">{{ vi.gameWorkspace.detailsHeading }}</h2>

        <p v-if="saveMessage" class="success-banner">{{ saveMessage }}</p>
        <p v-if="saveError" role="alert" class="error-banner">{{ saveError }}</p>
        <p v-if="pending === 'publish' || pending === 'archive'" role="status">Đang cập nhật trạng thái trò chơi…</p>

        <form aria-label="Thông tin trò chơi" @submit.prevent="handleSaveGame">
          <FormField v-slot="{ input }" :label="vi.course.gameTitle" :error="saveFields.title?.[0]">
            <input v-bind="input" v-model="editForm.title" type="text" :readonly="!isDraft" :disabled="isDraft && !canMutate" />
          </FormField>
          <FormField v-slot="{ input }" :label="vi.dashboard.description" :error="saveFields.description?.[0]">
            <textarea v-bind="input" v-model="editForm.description" rows="2" :readonly="!isDraft" :disabled="isDraft && !canMutate" />
          </FormField>
          <button
            v-if="isDraft"
            type="submit"
            class="btn-primary"
            :disabled="!canMutate || !isDirty"
          >
            {{ pending === 'save' ? vi.common.saving : vi.gameWorkspace.saveGame }}
          </button>
          <div v-else-if="isDirty" class="actions-row">
            <p class="note">Thông tin trò chơi chưa lưu vẫn được giữ tại đây để bạn sao chép.</p>
            <button type="button" class="btn-secondary" @click="discardGameDraft">Hủy bản nháp trò chơi</button>
          </div>
        </form>
      </section>

      <section class="card">
        <div class="section-header title-wrap">
          <h2>{{ vi.gameWorkspace.roomsHeading }}</h2>
          <span class="meta-text">{{ rooms.length }} phòng theo thứ tự chơi</span>
        </div>
        <p v-if="roomError" role="alert" class="error-banner">{{ roomError }}</p>
        <p v-if="pending === 'room-reorder' || pending === 'room-delete'" role="status">Đang cập nhật danh sách phòng…</p>

        <form v-if="isDraft || hasRoomDraft" class="subform" aria-label="Phòng mới" @submit.prevent="handleCreateRoom">
          <p v-if="!isDraft" class="note">Bản nháp phòng vẫn được giữ tại đây để sao chép.</p>
          <div class="form-grid">
            <FormField v-slot="{ input }" :label="vi.gameWorkspace.roomName" :error="roomFields.name?.[0]">
              <input v-bind="input" v-model="newRoomName" type="text" :readonly="!isDraft" :disabled="isDraft && !canMutate" />
            </FormField>
            <FormField v-slot="{ input }" label="Mô tả phòng" :error="roomFields.description?.[0]">
              <input v-bind="input" v-model="newRoomDescription" type="text" :readonly="!isDraft" :disabled="isDraft && !canMutate" />
            </FormField>
          </div>
          <button v-if="isDraft" type="submit" class="btn-secondary" :disabled="!canMutate">
            {{ pending === 'room-create' ? vi.gameWorkspace.addingRoom : vi.gameWorkspace.addRoomBtn }}
          </button>
          <button v-else type="button" class="btn-secondary" @click="clearRoomDraft">{{ vi.roomEditor.discardRoomDraft }}</button>
        </form>

        <p v-if="rooms.length === 0" class="empty-state">{{ vi.gameWorkspace.noRooms }}</p>
        <div v-else class="list-stack">
          <article v-for="(room, idx) in rooms" :key="room.id" class="item-row">
            <div>
              <div class="title-wrap">
                <span class="order-index" :aria-label="`Thứ tự ${room.sort_order}`">{{ room.sort_order }}</span>
                <strong>{{ room.name }}</strong>
              </div>
              <p v-if="room.description" class="meta-text">{{ room.description }}</p>
            </div>
            <div class="actions-row">
              <button
                v-if="isDraft && idx > 0"
                type="button"
                class="btn-secondary"
                :aria-label="`Đưa ${room.name} lên`"
                :disabled="!canMutate"
                @click="handleMoveRoom(room.id, -1)"
              >
                ↑
              </button>
              <button
                v-if="isDraft && idx < rooms.length - 1"
                type="button"
                class="btn-secondary"
                :aria-label="`Đưa ${room.name} xuống`"
                :disabled="!canMutate"
                @click="handleMoveRoom(room.id, 1)"
              >
                ↓
              </button>
              <RouterLink :to="`/games/${game.id}/rooms/${room.id}`" class="btn-link"
                :aria-label="`Mở phòng ${room.name}`">
                Mở phòng →
              </RouterLink>
              <button
                v-if="isDraft"
                type="button"
                class="btn-danger-sm"
                :aria-label="`Xóa ${room.name}`"
                :disabled="!canMutate"
                @click="handleDeleteRoom(room.id)"
              >
                {{ vi.common.delete }}
              </button>
            </div>
          </article>
        </div>
      </section>

      <section v-if="game.status !== 'archived'" class="card danger-section" aria-label="Lưu trữ trò chơi">
        <div>
          <h2>{{ vi.gameWorkspace.archiveBtn }}</h2>
          <p class="meta-text">{{ vi.gameWorkspace.archiveConfirmMessage }}</p>
        </div>
        <button type="button" class="btn-danger-sm" data-testid="archive-game-btn"
          :disabled="!canMutate" @click="confirmAction = 'archive'">
          {{ vi.gameWorkspace.archiveBtn }}
        </button>
      </section>

      <ConfirmDialog
        :open="confirmAction !== null"
        :title="lifecycleTitle"
        :message="lifecycleMessage"
        :confirm-label="lifecycleDrafts.length
          ? confirmAction === 'publish' ? 'Hủy bản nháp và xuất bản' : 'Hủy bản nháp và lưu trữ'
          : confirmAction === 'publish' ? 'Xuất bản' : 'Lưu trữ'"
        :emphasis="confirmAction === 'publish' && !lifecycleDrafts.length ? 'primary' : 'danger'"
        :busy="pending === 'publish' || pending === 'archive'"
        @confirm="executeLifecycleAction"
        @cancel="confirmAction = null"
      />
    </template>
  </AppLayout>
</template>
