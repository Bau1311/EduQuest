<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { coursesApi } from '../api/courses';
import { gamesApi } from '../api/games';
import AppLayout from '../components/AppLayout.vue';
import BreadcrumbNav from '../components/BreadcrumbNav.vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { requestMessage, routeId, useResourceRequest, validationErrors } from '../composables/useResourceRequest';
import { useUnsavedGuard } from '../composables/useUnsavedGuard';
import type { Course, Enrollment, EnrollmentStatus } from '../types/api';

const route = useRoute();
const courseId = computed(() => routeId(route.params.courseId));
const editForm = reactive({ code: '', title: '', description: '' });
const newGame = reactive({ title: '', description: '' });
const newStudentId = ref('');
const showArchiveConfirm = ref(false);
const showGameForm = ref(false);
const saveMessage = ref<string | null>(null);
const saveError = ref<string | null>(null);
const enrollError = ref<string | null>(null);
const gameError = ref<string | null>(null);
const fieldErrors = ref<Record<string, string[]>>({});
const enrollFields = ref<Record<string, string[]>>({});
const gameFields = ref<Record<string, string[]>>({});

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
    saveMessage.value = saveError.value = enrollError.value = gameError.value = null;
    fieldErrors.value = enrollFields.value = gameFields.value = {};
  },
});

const course = computed(() => data.value?.course);
const enrollments = computed(() => data.value?.enrollments ?? []);
const games = computed(() => data.value?.games ?? []);
const isDirty = computed(() => course.value !== undefined && courseChanged(course.value));
useUnsavedGuard(computed(() =>
  isDirty.value || newStudentId.value !== '' ||
  newGame.title !== '' || newGame.description !== '',
));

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
  showArchiveConfirm.value = false;
  saveError.value = saveMessage.value = null;
  void mutate('archive', ({ identity }) => coursesApi.archive(identity), ({ data: updated }, snapshot) => {
    data.value = { ...snapshot, course: updated };
    saveMessage.value = 'Course archived.';
  }, (error) => {
    saveError.value = requestMessage(error, 'Failed to archive course.');
  });
}

function handleEnrollStudent(): void {
  if (!canMutate.value || course.value?.status !== 'active') return;
  enrollError.value = null;
  enrollFields.value = {};
  const studentId = Number(newStudentId.value);
  if (!Number.isSafeInteger(studentId) || studentId <= 0) {
    enrollError.value = 'Enter a valid positive numeric student ID.';
    return;
  }

  void mutate('enroll', ({ identity }) => coursesApi.enrollStudent(identity, studentId), ({ data: added }, snapshot) => {
    const items = snapshot.enrollments.filter((item) => item.id !== added.id);
    data.value = { ...snapshot, enrollments: [added, ...items] };
    newStudentId.value = '';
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
  enrollError.value = null;
  enrollFields.value = {};

  void mutate('enrollment-status', ({ identity }) =>
    coursesApi.updateEnrollmentStatus(identity, enrollment.id, status),
  ({ data: updated }, snapshot) => {
    data.value = {
      ...snapshot,
      enrollments: snapshot.enrollments.map((item) => item.id === updated.id ? updated : item),
    };
  }, (error) => {
    enrollError.value = validationErrors(error).status?.[0] ??
      requestMessage(error, 'Unable to update enrollment status.');
  });
}

function handleCreateGame(): void {
  if (!canMutate.value || !showGameForm.value) return;
  gameError.value = null;
  gameFields.value = {};
  if (!newGame.title.trim()) {
    gameError.value = 'Game title is required.';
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
  }, (error) => {
    gameError.value = requestMessage(error, 'Unable to create game.');
    gameFields.value = validationErrors(error);
  });
}
</script>

<template>
  <AppLayout>
    <BreadcrumbNav
      :items="[
        { label: 'Dashboard', to: '/' },
        { label: course ? `${course.code} — ${course.title}` : 'Course' },
      ]"
    />

    <p v-if="loading" role="status">Loading course...</p>
    <div v-else-if="loadError" class="error-banner">
      <p role="alert">{{ loadError }}</p>
      <button v-if="courseId !== null" type="button" class="btn-secondary" @click="reload">Retry</button>
    </div>

    <template v-else-if="course">
      <section class="card">
        <div class="section-header">
          <div class="title-wrap">
            <h1>{{ course.title }}</h1>
            <StatusBadge :status="course.status" />
          </div>
          <button
            v-if="course.status === 'active'"
            type="button"
            class="btn-danger"
            data-testid="archive-course-btn"
            :disabled="!canMutate"
            @click="showArchiveConfirm = true"
          >
            Archive Course
          </button>
        </div>

        <p v-if="saveMessage" class="success-banner">{{ saveMessage }}</p>
        <p v-if="saveError" role="alert" class="error-banner">{{ saveError }}</p>
        <p v-if="pending === 'archive'" role="status">Archiving course…</p>

        <form @submit.prevent="handleSaveCourse">
          <div class="form-grid">
            <label>
              <span>Course Code</span>
              <input v-model="editForm.code" type="text" :disabled="!canMutate" />
              <small v-if="fieldErrors.code" class="field-err">{{ fieldErrors.code[0] }}</small>
            </label>
            <label>
              <span>Title</span>
              <input v-model="editForm.title" type="text" :disabled="!canMutate" />
              <small v-if="fieldErrors.title" class="field-err">{{ fieldErrors.title[0] }}</small>
            </label>
          </div>
          <label class="full-field">
            <span>Description</span>
            <textarea v-model="editForm.description" rows="2" :disabled="!canMutate" />
            <small v-if="fieldErrors.description" class="field-err">{{ fieldErrors.description[0] }}</small>
          </label>
          <div class="form-actions">
            <button type="submit" class="btn-primary" :disabled="!canMutate || !isDirty">
              {{ pending === 'save' ? 'Saving...' : 'Save Changes' }}
            </button>
          </div>
        </form>
      </section>

      <section class="card">
        <div class="section-header">
          <h2>Escape-Room Games</h2>
          <button type="button" class="btn-primary" :disabled="!canMutate" @click="showGameForm = !showGameForm">
            {{ showGameForm ? 'Cancel' : '+ New Game' }}
          </button>
        </div>

        <form v-if="showGameForm" class="subform" @submit.prevent="handleCreateGame">
          <p v-if="gameError" role="alert" class="error-banner">{{ gameError }}</p>
          <div class="form-grid">
            <label>
              <span>Game Title *</span>
              <input v-model="newGame.title" type="text" placeholder="The Cipher Lab" :disabled="!canMutate" />
              <small v-if="gameFields.title" class="field-err">{{ gameFields.title[0] }}</small>
            </label>
            <label>
              <span>Description</span>
              <input v-model="newGame.description" type="text" placeholder="Optional intro" :disabled="!canMutate" />
              <small v-if="gameFields.description" class="field-err">{{ gameFields.description[0] }}</small>
            </label>
          </div>
          <button type="submit" class="btn-primary" :disabled="!canMutate">
            {{ pending === 'game' ? 'Creating...' : 'Create Draft Game' }}
          </button>
        </form>

        <p v-if="games.length === 0" class="empty-state">No games in this course yet.</p>
        <div v-else class="list-stack">
          <article v-for="game in games" :key="game.id" class="item-row">
            <div>
              <div class="title-wrap">
                <strong>{{ game.title }}</strong>
                <StatusBadge :status="game.status" />
                <span class="meta-text">v{{ game.version }}</span>
              </div>
              <p v-if="game.description" class="meta-text">{{ game.description }}</p>
            </div>
            <RouterLink :to="`/games/${game.id}`" class="btn-link">
              Open Builder →
            </RouterLink>
          </article>
        </div>
      </section>

      <section class="card">
        <h2>Student Enrollments</h2>
        <p v-if="enrollError" role="alert" class="error-banner">{{ enrollError }}</p>
        <p v-if="pending === 'enrollment-status'" role="status">Updating enrollment…</p>
        <form class="inline-form" @submit.prevent="handleEnrollStudent">
          <input
            v-model="newStudentId"
            type="number"
            min="1"
            placeholder="Student User ID"
            aria-label="Student ID"
            :disabled="!canMutate || course.status === 'archived'"
          />
          <small v-if="enrollFields.student_id" class="field-err">{{ enrollFields.student_id[0] }}</small>
          <button type="submit" class="btn-primary" :disabled="!canMutate || course.status === 'archived'">
            {{ pending === 'enroll' ? 'Enrolling...' : 'Enroll Student' }}
          </button>
        </form>

        <p v-if="enrollments.length === 0" class="empty-state">No students enrolled yet.</p>
        <table v-else class="data-table">
          <thead>
            <tr>
              <th>Student ID</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in enrollments" :key="item.id">
              <td>#{{ item.student_id }}</td>
              <td><StatusBadge :status="item.status" /></td>
              <td>
                <select
                  :value="item.status"
                  aria-label="Enrollment status"
                  :disabled="!canMutate"
                  @change="handleEnrollmentStatusChange(item, $event)"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="removed">Removed</option>
                </select>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <ConfirmDialog
        :open="showArchiveConfirm"
        title="Archive Course"
        message="Archiving this course prevents new enrollments. Existing records remain preserved."
        confirm-label="Archive Course"
        :busy="pending === 'archive'"
        @confirm="handleArchiveCourse"
        @cancel="showArchiveConfirm = false"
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
.title-wrap {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1rem;
  margin-bottom: 0.75rem;
}
.form-grid label,
.full-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.form-grid input,
.full-field textarea,
.inline-form input,
.data-table select {
  padding: 0.45rem 0.65rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}
.form-actions {
  margin-top: 0.75rem;
}
.subform {
  padding: 1rem;
  background: #f8fafc;
  border-radius: 6px;
  margin-bottom: 1rem;
}
.inline-form {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1rem;
}
.list-stack {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}
.item-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.85rem;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
}
.data-table {
  width: 100%;
  border-collapse: collapse;
}
.data-table th,
.data-table td {
  text-align: left;
  padding: 0.6rem;
  border-bottom: 1px solid #e2e8f0;
}
.btn-primary {
  padding: 0.45rem 0.9rem;
  border: none;
  background: #2563eb;
  color: #fff;
  border-radius: 6px;
  cursor: pointer;
}
.btn-danger {
  padding: 0.45rem 0.9rem;
  border: none;
  background: #dc2626;
  color: #fff;
  border-radius: 6px;
  cursor: pointer;
}
.btn-link {
  color: #2563eb;
  text-decoration: none;
  font-weight: 500;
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
.field-err {
  color: #dc2626;
}
.meta-text,
.empty-state {
  color: #64748b;
  font-size: 0.9rem;
}
</style>
