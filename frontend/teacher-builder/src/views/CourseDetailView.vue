<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ApiClientError } from '../api/client';
import { coursesApi } from '../api/courses';
import { gamesApi } from '../api/games';
import AppLayout from '../components/AppLayout.vue';
import BreadcrumbNav from '../components/BreadcrumbNav.vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { useUnsavedGuard } from '../composables/useUnsavedGuard';
import type { Course, Enrollment, EnrollmentStatus, Game } from '../types/api';

const route = useRoute();
const courseId = computed(() => Number(route.params.courseId));

const course = ref<Course | null>(null);
const enrollments = ref<Enrollment[]>([]);
const games = ref<Game[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);

const editForm = reactive({ code: '', title: '', description: '' });
const isDirty = computed(
  () =>
    course.value !== null &&
    (editForm.code !== course.value.code ||
      editForm.title !== course.value.title ||
      editForm.description !== (course.value.description ?? '')),
);
useUnsavedGuard(isDirty);

const savingCourse = ref(false);
const saveMessage = ref<string | null>(null);
const saveError = ref<string | null>(null);
const fieldErrors = ref<Record<string, string[]>>({});

const showArchiveConfirm = ref(false);
const archiving = ref(false);

const newStudentId = ref('');
const enrolling = ref(false);
const enrollError = ref<string | null>(null);

const showGameForm = ref(false);
const creatingGame = ref(false);
const gameError = ref<string | null>(null);
const newGame = reactive({ title: '', description: '' });

async function loadCourseData(): Promise<void> {
  loading.value = true;
  loadError.value = null;

  try {
    const [courseRes, enrollRes, gamesRes] = await Promise.all([
      coursesApi.get(courseId.value),
      coursesApi.listEnrollments(courseId.value, 1),
      gamesApi.listByCourse(courseId.value, 1),
    ]);

    course.value = courseRes.data;
    editForm.code = courseRes.data.code;
    editForm.title = courseRes.data.title;
    editForm.description = courseRes.data.description ?? '';
    enrollments.value = enrollRes.data;
    games.value = gamesRes.data;
  } catch (err) {
    loadError.value =
      err instanceof ApiClientError ? err.message : 'Unable to load course details.';
  } finally {
    loading.value = false;
  }
}

async function handleSaveCourse(): Promise<void> {
  saveError.value = null;
  saveMessage.value = null;
  fieldErrors.value = {};
  savingCourse.value = true;

  try {
    const res = await coursesApi.update(courseId.value, {
      code: editForm.code.trim(),
      title: editForm.title.trim(),
      description: editForm.description.trim() || null,
    });
    course.value = res.data;
    editForm.code = res.data.code;
    editForm.title = res.data.title;
    editForm.description = res.data.description ?? '';
    saveMessage.value = 'Course updated.';
  } catch (err) {
    if (err instanceof ApiClientError) {
      saveError.value = err.message;
      fieldErrors.value = err.fieldErrors;
    } else {
      saveError.value = 'Failed to update course.';
    }
  } finally {
    savingCourse.value = false;
  }
}

async function handleArchiveCourse(): Promise<void> {
  archiving.value = true;
  saveError.value = null;
  try {
    const res = await coursesApi.archive(courseId.value);
    course.value = res.data;
    showArchiveConfirm.value = false;
    saveMessage.value = 'Course archived.';
  } catch (err) {
    saveError.value = err instanceof ApiClientError ? err.message : 'Failed to archive course.';
    showArchiveConfirm.value = false;
  } finally {
    archiving.value = false;
  }
}

async function handleEnrollStudent(): Promise<void> {
  enrollError.value = null;
  const studentIdNum = Number(newStudentId.value);
  if (!Number.isInteger(studentIdNum) || studentIdNum <= 0) {
    enrollError.value = 'Enter a valid positive numeric student ID.';
    return;
  }

  enrolling.value = true;
  try {
    const res = await coursesApi.enrollStudent(courseId.value, studentIdNum);
    enrollments.value = [res.data, ...enrollments.value];
    newStudentId.value = '';
  } catch (err) {
    enrollError.value = err instanceof ApiClientError ? err.message : 'Unable to enroll student.';
  } finally {
    enrolling.value = false;
  }
}

async function handleEnrollmentStatusChange(
  enrollment: Enrollment,
  status: EnrollmentStatus,
): Promise<void> {
  enrollError.value = null;
  try {
    const res = await coursesApi.updateEnrollmentStatus(courseId.value, enrollment.id, status);
    enrollments.value = enrollments.value.map((e) => (e.id === enrollment.id ? res.data : e));
  } catch (err) {
    enrollError.value =
      err instanceof ApiClientError ? err.message : 'Unable to update enrollment status.';
  }
}

async function handleCreateGame(): Promise<void> {
  gameError.value = null;
  if (!newGame.title.trim()) {
    gameError.value = 'Game title is required.';
    return;
  }

  creatingGame.value = true;
  try {
    const res = await gamesApi.create(courseId.value, {
      title: newGame.title.trim(),
      description: newGame.description.trim() || null,
    });
    games.value = [res.data, ...games.value];
    newGame.title = '';
    newGame.description = '';
    showGameForm.value = false;
  } catch (err) {
    gameError.value = err instanceof ApiClientError ? err.message : 'Unable to create game.';
  } finally {
    creatingGame.value = false;
  }
}

onMounted(() => {
  void loadCourseData();
});
</script>

<template>
  <AppLayout>
    <BreadcrumbNav
      :items="[
        { label: 'Dashboard', to: '/' },
        { label: course ? `${course.code} — ${course.title}` : 'Course' },
      ]"
    />

    <p v-if="loading">Loading course...</p>
    <p v-else-if="loadError" role="alert" class="error-banner">{{ loadError }}</p>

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
            @click="showArchiveConfirm = true"
          >
            Archive Course
          </button>
        </div>

        <p v-if="saveMessage" class="success-banner">{{ saveMessage }}</p>
        <p v-if="saveError" role="alert" class="error-banner">{{ saveError }}</p>

        <form @submit.prevent="handleSaveCourse">
          <div class="form-grid">
            <label>
              <span>Course Code</span>
              <input v-model="editForm.code" type="text" />
              <small v-if="fieldErrors.code" class="field-err">{{ fieldErrors.code[0] }}</small>
            </label>
            <label>
              <span>Title</span>
              <input v-model="editForm.title" type="text" />
              <small v-if="fieldErrors.title" class="field-err">{{ fieldErrors.title[0] }}</small>
            </label>
          </div>
          <label class="full-field">
            <span>Description</span>
            <textarea v-model="editForm.description" rows="2" />
          </label>
          <div class="form-actions">
            <button type="submit" class="btn-primary" :disabled="savingCourse || !isDirty">
              {{ savingCourse ? 'Saving...' : 'Save Changes' }}
            </button>
          </div>
        </form>
      </section>

      <section class="card">
        <div class="section-header">
          <h2>Escape-Room Games</h2>
          <button type="button" class="btn-primary" @click="showGameForm = !showGameForm">
            {{ showGameForm ? 'Cancel' : '+ New Game' }}
          </button>
        </div>

        <form v-if="showGameForm" class="subform" @submit.prevent="handleCreateGame">
          <p v-if="gameError" role="alert" class="error-banner">{{ gameError }}</p>
          <div class="form-grid">
            <label>
              <span>Game Title *</span>
              <input v-model="newGame.title" type="text" placeholder="The Cipher Lab" />
            </label>
            <label>
              <span>Description</span>
              <input v-model="newGame.description" type="text" placeholder="Optional intro" />
            </label>
          </div>
          <button type="submit" class="btn-primary" :disabled="creatingGame">
            {{ creatingGame ? 'Creating...' : 'Create Draft Game' }}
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
        <form class="inline-form" @submit.prevent="handleEnrollStudent">
          <input
            v-model="newStudentId"
            type="number"
            min="1"
            placeholder="Student User ID"
            aria-label="Student ID"
          />
          <button type="submit" class="btn-primary" :disabled="enrolling || course.status === 'archived'">
            {{ enrolling ? 'Enrolling...' : 'Enroll Student' }}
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
                  @change="handleEnrollmentStatusChange(item, ($event.target as HTMLSelectElement).value as EnrollmentStatus)"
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
        :busy="archiving"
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
