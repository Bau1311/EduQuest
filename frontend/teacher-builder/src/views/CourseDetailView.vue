<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { coursesApi } from '../api/courses';
import { gamesApi } from '../api/games';
import AppLayout from '../components/AppLayout.vue';
import BreadcrumbNav from '../components/BreadcrumbNav.vue';
import CatalogSearch from '../components/CatalogSearch.vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import FormField from '../components/FormField.vue';
import ListPagination from '../components/ListPagination.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { useListPage } from '../composables/useListPage';
import { requestMessage, routeId, useResourceRequest, validationErrors } from '../composables/useResourceRequest';
import { useUnsavedGuard } from '../composables/useUnsavedGuard';
import { vi } from '../i18n';
import type { Course, Enrollment, EnrollmentStatus, GameStatus } from '../types/api';

const route = useRoute();
const courseId = computed(() => routeId(route.params.courseId));
const editForm = reactive({ code: '', title: '', description: '' });
const newGame = reactive({ title: '', description: '' });
const newStudentId = ref('');
const showArchiveConfirm = ref(false);
const showGameForm = ref(false);
const gameTitleInput = ref<HTMLInputElement | null>(null);
let openedGameIntent: number | null = null;
const saveMessage = ref<string | null>(null);
const saveError = ref<string | null>(null);
const enrollError = ref<string | null>(null);
const enrollMessage = ref<string | null>(null);
const statusError = ref<{ id: number; message: string } | null>(null);
const statusMessage = ref<string | null>(null);
const gameError = ref<string | null>(null);
const fieldErrors = ref<Record<string, string[]>>({});
const enrollFields = ref<Record<string, string[]>>({});
const gameFields = ref<Record<string, string[]>>({});
const gameQuery = ref('');
const gameStatus = ref<GameStatus | 'all'>('all');
const studentQuery = ref('');
const studentStatus = ref<EnrollmentStatus | 'all'>('all');

function fillCourse(course: Course): void {
  editForm.code = course.code;
  editForm.title = course.title;
  editForm.description = course.description ?? '';
}

function courseChanged(course: Course): boolean {
  return editForm.code !== course.code ||
    editForm.title !== course.title ||
    editForm.description !== (course.description ?? '');
}

const { data, loading, loadError, pending, canMutate, reload, mutate } = useResourceRequest(courseId, {
  invalidMessage: vi.course.invalidId,
  loadMessage: vi.course.unableToLoad,
  async load(id, signal) {
    const [course, enrollments, games] = await Promise.all([
      coursesApi.get(id, signal),
      coursesApi.listEnrollments(id, signal),
      gamesApi.listByCourse(id, signal),
    ]);
    if (course.data.id !== id) throw new Error('Unexpected course identity');
    return { course: course.data, enrollments, games };
  },
  loaded(current, previous) {
    if (!previous || !courseChanged(previous.course)) fillCourse(current.course);
  },
  reset() {
    Object.assign(editForm, { code: '', title: '', description: '' });
    Object.assign(newGame, { title: '', description: '' });
    newStudentId.value = '';
    showArchiveConfirm.value = false;
    showGameForm.value = false;
    openedGameIntent = null;
    saveMessage.value = saveError.value = enrollError.value = gameError.value = null;
    enrollMessage.value = statusMessage.value = null;
    statusError.value = null;
    fieldErrors.value = enrollFields.value = gameFields.value = {};
    gameQuery.value = studentQuery.value = '';
    gameStatus.value = studentStatus.value = 'all';
  },
});

const course = computed(() => data.value?.course);
const enrollments = computed(() => data.value?.enrollments ?? []);
const games = computed(() => data.value?.games ?? []);
const filteredGames = computed(() => games.value.filter((game) =>
  (gameStatus.value === 'all' || game.status === gameStatus.value) &&
  game.title.toLowerCase().includes(gameQuery.value.trim().toLowerCase()),
));
const filteredEnrollments = computed(() => enrollments.value.filter((enrollment) =>
  (studentStatus.value === 'all' || enrollment.status === studentStatus.value) &&
  String(enrollment.student_id).includes(studentQuery.value.trim().replace(/^#/, '')),
));
const gameList = useListPage(filteredGames);
const studentList = useListPage(filteredEnrollments);
const gamePage = gameList.page;
const studentPage = studentList.page;
watch([gameQuery, gameStatus, courseId], () => { gamePage.value = 1; });
watch([studentQuery, studentStatus, courseId], () => { studentPage.value = 1; });
const isDirty = computed(() => course.value !== undefined && courseChanged(course.value));
const archiveDrafts = computed(() => [
  isDirty.value ? 'thông tin khóa học chưa lưu' : '',
  newStudentId.value !== '' ? 'mã học sinh vừa nhập' : '',
  newGame.title !== '' || newGame.description !== '' ? 'bản nháp trò chơi mới' : '',
].filter(Boolean));
const archiveMessage = computed(() => {
  const effect = vi.course.archiveConfirmMessage;
  if (!archiveDrafts.value.length) return effect;
  return `${effect}\n\nNếu tiếp tục, ${archiveDrafts.value.join(', ')} sẽ bị hủy sau khi lưu trữ thành công. Nhấn Hủy để lưu hoặc tiếp tục chỉnh sửa.`;
});
useUnsavedGuard(computed(() => archiveDrafts.value.length > 0));

async function openGameForm(): Promise<void> {
  showGameForm.value = true;
  await nextTick();
  gameTitleInput.value?.focus();
}

watch([courseId, () => route.query.createGame, canMutate], ([id, intent, ready]) => {
  if (intent !== '1') {
    openedGameIntent = null;
    return;
  }
  if (id !== null && ready && openedGameIntent !== id) {
    openedGameIntent = id;
    void openGameForm();
  }
});

function handleSaveCourse(): void {
  if (!canMutate.value || !isDirty.value) return;
  saveError.value = saveMessage.value = null;
  fieldErrors.value = {};
  void mutate('save', ({ identity }) => coursesApi.update(identity, {
    code: editForm.code.trim(),
    title: editForm.title.trim(),
    description: editForm.description.trim() || null,
  }), ({ data: updated }, snapshot) => {
    data.value = { ...snapshot, course: updated };
    fillCourse(updated);
    saveMessage.value = vi.course.saved;
  }, (error) => {
    saveError.value = requestMessage(error, vi.course.unableToSave);
    fieldErrors.value = validationErrors(error);
  });
}

function handleArchiveCourse(): void {
  if (!canMutate.value || !showArchiveConfirm.value || course.value?.status !== 'active') return;
  saveError.value = saveMessage.value = null;
  void mutate('archive', ({ identity }) => coursesApi.archive(identity), ({ data: updated }, snapshot) => {
    data.value = { ...snapshot, course: updated };
    fillCourse(updated);
    Object.assign(newGame, { title: '', description: '' });
    newStudentId.value = '';
    showGameForm.value = false;
    fieldErrors.value = enrollFields.value = gameFields.value = {};
    enrollError.value = gameError.value = null;
    showArchiveConfirm.value = false;
    saveMessage.value = vi.course.archivedSuccess;
  }, (error) => {
    showArchiveConfirm.value = false;
    saveError.value = requestMessage(error, vi.course.unableToArchive);
  });
}

function handleEnrollStudent(): void {
  if (!canMutate.value || course.value?.status !== 'active') return;
  enrollError.value = null;
  enrollMessage.value = null;
  enrollFields.value = {};
  const idText = String(newStudentId.value).trim();
  const isEmail = idText.includes('@');
  const studentId = Number(idText);
  if (!isEmail && (!/^\d+$/.test(idText) || !Number.isSafeInteger(studentId) || studentId <= 0)) {
    enrollFields.value = { student_id: ['Vui lòng nhập email sinh viên hoặc mã số nguyên dương.'] };
    return;
  }

  const enrollPayload = isEmail ? { student_email: idText } : studentId;
  void mutate('enroll', ({ identity }) => coursesApi.enrollStudent(identity, enrollPayload), ({ data: added }, snapshot) => {
    const items = snapshot.enrollments.filter((item) => item.id !== added.id);
    data.value = { ...snapshot, enrollments: [added, ...items] };
    newStudentId.value = '';
    studentQuery.value = '';
    studentStatus.value = 'all';
    studentPage.value = 1;
    enrollMessage.value = `Đã thêm học sinh ${added.student_name ?? `#${added.student_id}`} vào khóa học.`;
  }, (error) => {
    enrollError.value = requestMessage(error, vi.course.unableToEnroll);
    enrollFields.value = validationErrors(error);
  });
}

function handleEnrollmentStatusChange(enrollment: Enrollment, event: Event): void {
  const select = event.target as HTMLSelectElement;
  const status = select.value as EnrollmentStatus;
  select.value = enrollment.status;
  if (!canMutate.value || status === enrollment.status ||
      !enrollments.value.some((item) => item === enrollment)) return;
  statusError.value = null;
  statusMessage.value = null;

  void mutate('enrollment-status', ({ identity }) =>
    coursesApi.updateEnrollmentStatus(identity, enrollment.id, status),
  ({ data: updated }, snapshot) => {
    data.value = {
      ...snapshot,
      enrollments: snapshot.enrollments.map((item) => item.id === updated.id ? updated : item),
    };
    statusMessage.value = `Trạng thái học sinh #${updated.student_id} đã chuyển thành ${vi.status[updated.status] ?? updated.status}.`;
  }, (error) => {
    statusError.value = {
      id: enrollment.id,
      message: validationErrors(error).status?.[0] ?? requestMessage(error, 'Không thể cập nhật trạng thái học sinh.'),
    };
  });
}

function handleCreateGame(): void {
  if (!canMutate.value || !showGameForm.value) return;
  gameError.value = null;
  gameFields.value = {};
  if (!newGame.title.trim()) {
    gameFields.value = { title: ['Vui lòng nhập tên trò chơi.'] };
    return;
  }

  void mutate('game', ({ identity }) => gamesApi.create(identity, {
    title: newGame.title.trim(),
    description: newGame.description.trim() || null,
  }), ({ data: added }, snapshot) => {
    const items = snapshot.games.filter((game) => game.id !== added.id);
    data.value = { ...snapshot, games: [added, ...items] };
    Object.assign(newGame, { title: '', description: '' });
    showGameForm.value = false;
    gameQuery.value = '';
    gameStatus.value = 'all';
    gamePage.value = 1;
  }, (error) => {
    gameError.value = requestMessage(error, vi.course.unableToCreateGame);
    gameFields.value = validationErrors(error);
  });
}
</script>

<template>
  <AppLayout>
    <BreadcrumbNav :items="[
      { label: vi.nav.courses, to: '/courses' },
      { label: course?.code ?? 'Khóa học' },
    ]" />

    <p v-if="loading" class="card empty-state" role="status">{{ vi.course.loading }}</p>
    <div v-else-if="loadError" class="error-banner">
      <p role="alert">{{ loadError }}</p>
      <button v-if="courseId !== null" type="button" class="btn-secondary" @click="reload">{{ vi.common.retry }}</button>
    </div>

    <template v-else-if="course">
      <header class="page-header">
        <div>
          <div class="title-wrap">
            <h1>{{ course.title }}</h1>
            <StatusBadge :status="course.status" />
          </div>
          <p>{{ course.code }}</p>
        </div>
      </header>
      <nav class="section-nav" aria-label="Các mục trong khóa học">
        <a href="#course-overview">Tổng quan</a>
        <a href="#course-games">Trò chơi <span>{{ games.length }}</span></a>
        <a href="#course-enrollments">Học sinh <span>{{ enrollments.length }}</span></a>
      </nav>

      <section id="course-overview" class="card" aria-labelledby="course-overview-title" tabindex="-1">
        <h2 id="course-overview-title" class="section-header">{{ vi.course.detailsHeading }}</h2>
        <p v-if="saveMessage" class="success-banner" role="status">{{ saveMessage }}</p>
        <p v-if="saveError" role="alert" class="error-banner">{{ saveError }}</p>
        <p v-if="pending === 'archive'" role="status">{{ vi.course.archiving }}</p>

        <form aria-label="Thông tin khóa học" @submit.prevent="handleSaveCourse">
          <div class="form-grid">
            <FormField v-slot="{ input }" :label="vi.dashboard.courseCode" :error="fieldErrors.code?.[0]">
              <input v-bind="input" v-model="editForm.code" type="text" :disabled="!canMutate" />
            </FormField>
            <FormField v-slot="{ input }" :label="vi.dashboard.courseTitle" :error="fieldErrors.title?.[0]">
              <input v-bind="input" v-model="editForm.title" type="text" :disabled="!canMutate" />
            </FormField>
          </div>
          <FormField v-slot="{ input }" :label="vi.dashboard.description" :error="fieldErrors.description?.[0]">
            <textarea v-bind="input" v-model="editForm.description" rows="2" :disabled="!canMutate" />
          </FormField>
          <button type="submit" class="btn-primary" :disabled="!canMutate || !isDirty">
            {{ pending === 'save' ? vi.common.saving : vi.course.saveDetails }}
          </button>
        </form>
      </section>

      <section id="course-games" class="card" aria-labelledby="course-games-title" tabindex="-1">
        <div class="section-header">
          <h2 id="course-games-title">{{ vi.course.gamesHeading }}</h2>
          <button type="button" class="btn-secondary" :disabled="!canMutate"
            :aria-expanded="showGameForm" @click="showGameForm ? showGameForm = false : openGameForm()">
            {{ showGameForm ? 'Đóng biểu mẫu' : newGame.title || newGame.description ? 'Tiếp tục bản nháp trò chơi' : '+ Tạo trò chơi mới' }}
          </button>
        </div>

        <form v-if="showGameForm" class="subform" aria-label="Trò chơi mới" @submit.prevent="handleCreateGame">
          <p v-if="gameError" role="alert" class="error-banner">{{ gameError }}</p>
          <div class="form-grid">
            <FormField v-slot="{ input }" :label="vi.course.gameTitle" :error="gameFields.title?.[0]">
              <input ref="gameTitleInput" v-bind="input" v-model="newGame.title" type="text" :disabled="!canMutate" />
            </FormField>
            <FormField v-slot="{ input }" :label="vi.dashboard.description" :error="gameFields.description?.[0]">
              <input v-bind="input" v-model="newGame.description" type="text" :disabled="!canMutate" />
            </FormField>
          </div>
          <button type="submit" class="btn-primary" :disabled="!canMutate">
            {{ pending === 'game' ? vi.course.creatingGame : 'Tạo bản nháp trò chơi' }}
          </button>
        </form>

        <div v-if="games.length" class="toolbar filters">
          <CatalogSearch v-model="gameQuery" label="Tìm trò chơi trong khóa học" placeholder="Tìm trò chơi" />
          <select v-model="gameStatus" aria-label="Lọc trò chơi theo trạng thái">
            <option value="all">Tất cả trạng thái</option><option value="draft">{{ vi.status.draft }}</option>
            <option value="published">{{ vi.status.published }}</option><option value="archived">{{ vi.status.archived }}</option>
          </select>
        </div>
        <p v-if="!filteredGames.length" class="empty-state">
          {{ games.length ? 'Không có trò chơi nào khớp bộ lọc.' : vi.course.noGames }}
        </p>
        <div v-else class="list-stack">
          <article v-for="game in gameList.visible.value" :key="game.id" class="item-row">
            <div>
              <div class="title-wrap">
                <strong>{{ game.title }}</strong>
                <StatusBadge :status="game.status" />
                <span class="meta-text">v{{ game.version }}</span>
              </div>
              <p v-if="game.description" class="meta-text">{{ game.description }}</p>
            </div>
            <RouterLink :to="{ name: 'game-workspace', params: { gameId: game.id } }" class="btn-link"
              :aria-label="`Mở trình thiết kế cho ${game.title}`">
              Mở trình thiết kế →
            </RouterLink>
          </article>
        </div>
        <ListPagination v-model="gamePage" label="Phân trang trò chơi trong khóa học" :pages="gameList.pageCount.value"
          :total="gameList.count.value" :start="gameList.start.value" :end="gameList.end.value" />
      </section>

      <section id="course-enrollments" class="card" aria-labelledby="course-enrollments-title" tabindex="-1">
        <h2 id="course-enrollments-title">{{ vi.course.enrollmentsHeading }}</h2>
        <p v-if="enrollError" role="alert" class="error-banner">{{ enrollError }}</p>
        <p v-if="enrollMessage" role="status" class="success-banner">{{ enrollMessage }}</p>
        <form class="inline-form enrollment-form" aria-label="Thêm học sinh" @submit.prevent="handleEnrollStudent">
          <FormField v-slot="{ input }" :label="vi.course.studentIdLabel" :error="enrollFields.student_id?.[0]"
            :hint="course.status === 'archived'
              ? 'Khóa học đã lưu trữ không nhận thêm học sinh mới.'
              : 'Nhập mã số (ID) tài khoản học sinh EduQuest hiện có (VD: 2).'">
            <input v-bind="input" v-model="newStudentId" type="text" name="student_id" inputmode="numeric"
              :readonly="course.status === 'archived'" :disabled="course.status === 'active' && !canMutate" />
          </FormField>
          <button type="submit" class="btn-primary" :disabled="!canMutate || course.status === 'archived'">
            {{ pending === 'enroll' ? vi.course.enrolling : vi.course.enrollBtn }}
          </button>
        </form>

        <div v-if="enrollments.length" class="toolbar filters">
          <CatalogSearch v-model="studentQuery" label="Tìm học sinh theo mã ID" placeholder="Nhập mã học sinh" />
          <select v-model="studentStatus" aria-label="Lọc danh sách học sinh theo trạng thái">
            <option value="all">Tất cả trạng thái</option><option value="active">{{ vi.status.active }}</option>
            <option value="inactive">{{ vi.status.inactive }}</option><option value="removed">{{ vi.status.removed }}</option>
          </select>
        </div>
        <p v-if="pending === 'enrollment-status'" role="status">Đang cập nhật trạng thái học sinh…</p>
        <p v-if="statusMessage" role="status" class="success-banner">{{ statusMessage }}</p>
        <p v-if="statusError && !studentList.visible.value.some((item) => item.id === statusError?.id)"
          role="alert" class="error-banner">{{ statusError.message }}</p>
        <p v-if="!filteredEnrollments.length" class="empty-state">
          {{ enrollments.length ? 'Không có học sinh nào khớp bộ lọc.' : vi.course.noEnrollments }}
        </p>
        <div v-else class="table-overflow" tabindex="0" role="region" aria-label="Danh sách học sinh">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">Mã học sinh</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Đổi trạng thái</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in studentList.visible.value" :key="item.id">
                <td>
                  <strong>#{{ item.student_id }}</strong>
                  <template v-if="item.student_name"> — {{ item.student_name }}</template>
                  <div v-if="item.student_email" class="meta-text">{{ item.student_email }}</div>
                </td>
                <td><StatusBadge :status="item.status" /></td>
                <td>
                  <select :value="item.status" aria-label="Trạng thái học sinh" :aria-describedby="statusError?.id === item.id ? `enrollment-error-${item.id}` : undefined"
                    :aria-invalid="statusError?.id === item.id || undefined" :disabled="!canMutate"
                    @change="handleEnrollmentStatusChange(item, $event)">
                    <option value="active">{{ vi.status.active }}</option>
                    <option value="inactive">{{ vi.status.inactive }}</option>
                    <option value="removed">{{ vi.status.removed }}</option>
                  </select>
                  <p v-if="statusError?.id === item.id" :id="`enrollment-error-${item.id}`" class="field-err" role="alert">
                    {{ statusError.message }}
                  </p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <ListPagination v-model="studentPage" label="Phân trang danh sách học sinh" :pages="studentList.pageCount.value"
          :total="studentList.count.value" :start="studentList.start.value" :end="studentList.end.value" />
      </section>

      <section v-if="course.status === 'active'" class="card danger-section" aria-label="Lưu trữ khóa học">
        <div>
          <h2>{{ vi.course.archiveCourse }}</h2>
          <p class="meta-text">Đóng khóa học, không nhận thêm học sinh mới.</p>
        </div>
        <button type="button" class="btn-danger-sm" data-testid="archive-course-btn"
          :disabled="!canMutate" @click="showArchiveConfirm = true">{{ vi.course.archiveCourse }}</button>
      </section>

      <ConfirmDialog
        :open="showArchiveConfirm"
        :title="vi.course.archiveConfirmTitle"
        :message="archiveMessage"
        :confirm-label="archiveDrafts.length ? 'Hủy bản nháp và lưu trữ' : vi.course.archiveCourse"
        :busy="pending === 'archive'"
        @confirm="handleArchiveCourse"
        @cancel="showArchiveConfirm = false"
      />
    </template>
  </AppLayout>
</template>