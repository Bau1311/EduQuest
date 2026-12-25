<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { coursesApi } from '../api/courses';
import { gamesApi } from '../api/games';
import AppIcon from '../components/AppIcon.vue';
import AppLayout from '../components/AppLayout.vue';
import CatalogSearch from '../components/CatalogSearch.vue';
import FormField from '../components/FormField.vue';
import ListPagination from '../components/ListPagination.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { useListPage } from '../composables/useListPage';
import { requestMessage, useResourceRequest, validationErrors } from '../composables/useResourceRequest';
import { useUnsavedGuard } from '../composables/useUnsavedGuard';
import { useAuthStore } from '../stores/authStore';

const props = defineProps<{ directory?: boolean }>();
const authStore = useAuthStore();
const canAuthor = computed(() => authStore.hasRole(['teacher', 'admin']));
const mode = computed(() => canAuthor.value ? (props.directory ? 'directory' : 'overview') : null);
const searchQuery = ref('');
const statusFilter = ref<'all' | 'active' | 'archived'>('all');
const showCreateForm = ref(false);
const createError = ref<string | null>(null);
const fieldErrors = ref<Record<string, string[]>>({});
const newCourse = reactive({ code: '', title: '', description: '' });
const courseCode = ref<HTMLInputElement | null>(null);
const createButton = ref<HTMLButtonElement | null>(null);

const { data, loading, loadError, pending, canMutate, reload, mutate } = useResourceRequest(mode, {
  loadMessage: 'Unable to load course data.',
  async load(view, signal) {
    const [courses, games] = await Promise.all([
      coursesApi.list(signal),
      view === 'overview' ? gamesApi.listAll(signal) : Promise.resolve([]),
    ]);
    return { courses, games };
  },
  reset() {
    Object.assign(newCourse, { code: '', title: '', description: '' });
    showCreateForm.value = false;
    createError.value = null;
    fieldErrors.value = {};
    searchQuery.value = '';
    statusFilter.value = 'all';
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
const { page, count, pageCount, start, end, visible } = useListPage(filteredCourses);
const overviewCourses = computed(() => courses.value.slice(0, 4));
const displayedCourses = computed(() => props.directory ? visible.value : overviewCourses.value);
watch([searchQuery, statusFilter, mode], () => { page.value = 1; });
const stats = computed(() => [
  { label: 'Accessible courses', icon: 'courses', tone: 'violet', testId: 'stat-courses', value: courses.value.length },
  { label: 'Total games', icon: 'games', tone: 'blue', testId: 'stat-games', value: games.value.length },
  { label: 'Draft games', icon: 'draft', tone: 'amber', testId: 'stat-drafts', value: games.value.filter((game) => game.status === 'draft').length },
  { label: 'Published games', icon: 'published', tone: 'green', testId: 'stat-published', value: games.value.filter((game) => game.status === 'published').length },
] as const);
const gameDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const recentGames = computed(() => games.value.flatMap((game) => {
  if (!game.updated_at) return [];
  const updatedAt = Date.parse(game.updated_at);
  return Number.isFinite(updatedAt) ? [{ game, updatedAt }] : [];
}).sort((a, b) => b.updatedAt - a.updatedAt || b.game.id - a.game.id).slice(0, 4));
useUnsavedGuard(computed(() =>
  newCourse.code !== '' || newCourse.title !== '' || newCourse.description !== '',
));

async function toggleCreateForm(): Promise<void> {
  showCreateForm.value = !showCreateForm.value;
  if (showCreateForm.value) {
    await nextTick();
    courseCode.value?.focus();
  }
}

function handleCreateCourse(): void {
  if (!canMutate.value || !showCreateForm.value) return;
  createError.value = null;
  fieldErrors.value = {};
  if (!newCourse.code.trim() || !newCourse.title.trim()) {
    if (!newCourse.code.trim()) fieldErrors.value.code = ['Enter a course code.'];
    if (!newCourse.title.trim()) fieldErrors.value.title = ['Enter a title.'];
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
    searchQuery.value = '';
    statusFilter.value = 'all';
    page.value = 1;
    void nextTick(() => createButton.value?.focus());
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
      <p class="subtitle">Student accounts do not have Teacher Builder authoring access.</p>
    </div>

    <template v-else>
      <header class="page-header">
        <div>
          <h1>{{ directory ? 'Courses' : 'Teacher Dashboard' }}</h1>
          <p>{{ directory ? 'Manage courses, enrollments, and the games in each course.' : 'Track your courses, game drafts, and published escape rooms.' }}</p>
        </div>
        <button ref="createButton" type="button" class="btn-primary"
          data-testid="toggle-create-course" :disabled="!canMutate"
          :aria-expanded="showCreateForm" aria-controls="new-course-form" @click="toggleCreateForm">
          <AppIcon v-if="!showCreateForm" name="plus" />
          {{ showCreateForm ? 'Close form' : 'New course' }}
        </button>
      </header>

      <section v-if="!directory && !loading && !loadError" class="stats-grid" aria-label="Dashboard Summary">
        <div v-for="stat in stats" :key="stat.testId" class="stat-card">
          <span class="metric-icon" :class="stat.tone"><AppIcon :name="stat.icon" /></span>
          <span class="stat-label">{{ stat.label }}</span>
          <strong class="stat-value" :data-testid="stat.testId">{{ stat.value }}</strong>
        </div>
      </section>

      <section v-if="showCreateForm" id="new-course-form" class="card" data-testid="create-course-form">
        <h2 class="section-header">Create a course</h2>
        <p v-if="createError" role="alert" class="error-banner">{{ createError }}</p>
        <form @submit.prevent="handleCreateCourse">
          <div class="form-grid">
            <FormField v-slot="{ input }" label="Course code" :error="fieldErrors.code?.[0]">
              <input ref="courseCode" v-bind="input" v-model="newCourse.code" type="text" placeholder="e.g. CS101" :disabled="!canMutate" />
            </FormField>
            <FormField v-slot="{ input }" label="Title" :error="fieldErrors.title?.[0]">
              <input v-bind="input" v-model="newCourse.title" type="text" :disabled="!canMutate" />
            </FormField>
          </div>
          <FormField v-slot="{ input }" label="Description" :error="fieldErrors.description?.[0]">
            <textarea v-bind="input" v-model="newCourse.description" rows="2" :disabled="!canMutate" />
          </FormField>
          <button type="submit" class="btn-primary" :disabled="!canMutate">
            {{ pending === 'create' ? 'Creating…' : 'Create Course' }}
          </button>
        </form>
      </section>

      <div class="dashboard-columns" :class="{ 'with-recent': !directory && !loading && !loadError }">
        <section class="card course-catalog" aria-label="Course catalog">
          <div class="toolbar">
            <div class="title-wrap">
              <h2>{{ directory ? 'Course catalog' : 'Courses at a glance' }}</h2>
              <span v-if="directory && !loading && !loadError" class="meta-text">{{ count }} {{ count === 1 ? 'course' : 'courses' }}</span>
            </div>
            <div v-if="directory" class="filters">
              <CatalogSearch v-model="searchQuery" label="Search courses" placeholder="Search code or title" />
              <select v-model="statusFilter" aria-label="Filter by status">
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <RouterLink v-else :to="{ name: 'courses' }" class="btn-link">View courses <AppIcon name="arrow" /></RouterLink>
          </div>

          <p v-if="loading" role="status" class="empty-state" data-testid="loading-state">Loading courses…</p>
          <div v-else-if="loadError" class="error-banner" data-testid="error-state">
            <p role="alert">{{ loadError }}</p>
            <button type="button" class="btn-link" @click="reload">Retry</button>
          </div>
          <p v-else-if="displayedCourses.length === 0" class="empty-state" data-testid="empty-state">
            {{ courses.length === 0 ? 'Create a course to start building escape rooms.' : 'No courses match these filters.' }}
          </p>
          <template v-else>
            <div class="course-list">
              <article v-for="course in displayedCourses" :key="course.id" class="course-row catalog-row">
                <span class="course-icon" aria-hidden="true"><AppIcon name="courses" /></span>
                <div class="course-details">
                  <RouterLink :to="{ name: 'course-detail', params: { courseId: course.id } }" class="catalog-link course-link"
                    :aria-label="`Open course ${course.title}`">
                    {{ course.title }}
                  </RouterLink>
                  <p class="meta-text">{{ course.code }}</p>
                  <p v-if="directory && course.description" class="meta-text catalog-description">{{ course.description }}</p>
                </div>
                <StatusBadge :status="course.status" />
                <span v-if="directory" class="catalog-action" aria-hidden="true">
                  <span class="action-text">Open course</span><AppIcon name="arrow" />
                </span>
              </article>
            </div>
            <ListPagination v-if="directory" v-model="page" label="Course pages" :pages="pageCount" :total="count" :start="start" :end="end" />
          </template>
        </section>

        <section v-if="!directory && !loading && !loadError" class="card recent-games" aria-label="Recently updated games">
          <div class="section-header">
            <h2>Recently updated games</h2>
            <RouterLink :to="{ name: 'games' }" class="btn-link">View games <AppIcon name="arrow" /></RouterLink>
          </div>
          <ul v-if="recentGames.length" class="recent-list">
            <li v-for="{ game, updatedAt } in recentGames" :key="game.id">
              <div class="recent-game-details">
                <div class="title-wrap">
                  <strong>{{ game.title }}</strong>
                  <StatusBadge :status="game.status" />
                </div>
                <p class="meta-text">Updated <time :datetime="game.updated_at ?? undefined">{{ gameDate.format(updatedAt) }}</time></p>
              </div>
              <RouterLink :to="{ name: 'game-workspace', params: { gameId: game.id } }" class="btn-link"
                :aria-label="`${game.status === 'draft' ? 'Resume editing' : 'Open workspace for'} ${game.title}`">
                {{ game.status === 'draft' ? 'Resume editing' : 'Open workspace' }} <AppIcon name="arrow" />
              </RouterLink>
            </li>
          </ul>
          <p v-else class="empty-state">{{ games.length ? 'No game update dates available.' : 'Games appear here after you create them in a course.' }}</p>
        </section>
      </div>
    </template>
  </AppLayout>
</template>

<style scoped>
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}
.stat-card {
  display: grid;
  align-content: start;
  justify-items: start;
  gap: .3rem;
  min-width: 0;
  padding: var(--space-3);
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}
.metric-icon, .course-icon {
  display: grid;
  place-items: center;
  width: 2.2rem;
  height: 2.2rem;
  border-radius: var(--radius-sm);
  color: var(--accent-hover);
  background: var(--accent-soft);
  margin-bottom: .2rem;
}
.metric-icon.blue { background: #e9f2ff; color: #27569b; }
.metric-icon.amber { background: var(--warning-soft); color: var(--warning-ink); }
.metric-icon.green { background: var(--success-soft); color: var(--success-ink); }
.stat-label { color: var(--muted); font-size: .83rem; }
.stat-value { line-height: 1.15; font-size: 1.9rem; letter-spacing: -.035em; font-variant-numeric: tabular-nums; }
.dashboard-columns.with-recent { display: grid; grid-template-columns: minmax(0, 1fr) minmax(19rem, .85fr); align-items: start; gap: var(--space-3); }
.course-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: .68rem;
  padding: .65rem .5rem;
}
.course-details { min-width: 0; }
.catalog-description { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.recent-list { list-style: none; padding: 0; margin: 0; }
.recent-list li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .25rem .65rem; padding: .7rem 0; border-top: 1px solid var(--line); }
.recent-game-details { min-width: 0; overflow-wrap: anywhere; }
@media (max-width: 1150px) { .dashboard-columns.with-recent { grid-template-columns: 1fr; gap: 0; } }
@media (max-width: 580px) {
  .stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .65rem; }
  .course-row { grid-template-columns: minmax(0, 1fr) auto auto; }
  .course-icon { display: none; }
}
</style>
