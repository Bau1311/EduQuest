<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { coursesApi } from '../api/courses';
import { gamesApi } from '../api/games';
import AppLayout from '../components/AppLayout.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { requestMessage, useResourceRequest, validationErrors } from '../composables/useResourceRequest';
import { useUnsavedGuard } from '../composables/useUnsavedGuard';
import { useAuthStore } from '../stores/authStore';

const authStore = useAuthStore();
const canAuthor = computed(() => authStore.hasRole(['teacher', 'admin']));
const owner = computed(() => canAuthor.value ? authStore.state.user?.id ?? null : null);
const searchQuery = ref('');
const statusFilter = ref<'all' | 'active' | 'archived'>('all');
const showCreateForm = ref(false);
const createError = ref<string | null>(null);
const fieldErrors = ref<Record<string, string[]>>({});
const newCourse = reactive({ code: '', title: '', description: '' });

const { data, loading, loadError, pending, canMutate, reload, mutate } = useResourceRequest(owner, {
  loadMessage: 'Failed to load dashboard data.',
  async load(_owner, signal) {
    const [courses, games] = await Promise.all([coursesApi.list(signal), gamesApi.listAll(signal)]);
    return { courses, games };
  },
  reset() {
    Object.assign(newCourse, { code: '', title: '', description: '' });
    showCreateForm.value = false;
    createError.value = null;
    fieldErrors.value = {};
  },
});
const courses = computed(() => data.value?.courses ?? []);
const games = computed(() => data.value?.games ?? []);
const filteredCourses = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  return courses.value.filter((course) => {
    const matchesStatus = statusFilter.value === 'all' || course.status === statusFilter.value;
    const matchesQuery = course.title.toLowerCase().includes(query) || course.code.toLowerCase().includes(query);
    return matchesStatus && matchesQuery;
  });
});
const stats = computed(() => ({
  totalCourses: courses.value.length,
  totalGames: games.value.length,
  draftGames: games.value.filter((game) => game.status === 'draft').length,
  publishedGames: games.value.filter((game) => game.status === 'published').length,
}));
useUnsavedGuard(computed(() =>
  newCourse.code !== '' || newCourse.title !== '' || newCourse.description !== '',
));

function handleCreateCourse(): void {
  if (!canMutate.value || !showCreateForm.value) return;
  createError.value = null;
  fieldErrors.value = {};
  if (!newCourse.code.trim() || !newCourse.title.trim()) {
    createError.value = 'Course code and title are required.';
    return;
  }

  void mutate('create', () => coursesApi.create({
    code: newCourse.code.trim(),
    title: newCourse.title.trim(),
    description: newCourse.description.trim() || null,
  }), ({ data: added }, snapshot) => {
    const items = snapshot.courses.filter((course) => course.id !== added.id);
    data.value = { ...snapshot, courses: [added, ...items] };
    Object.assign(newCourse, { code: '', title: '', description: '' });
    showCreateForm.value = false;
  }, (error) => {
    createError.value = requestMessage(error, 'Unable to create course.');
    fieldErrors.value = validationErrors(error);
  });
}
</script>

<template>
  <AppLayout>
    <div v-if="!canAuthor" class="card" data-testid="restricted-panel">
      <h1>Access Restricted</h1>
      <p>Student accounts do not have Teacher Builder authoring access.</p>
    </div>

    <template v-else>
      <section class="header-row">
        <div>
          <h1>Teacher Dashboard</h1>
          <p class="subtitle">Manage your courses, enrollments, and escape-room games.</p>
        </div>
        <button
          type="button"
          class="btn-primary"
          data-testid="toggle-create-course"
          :disabled="!canMutate"
          @click="showCreateForm = !showCreateForm"
        >
          {{ showCreateForm ? 'Close Form' : '+ New Course' }}
        </button>
      </section>

      <section v-if="!loading && !loadError" class="stats-grid" aria-label="Dashboard Summary">
        <div class="stat-card">
          <span class="stat-label">Accessible Courses</span>
          <strong class="stat-value" data-testid="stat-courses">{{ stats.totalCourses }}</strong>
        </div>
        <div class="stat-card">
          <span class="stat-label">Total Games</span>
          <strong class="stat-value" data-testid="stat-games">{{ stats.totalGames }}</strong>
        </div>
        <div class="stat-card">
          <span class="stat-label">Draft Games</span>
          <strong class="stat-value" data-testid="stat-drafts">{{ stats.draftGames }}</strong>
        </div>
        <div class="stat-card">
          <span class="stat-label">Published Games</span>
          <strong class="stat-value" data-testid="stat-published">{{ stats.publishedGames }}</strong>
        </div>
      </section>

      <section v-if="showCreateForm" class="card form-card" data-testid="create-course-form">
        <h2>Create New Course</h2>
        <p v-if="createError" role="alert" class="error-banner">{{ createError }}</p>
        <form @submit.prevent="handleCreateCourse">
          <div class="form-grid">
            <label>
              <span>Course Code *</span>
              <input v-model="newCourse.code" type="text" placeholder="e.g. CS101" :disabled="!canMutate" />
              <small v-if="fieldErrors.code" class="field-err">{{ fieldErrors.code[0] }}</small>
            </label>
            <label>
              <span>Title *</span>
              <input v-model="newCourse.title" type="text" placeholder="Intro to Algorithms" :disabled="!canMutate" />
              <small v-if="fieldErrors.title" class="field-err">{{ fieldErrors.title[0] }}</small>
            </label>
          </div>
          <label class="full-field">
            <span>Description</span>
            <textarea v-model="newCourse.description" rows="2" placeholder="Optional course summary" :disabled="!canMutate" />
            <small v-if="fieldErrors.description" class="field-err">{{ fieldErrors.description[0] }}</small>
          </label>
          <div class="form-actions">
            <button type="submit" class="btn-primary" :disabled="!canMutate">
              {{ pending === 'create' ? 'Creating...' : 'Create Course' }}
            </button>
          </div>
        </form>
      </section>

      <section class="card">
        <div class="toolbar">
          <h2>Courses</h2>
          <div class="filters">
            <input
              v-model="searchQuery"
              type="search"
              placeholder="Search code or title..."
              aria-label="Search courses"
            />
            <select v-model="statusFilter" aria-label="Filter by status">
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        <p v-if="loading" role="status" data-testid="loading-state">Loading courses...</p>
        <div v-else-if="loadError" class="error-banner" data-testid="error-state">
          <p role="alert">{{ loadError }}</p>
          <button type="button" class="btn-link" @click="reload">Retry</button>
        </div>
        <p v-else-if="filteredCourses.length === 0" class="empty-state" data-testid="empty-state">
          {{ courses.length === 0 ? 'No courses yet. Create your first course to start building escape rooms.' : 'No courses match these filters.' }}
        </p>
        <div v-else class="course-list">
          <article v-for="course in filteredCourses" :key="course.id" class="course-row">
            <div>
              <div class="course-title-row">
                <span class="course-code">{{ course.code }}</span>
                <RouterLink :to="`/courses/${course.id}`" class="course-link">
                  {{ course.title }}
                </RouterLink>
                <StatusBadge :status="course.status" />
              </div>
              <p v-if="course.description" class="course-desc">{{ course.description }}</p>
            </div>
            <RouterLink :to="`/courses/${course.id}`" class="btn-link">
              Open Course →
            </RouterLink>
          </article>
        </div>
      </section>
    </template>
  </AppLayout>
</template>

<style scoped>
.header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.25rem;
}
.subtitle {
  margin: 0.25rem 0 0;
  color: #475569;
}
.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 1rem;
  margin-bottom: 1.25rem;
}
.stat-card {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 1rem 1.25rem;
}
.stat-label {
  display: block;
  font-size: 0.8rem;
  color: #64748b;
}
.stat-value {
  font-size: 1.6rem;
  color: #0f172a;
}
.card {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 1.25rem;
  margin-bottom: 1.25rem;
}
.toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1rem;
}
.filters {
  display: flex;
  gap: 0.5rem;
}
.filters input,
.filters select,
.form-grid input,
.full-field textarea {
  padding: 0.45rem 0.65rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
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
.form-actions {
  margin-top: 0.75rem;
}
.course-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.course-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.9rem;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
}
.course-title-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.course-code {
  font-family: monospace;
  font-weight: 700;
  color: #475569;
}
.course-link {
  font-weight: 600;
  color: #0f172a;
  text-decoration: none;
}
.course-desc {
  margin: 0.3rem 0 0;
  font-size: 0.9rem;
  color: #475569;
}
.btn-primary {
  padding: 0.5rem 1rem;
  border: none;
  background: #2563eb;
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
  padding: 0.65rem;
  background: #fee2e2;
  color: #991b1b;
  border-radius: 6px;
}
.field-err {
  color: #dc2626;
}
.empty-state {
  color: #64748b;
}
</style>
