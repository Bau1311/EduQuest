<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { ApiClientError } from '../api/client';
import { coursesApi } from '../api/courses';
import { gamesApi } from '../api/games';
import AppLayout from '../components/AppLayout.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { useAuthStore } from '../stores/authStore';
import type { Course, Game } from '../types/api';

const authStore = useAuthStore();
const canAuthor = computed(() => authStore.hasRole(['teacher', 'admin']));

const courses = ref<Course[]>([]);
const games = ref<Game[]>([]);
const searchQuery = ref('');
const statusFilter = ref<'all' | 'active' | 'archived'>('all');

const loading = ref(true);
const loadError = ref<string | null>(null);

const showCreateForm = ref(false);
const creating = ref(false);
const createError = ref<string | null>(null);
const fieldErrors = ref<Record<string, string[]>>({});
const newCourse = reactive({
  code: '',
  title: '',
  description: '',
});

const filteredCourses = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return courses.value.filter((course) => {
    const matchesStatus = statusFilter.value === 'all' || course.status === statusFilter.value;
    const matchesQuery =
      !q ||
      course.title.toLowerCase().includes(q) ||
      course.code.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });
});

const stats = computed(() => ({
  totalCourses: courses.value.length,
  totalGames: games.value.length,
  draftGames: games.value.filter((g) => g.status === 'draft').length,
  publishedGames: games.value.filter((g) => g.status === 'published').length,
}));

async function loadDashboard(): Promise<void> {
  loading.value = true;
  loadError.value = null;

  try {
    const [coursesRes, gamesRes] = await Promise.all([
      coursesApi.list(),
      gamesApi.listAll(),
    ]);
    courses.value = coursesRes;
    games.value = gamesRes;
  } catch (err) {
    loadError.value =
      err instanceof ApiClientError ? err.message : 'Failed to load dashboard data.';
  } finally {
    loading.value = false;
  }
}

async function handleCreateCourse(): Promise<void> {
  createError.value = null;
  fieldErrors.value = {};

  if (!newCourse.code.trim() || !newCourse.title.trim()) {
    createError.value = 'Course code and title are required.';
    return;
  }

  creating.value = true;
  try {
    const res = await coursesApi.create({
      code: newCourse.code.trim(),
      title: newCourse.title.trim(),
      description: newCourse.description.trim() || null,
    });
    courses.value = [res.data, ...courses.value.filter((course) => course.id !== res.data.id)];
    newCourse.code = '';
    newCourse.title = '';
    newCourse.description = '';
    showCreateForm.value = false;
  } catch (err) {
    if (err instanceof ApiClientError) {
      createError.value = err.message;
      fieldErrors.value = err.fieldErrors;
    } else {
      createError.value = 'Unable to create course.';
    }
  } finally {
    creating.value = false;
  }
}

onMounted(() => {
  if (canAuthor.value) {
    void loadDashboard();
  } else {
    loading.value = false;
  }
});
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
          @click="showCreateForm = !showCreateForm"
        >
          {{ showCreateForm ? 'Close Form' : '+ New Course' }}
        </button>
      </section>

      <section v-if="!loading && !loadError" class="stats-grid" aria-label="Dashboard Summary">
        <div class="stat-card">
          <span class="stat-label">Owned Courses</span>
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
              <input v-model="newCourse.code" type="text" placeholder="e.g. CS101" />
              <small v-if="fieldErrors.code" class="field-err">{{ fieldErrors.code[0] }}</small>
            </label>
            <label>
              <span>Title *</span>
              <input v-model="newCourse.title" type="text" placeholder="Intro to Algorithms" />
              <small v-if="fieldErrors.title" class="field-err">{{ fieldErrors.title[0] }}</small>
            </label>
          </div>
          <label class="full-field">
            <span>Description</span>
            <textarea v-model="newCourse.description" rows="2" placeholder="Optional course summary" />
          </label>
          <div class="form-actions">
            <button type="submit" class="btn-primary" :disabled="creating">
              {{ creating ? 'Creating...' : 'Create Course' }}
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

        <p v-if="loading" data-testid="loading-state">Loading courses...</p>
        <p v-else-if="loadError" role="alert" class="error-banner" data-testid="error-state">
          {{ loadError }}
        </p>
        <p v-else-if="filteredCourses.length === 0" class="empty-state" data-testid="empty-state">
          No courses found. Create your first course to start building escape rooms.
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
