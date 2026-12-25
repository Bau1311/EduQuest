<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ApiClientError } from '../api/client';
import { coursesApi } from '../api/courses';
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
import type { Course, Game, GameStudentResult } from '../types/api';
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
const confirmAction = ref<'publish' | 'unpublish' | 'archive' | null>(null);
const incompleteChallenges = ref<IncompleteChallengeInfo[]>([]);
const readinessStatus = ref<'unknown' | 'ready' | 'incomplete'>('unknown');
const outsideStudentEmail = ref('');
const outsideStudentMessage = ref<string | null>(null);
const outsideStudentError = ref<string | null>(null);
const selectedCourseIds = ref<number[]>([]);
const participantsDirty = ref(false);
const cohortFilter = ref<string>('all');
const majorFilter = ref<string>('all');
const refreshingCourses = ref(false);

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
    const [game, rooms, availableCourses] = await Promise.all([
      gamesApi.get(id, signal),
      roomsApi.list(id, signal),
      coursesApi.list(signal).catch(() => [] as Course[]),
    ]);
    if (game.data.id !== id) throw new Error('Unexpected game identity');
    const studentResults =
      game.data.status !== 'draft'
        ? await gamesApi.listResults(id, signal).catch(() => [] as GameStudentResult[])
        : ([] as GameStudentResult[]);
    return {
      game: game.data,
      rooms,
      availableCourses: availableCourses.filter((c) => c.status === 'active'),
      studentResults,
    };
  },
  loaded(current, previous) {
    if (!previous || !gameChanged(previous.game)) fillGame(current.game);
    if (!previous || !participantsDirty.value) {
      const assigned = current.game.assigned_course_ids ?? [current.game.course_id];
      selectedCourseIds.value = assigned.includes(current.game.course_id)
        ? [...assigned]
        : [current.game.course_id, ...assigned];
      participantsDirty.value = false;
    }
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
    outsideStudentEmail.value = '';
    outsideStudentMessage.value = outsideStudentError.value = null;
    selectedCourseIds.value = [];
    participantsDirty.value = false;
  },
});
const game = computed(() => data.value?.game);
const rooms = computed(() => data.value?.rooms ?? []);
const availableCourses = computed(() => data.value?.availableCourses ?? []);
const selectedCoursesList = computed(() =>
  availableCourses.value.filter((c) => selectedCourseIds.value.includes(c.id)),
);
const filteredAvailableCourses = computed(() =>
  availableCourses.value.filter((c) => {
    if (cohortFilter.value !== 'all' && !c.code.startsWith(cohortFilter.value)) {
      return false;
    }
    if (majorFilter.value !== 'all') {
      const rest = c.code.replace(/^\d+/, '');
      if (!rest.startsWith(majorFilter.value)) {
        return false;
      }
    }
    return true;
  }),
);
const studentResults = computed(() => data.value?.studentResults ?? []);
const isDraft = computed(() => game.value?.status === 'draft');
const isDirty = computed(() => game.value !== undefined && gameChanged(game.value));
const hasRoomDraft = computed(() => newRoomName.value !== '' || newRoomDescription.value !== '');
const lifecycleDrafts = computed(() => [
  isDirty.value ? 'thông tin trò chơi chưa lưu' : '',
  hasRoomDraft.value ? 'bản nháp phòng mới' : '',
].filter(Boolean));
const lifecycleTitle = computed(() => {
  if (confirmAction.value === 'publish') return vi.gameWorkspace.publishConfirmTitle;
  if (confirmAction.value === 'unpublish') return 'Đóng tạm thời để chỉnh sửa?';
  return vi.gameWorkspace.archiveConfirmTitle;
});
const lifecycleMessage = computed(() => {
  const effect = confirmAction.value === 'publish'
    ? vi.gameWorkspace.publishConfirmMessage
    : confirmAction.value === 'unpublish'
      ? 'Học sinh sẽ tạm thời không chơi được trò chơi này. Điểm số và thời gian chơi cũ của trò chơi sẽ được đặt lại để bạn chỉnh sửa nội dung và xuất bản lại.'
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

      if (participantsDirty.value || outsideStudentEmail.value.trim()) {
        const extraEmails = outsideStudentEmail.value
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        await gamesApi.syncParticipants(identity, {
          course_ids: selectedCourseIds.value.length ? selectedCourseIds.value : [snapshot.game.course_id],
          extra_student_emails: extraEmails,
        });
        participantsDirty.value = false;
        outsideStudentEmail.value = '';
      }
    }
    return gamesApi[action](identity);
  }, ({ data: updated }, snapshot) => {
    data.value = {
      ...snapshot,
      game: updated,
      studentResults: action === 'unpublish' ? [] : snapshot.studentResults,
    };
    fillGame(updated);
    clearRoomDraft();
    confirmAction.value = null;
    saveMessage.value =
      action === 'publish'
        ? vi.gameWorkspace.publishedSuccess
        : action === 'unpublish'
          ? 'Đã đóng tạm thời và mở lại chế độ Bản nháp để bạn chỉnh sửa.'
          : vi.gameWorkspace.archivedSuccess;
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

function toggleCourseSelection(courseId: number): void {
  if (selectedCourseIds.value.includes(courseId)) {
    if (selectedCourseIds.value.length <= 1) {
      outsideStudentError.value = 'Trò chơi cần có ít nhất 1 lớp tham gia.';
      return;
    }
    selectedCourseIds.value = selectedCourseIds.value.filter((id) => id !== courseId);
  } else {
    selectedCourseIds.value = [...selectedCourseIds.value, courseId];
  }
  outsideStudentError.value = null;
  participantsDirty.value = true;
}

async function handleRefreshCourses(): Promise<void> {
  if (!data.value || refreshingCourses.value) return;
  refreshingCourses.value = true;
  outsideStudentError.value = null;
  try {
    const fresh = await coursesApi.list();
    if (data.value) {
      data.value = {
        ...data.value,
        availableCourses: fresh.filter((c) => c.status === 'active'),
      };
    }
  } catch (error) {
    outsideStudentError.value = requestMessage(error, 'Không thể tải lại danh sách lớp.');
  } finally {
    refreshingCourses.value = false;
  }
}

function handleSaveParticipants(): void {
  const currentGame = game.value;
  if (!currentGame || !isDraft.value || !canMutate.value) return;
  outsideStudentMessage.value = outsideStudentError.value = null;
  const extraEmails = outsideStudentEmail.value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const courseIds = selectedCourseIds.value.length
    ? selectedCourseIds.value
    : [currentGame.course_id];

  void mutate(
    'sync-participants',
    () =>
      gamesApi.syncParticipants(currentGame.id, {
        course_ids: courseIds,
        extra_student_emails: extraEmails,
      }),
    (res, snapshot) => {
      data.value = { ...snapshot, game: res.data };
      participantsDirty.value = false;
      outsideStudentEmail.value = '';
      if (res.missing_emails && res.missing_emails.length > 0) {
        outsideStudentError.value = `Không tìm thấy sinh viên với email: ${res.missing_emails.join(', ')}`;
      } else {
        outsideStudentMessage.value = `Đã cập nhật danh sách lớp (${res.data.assigned_course_ids?.length ?? courseIds.length} lớp) cho trò chơi.`;
      }
    },
    (error) => {
      outsideStudentError.value = requestMessage(error, 'Không thể cập nhật danh sách lớp và sinh viên tham gia.');
    },
  );
}

function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return mins > 0 ? `${mins} phút ${secs} giây` : `${secs} giây`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('vi-VN');
}

const SESSION_STATUS_LABELS: Record<GameStudentResult['status'], string> = {
  active: 'Đang chơi',
  completed: 'Hoàn thành',
  expired: 'Hết hạn',
  abandoned: 'Đã hủy',
};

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
          <button v-else-if="game.status === 'published'" type="button" class="btn-secondary" data-testid="unpublish-game-btn"
            :disabled="!canMutate" @click="confirmAction = 'unpublish'">
            Đóng tạm thời để sửa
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

      <section v-if="isDraft" class="card" data-testid="game-participants-section" aria-label="Lớp và sinh viên tham gia">
        <div class="section-header">
          <div>
            <h2>1. Chọn lớp tham gia (Trước khi xuất bản)</h2>
            <p class="meta-text">
              Đã chọn <strong>{{ selectedCourseIds.length }}</strong> lớp. Có thể chọn nhiều lớp thuộc các khóa và ngành khác nhau.
            </p>
          </div>
          <div class="class-filters">
            <select v-model="cohortFilter" aria-label="Lọc lớp theo khóa" class="cohort-filter">
              <option value="all">Tất cả khóa (66–69)</option>
              <option value="66">Khóa 66</option>
              <option value="67">Khóa 67</option>
              <option value="68">Khóa 68</option>
              <option value="69">Khóa 69</option>
            </select>
            <select v-model="majorFilter" aria-label="Lọc lớp theo ngành" class="cohort-filter">
              <option value="all">Tất cả ngành</option>
              <option value="PM">Phần mềm (PM)</option>
              <option value="CS">Khoa học máy tính (CS)</option>
              <option value="MHT">Mạng máy tính (MHT)</option>
            </select>
            <button type="button" class="btn-secondary" :disabled="refreshingCourses" @click="handleRefreshCourses">
              {{ refreshingCourses ? 'Đang tải…' : 'Tải lại lớp' }}
            </button>
          </div>
        </div>

        <div v-if="filteredAvailableCourses.length > 0" class="class-checkbox-grid">
          <label
            v-for="course in filteredAvailableCourses"
            :key="course.id"
            class="class-checkbox-item"
            :class="{ 'is-checked': selectedCourseIds.includes(course.id) }"
          >
            <input
              type="checkbox"
              :checked="selectedCourseIds.includes(course.id)"
              :disabled="!canMutate"
              :aria-label="`Chọn lớp ${course.code}`"
              @change="toggleCourseSelection(course.id)"
            />
            <span class="class-label">
              <strong>{{ course.code }}</strong>
              <small>{{ course.title }}</small>
            </span>
          </label>
        </div>
        <div v-else class="empty-class-box">
          <p class="empty-state">Không tìm thấy lớp nào khớp bộ lọc hiện tại.</p>
          <button
            type="button"
            class="btn-secondary"
            @click="cohortFilter = 'all'; majorFilter = 'all'; handleRefreshCourses()"
          >
            Hiện tất cả & tải lại danh sách lớp
          </button>
        </div>

        <div v-if="selectedCoursesList.length > 0" class="selected-classes-summary" data-testid="selected-classes-summary">
          <span class="summary-label">Các lớp đã chọn ({{ selectedCoursesList.length }}):</span>
          <div class="selected-chips">
            <span v-for="c in selectedCoursesList" :key="c.id" class="selected-chip">
              <strong>{{ c.code }}</strong>
              <button
                v-if="selectedCoursesList.length > 1"
                type="button"
                class="chip-remove"
                :aria-label="`Bỏ chọn lớp ${c.code}`"
                :disabled="!canMutate"
                @click="toggleCourseSelection(c.id)"
              >
                ×
              </button>
            </span>
          </div>
        </div>

        <div class="actions-row" style="margin-bottom: 1rem;">
          <button
            type="button"
            class="btn-primary"
            :disabled="!canMutate"
            @click="handleSaveParticipants"
          >
            {{ pending === 'sync-participants' ? 'Đang lưu…' : 'Lưu danh sách lớp' }}
          </button>
        </div>

        <div class="outside-student-divider">
          <h3>2. Thêm sinh viên ngoài lớp (Tùy chọn)</h3>
          <p class="meta-text">Dành cho sinh viên ngoài các lớp đã chọn muốn tham gia chơi chung trò chơi này.</p>
          <form
            class="inline-form"
            data-testid="save-participants-form"
            @submit.prevent="handleSaveParticipants"
          >
            <FormField label="Email sinh viên ngoài lớp (cách nhau dấu phẩy)">
              <input
                v-model="outsideStudentEmail"
                type="text"
                aria-label="Email sinh viên ngoài lớp"
                placeholder="VD: khach.ngoai@eduquest.test"
                :disabled="!canMutate"
              />
            </FormField>
            <button type="submit" class="btn-secondary" :disabled="!canMutate">
              {{ pending === 'sync-participants' ? 'Đang thêm…' : 'Thêm sinh viên ngoài lớp' }}
            </button>
          </form>
        </div>

        <p v-if="outsideStudentMessage" role="status" class="success-banner">{{ outsideStudentMessage }}</p>
        <p v-if="outsideStudentError" role="alert" class="error-banner">{{ outsideStudentError }}</p>
      </section>

      <section v-if="!isDraft" class="card" data-testid="game-results-section" aria-label="Danh sách sinh viên tham gia và điểm số">
        <div class="section-header">
          <div>
            <h2>Danh sách sinh viên tham gia & Điểm số ({{ studentResults.length }})</h2>
            <p class="meta-text">Theo dõi điểm số, XP và thời gian chơi của sinh viên trong trò chơi này.</p>
          </div>
          <button type="button" class="btn-secondary" :disabled="loading" @click="reload">
            Làm mới bảng điểm
          </button>
        </div>

        <p v-if="studentResults.length === 0" class="empty-state">
          Chưa có sinh viên nào tham gia trò chơi này.
        </p>
        <div v-else class="table-overflow" tabindex="0" role="region" aria-label="Bảng điểm sinh viên">
          <table>
            <thead>
              <tr>
                <th>Sinh viên</th>
                <th>Trạng thái</th>
                <th>Điểm</th>
                <th>XP</th>
                <th>Bắt đầu</th>
                <th>Hoàn thành</th>
                <th>Thời gian chơi</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in studentResults" :key="row.session_id">
                <td>
                  <strong>{{ row.student_name }}</strong>
                  <div v-if="row.student_email" class="meta-text">{{ row.student_email }}</div>
                </td>
                <td>{{ SESSION_STATUS_LABELS[row.status] ?? row.status }}</td>
                <td><strong>{{ row.total_score }}</strong></td>
                <td>{{ row.total_xp }}</td>
                <td>{{ formatDateTime(row.started_at) }}</td>
                <td>{{ formatDateTime(row.completed_at) }}</td>
                <td>{{ formatDuration(row.duration_seconds) }}</td>
              </tr>
            </tbody>
          </table>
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
          ? confirmAction === 'publish' ? 'Hủy bản nháp và xuất bản' : confirmAction === 'unpublish' ? 'Hủy bản nháp và đóng tạm thời' : 'Hủy bản nháp và lưu trữ'
          : confirmAction === 'publish' ? 'Xuất bản' : confirmAction === 'unpublish' ? 'Đóng tạm thời' : 'Lưu trữ'"
        :emphasis="confirmAction === 'publish' && !lifecycleDrafts.length ? 'primary' : 'danger'"
        :busy="pending === 'publish' || pending === 'unpublish' || pending === 'archive'"
        @confirm="executeLifecycleAction"
        @cancel="confirmAction = null"
      />
    </template>
  </AppLayout>
</template>

<style scoped>
.cohort-filter {
  padding: 0.4rem 0.65rem;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: #fff;
}
.class-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
}
.empty-class-box {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.75rem;
  border: 1px dashed var(--border);
  border-radius: 8px;
  margin-bottom: 0.9rem;
}
.outside-student-divider {
  border-top: 1px solid var(--border);
  padding-top: 1rem;
  margin-top: 0.5rem;
}
.outside-student-divider h3 {
  margin: 0 0 0.25rem;
  font-size: 1rem;
}
.selected-classes-summary {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.75rem;
  background: #f8fafc;
  border: 1px solid var(--border);
  border-radius: 8px;
  margin-bottom: 0.9rem;
}
.summary-label {
  font-size: 0.85rem;
  font-weight: 600;
  color: #334155;
}
.selected-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.selected-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.25rem 0.6rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 12%, #fff);
  border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
  font-size: 0.84rem;
}
.chip-remove {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 1rem;
  line-height: 1;
  padding: 0 0.1rem;
}
.class-checkbox-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 0.6rem;
  max-height: 280px;
  overflow-y: auto;
  padding: 0.25rem 0;
  margin-bottom: 0.9rem;
}
.class-checkbox-item {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #fff;
  cursor: pointer;
}
.class-checkbox-item.is-checked {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 6%, #fff);
}
.class-checkbox-item input[type='checkbox'] {
  margin-top: 0.2rem;
  flex: none;
}
.class-label {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}
.class-label small {
  color: var(--text-muted);
  font-size: 0.78rem;
}
.primary-tag {
  color: var(--accent) !important;
  font-weight: 600;
}
</style>
