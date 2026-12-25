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
  invalidMessage: 'Invalid course ID.',
  loadMessage: 'Unable to load course details.',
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
  isDirty.value ? 'unsaved course details' : '',
  newStudentId.value !== '' ? 'the student ID you entered' : '',
  newGame.title !== '' || newGame.description !== '' ? 'the new game draft' : '',
].filter(Boolean));
const archiveMessage = computed(() => {
  const effect = 'Archiving prevents new enrollments and preserves existing records.';
  if (!archiveDrafts.value.length) return effect;
  return `${effect}\n\nContinuing will discard ${archiveDrafts.value.join(', ')} only after archiving succeeds. Cancel to save or keep editing.`;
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
    saveMessage.value = 'Course updated.';
  }, (error) => {
    saveError.value = requestMessage(error, 'Failed to update course.');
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
    saveMessage.value = 'Course archived.';
  }, (error) => {
    showArchiveConfirm.value = false;
    saveError.value = requestMessage(error, 'Failed to archive course.');
  });
}

function handleEnrollStudent(): void {
  if (!canMutate.value || course.value?.status !== 'active') return;
  enrollError.value = null;
  enrollMessage.value = null;
  enrollFields.value = {};
  const idText = String(newStudentId.value).trim();
  const studentId = Number(idText);
  if (!/^\d+$/.test(idText) || !Number.isSafeInteger(studentId) || studentId <= 0) {
    enrollFields.value = { student_id: ['Enter a positive whole-number student ID.'] };
    return;
  }

  void mutate('enroll', ({ identity }) => coursesApi.enrollStudent(identity, studentId), ({ data: added }, snapshot) => {
    const items = snapshot.enrollments.filter((item) => item.id !== added.id);
    data.value = { ...snapshot, enrollments: [added, ...items] };
    newStudentId.value = '';
    studentQuery.value = '';
    studentStatus.value = 'all';
    studentPage.value = 1;
    enrollMessage.value = `Student #${added.student_id} enrolled.`;
  }, (error) => {
    enrollError.value = requestMessage(error, 'Unable to enroll student.');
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
    statusMessage.value = `Student #${updated.student_id} status changed to ${updated.status}.`;
  }, (error) => {
    statusError.value = {
      id: enrollment.id,
      message: validationErrors(error).status?.[0] ?? requestMessage(error, 'Unable to update enrollment status.'),
    };
  });
}

function handleCreateGame(): void {
  if (!canMutate.value || !showGameForm.value) return;
  gameError.value = null;
  gameFields.value = {};
  if (!newGame.title.trim()) {
    gameFields.value = { title: ['Enter a game title.'] };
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
    gameError.value = requestMessage(error, 'Unable to create game.');
    gameFields.value = validationErrors(error);
  });
}
</script>

<template>
  <AppLayout>
    <BreadcrumbNav :items="[
      { label: 'Courses', to: '/courses' },
      { label: course?.code ?? 'Course' },
    ]" />

    <p v-if="loading" class="card empty-state" role="status">Loading course…</p>
    <div v-else-if="loadError" class="error-banner">
      <p role="alert">{{ loadError }}</p>
      <button v-if="courseId !== null" type="button" class="btn-secondary" @click="reload">Retry</button>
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
      <nav class="section-nav" aria-label="Course sections">
        <a href="#course-overview">Overview</a>
        <a href="#course-games">Games <span>{{ games.length }}</span></a>
        <a href="#course-enrollments">Enrollments <span>{{ enrollments.length }}</span></a>
      </nav>

      <section id="course-overview" class="card" aria-labelledby="course-overview-title" tabindex="-1">
        <h2 id="course-overview-title" class="section-header">Course overview</h2>
        <p v-if="saveMessage" class="success-banner" role="status">{{ saveMessage }}</p>
        <p v-if="saveError" role="alert" class="error-banner">{{ saveError }}</p>
        <p v-if="pending === 'archive'" role="status">Archiving course…</p>

        <form aria-label="Course details" @submit.prevent="handleSaveCourse">
          <div class="form-grid">
            <FormField v-slot="{ input }" label="Course code" :error="fieldErrors.code?.[0]">
              <input v-bind="input" v-model="editForm.code" type="text" :disabled="!canMutate" />
            </FormField>
            <FormField v-slot="{ input }" label="Title" :error="fieldErrors.title?.[0]">
              <input v-bind="input" v-model="editForm.title" type="text" :disabled="!canMutate" />
            </FormField>
          </div>
          <FormField v-slot="{ input }" label="Description" :error="fieldErrors.description?.[0]">
            <textarea v-bind="input" v-model="editForm.description" rows="2" :disabled="!canMutate" />
          </FormField>
          <button type="submit" class="btn-primary" :disabled="!canMutate || !isDirty">
            {{ pending === 'save' ? 'Saving…' : 'Save changes' }}
          </button>
        </form>
      </section>

      <section id="course-games" class="card" aria-labelledby="course-games-title" tabindex="-1">
        <div class="section-header">
          <h2 id="course-games-title">Escape-room games</h2>
          <button type="button" class="btn-secondary" :disabled="!canMutate"
            :aria-expanded="showGameForm" @click="showGameForm ? showGameForm = false : openGameForm()">
            {{ showGameForm ? 'Close form' : newGame.title || newGame.description ? 'Resume game draft' : '+ New game' }}
          </button>
        </div>

        <form v-if="showGameForm" class="subform" aria-label="New game" @submit.prevent="handleCreateGame">
          <p v-if="gameError" role="alert" class="error-banner">{{ gameError }}</p>
          <div class="form-grid">
            <FormField v-slot="{ input }" label="Game title" :error="gameFields.title?.[0]">
              <input ref="gameTitleInput" v-bind="input" v-model="newGame.title" type="text" :disabled="!canMutate" />
            </FormField>
            <FormField v-slot="{ input }" label="Description" :error="gameFields.description?.[0]">
              <input v-bind="input" v-model="newGame.description" type="text" :disabled="!canMutate" />
            </FormField>
          </div>
          <button type="submit" class="btn-primary" :disabled="!canMutate">
            {{ pending === 'game' ? 'Creating…' : 'Create draft game' }}
          </button>
        </form>

        <div v-if="games.length" class="toolbar filters">
          <CatalogSearch v-model="gameQuery" label="Search course games" placeholder="Search games" />
          <select v-model="gameStatus" aria-label="Filter course games by status">
            <option value="all">All statuses</option><option value="draft">Draft</option>
            <option value="published">Published</option><option value="archived">Archived</option>
          </select>
        </div>
        <p v-if="!filteredGames.length" class="empty-state">
          {{ games.length ? 'No games match these filters.' : 'No games in this course yet.' }}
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
              :aria-label="`Open builder for ${game.title}`">
              Open Builder →
            </RouterLink>
          </article>
        </div>
        <ListPagination v-model="gamePage" label="Course game pages" :pages="gameList.pageCount.value"
          :total="gameList.count.value" :start="gameList.start.value" :end="gameList.end.value" />
      </section>

      <section id="course-enrollments" class="card" aria-labelledby="course-enrollments-title" tabindex="-1">
        <h2 id="course-enrollments-title">Student enrollments</h2>
        <p v-if="enrollError" role="alert" class="error-banner">{{ enrollError }}</p>
        <p v-if="enrollMessage" role="status" class="success-banner">{{ enrollMessage }}</p>
        <form class="inline-form enrollment-form" aria-label="Add student" @submit.prevent="handleEnrollStudent">
          <FormField v-slot="{ input }" label="Student User ID" :error="enrollFields.student_id?.[0]"
            :hint="course.status === 'archived'
              ? 'This archived course is closed to new enrollments.'
              : 'Enter the numeric ID of an existing EduQuest student account.'">
            <input v-bind="input" v-model="newStudentId" type="text" name="student_id" inputmode="numeric"
              :readonly="course.status === 'archived'" :disabled="course.status === 'active' && !canMutate" />
          </FormField>
          <button type="submit" class="btn-primary" :disabled="!canMutate || course.status === 'archived'">
            {{ pending === 'enroll' ? 'Enrolling…' : 'Enroll student' }}
          </button>
        </form>

        <div v-if="enrollments.length" class="toolbar filters">
          <CatalogSearch v-model="studentQuery" label="Search enrollments by student ID" placeholder="Find a student ID" />
          <select v-model="studentStatus" aria-label="Filter enrollments by status">
            <option value="all">All statuses</option><option value="active">Active</option>
            <option value="inactive">Inactive</option><option value="removed">Removed</option>
          </select>
        </div>
        <p v-if="pending === 'enrollment-status'" role="status">Updating enrollment status…</p>
        <p v-if="statusMessage" role="status" class="success-banner">{{ statusMessage }}</p>
        <p v-if="statusError && !studentList.visible.value.some((item) => item.id === statusError?.id)"
          role="alert" class="error-banner">{{ statusError.message }}</p>
        <p v-if="!filteredEnrollments.length" class="empty-state">
          {{ enrollments.length ? 'No enrollments match these filters.' : 'No students enrolled yet.' }}
        </p>
        <div v-else class="table-overflow" tabindex="0" role="region" aria-label="Enrollment records">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">Student ID</th>
                <th scope="col">Status</th>
                <th scope="col">Change status</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in studentList.visible.value" :key="item.id">
                <td>#{{ item.student_id }}</td>
                <td><StatusBadge :status="item.status" /></td>
                <td>
                  <select :value="item.status" aria-label="Enrollment status" :aria-describedby="statusError?.id === item.id ? `enrollment-error-${item.id}` : undefined"
                    :aria-invalid="statusError?.id === item.id || undefined" :disabled="!canMutate"
                    @change="handleEnrollmentStatusChange(item, $event)">
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="removed">Removed</option>
                  </select>
                  <p v-if="statusError?.id === item.id" :id="`enrollment-error-${item.id}`" class="field-err" role="alert">
                    {{ statusError.message }}
                  </p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <ListPagination v-model="studentPage" label="Enrollment pages" :pages="studentList.pageCount.value"
          :total="studentList.count.value" :start="studentList.start.value" :end="studentList.end.value" />
      </section>

      <section v-if="course.status === 'active'" class="card danger-section" aria-label="Archive course">
        <div>
          <h2>Archive course</h2>
          <p class="meta-text">Close the course to new enrollments.</p>
        </div>
        <button type="button" class="btn-danger-sm" data-testid="archive-course-btn"
          :disabled="!canMutate" @click="showArchiveConfirm = true">Archive course</button>
      </section>

      <ConfirmDialog
        :open="showArchiveConfirm"
        title="Archive course"
        :message="archiveMessage"
        :confirm-label="archiveDrafts.length ? 'Discard and archive' : 'Archive course'"
        :busy="pending === 'archive'"
        @confirm="handleArchiveCourse"
        @cancel="showArchiveConfirm = false"
      />
    </template>
  </AppLayout>
</template>