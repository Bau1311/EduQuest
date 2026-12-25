<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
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
import { useResourceRequest } from '../composables/useResourceRequest';
import { useAuthStore } from '../stores/authStore';
import type { GameStatus } from '../types/api';

const auth = useAuthStore();
const owner = computed(() => auth.hasRole(['teacher', 'admin']) ? auth.state.user?.id ?? null : null);
const query = ref('');
const status = ref<GameStatus | 'all'>('all');
const courseFilter = ref<number | ''>('');
const choosingCourse = ref(false);
const createCourse = ref<number | ''>('');
const courseSelect = ref<HTMLSelectElement | null>(null);
const { data, loading, loadError, reload } = useResourceRequest(owner, {
  loadMessage: 'Unable to load games.',
  async load(_id, signal) {
    const [games, courses] = await Promise.all([gamesApi.listAll(signal), coursesApi.list(signal)]);
    return { games, courses };
  },
});
const courseNames = computed(() => new Map(data.value?.courses.map((course) => [course.id, course.title])));
const createTarget = computed(() => typeof createCourse.value === 'number' && courseNames.value.has(createCourse.value)
  ? { name: 'course-detail', params: { courseId: createCourse.value }, query: { createGame: '1' } }
  : null);
const filtered = computed(() => {
  const search = query.value.trim().toLowerCase();
  return (data.value?.games ?? []).filter((game) =>
    (status.value === 'all' || game.status === status.value) &&
    (courseFilter.value === '' || game.course_id === courseFilter.value) &&
    (game.title.toLowerCase().includes(search) || courseNames.value.get(game.course_id)?.toLowerCase().includes(search)),
  );
});
const { page, count, pageCount, start, end, visible } = useListPage(filtered);
watch([query, status, courseFilter], () => { page.value = 1; });

async function toggleCourseChooser(): Promise<void> {
  choosingCourse.value = !choosingCourse.value;
  if (!choosingCourse.value) return;
  createCourse.value = courseFilter.value;
  await nextTick();
  courseSelect.value?.focus();
}
</script>

<template>
  <AppLayout>
    <header class="page-header">
      <div>
        <h1>Games</h1>
        <p>Find drafts, published escape rooms, and archived games across your courses.</p>
      </div>
      <button v-if="courseNames.size" type="button" class="btn-primary" :disabled="loading || !!loadError"
        :aria-expanded="choosingCourse" aria-controls="game-course-chooser" @click="toggleCourseChooser">
        <AppIcon v-if="!choosingCourse" name="plus" />{{ choosingCourse ? 'Close course selector' : 'New game' }}
      </button>
      <RouterLink v-else-if="data && !loadError" :to="{ name: 'courses' }" class="btn-secondary">Go to courses</RouterLink>
    </header>

    <section v-if="choosingCourse && data && !loadError" id="game-course-chooser" class="card" aria-label="Choose a course for a new game">
      <h2>Choose a course</h2>
      <div class="inline-form">
        <FormField v-slot="{ input }" label="Course">
          <select ref="courseSelect" v-bind="input" v-model="createCourse" class="course-filter">
            <option value="" disabled>Select a course</option>
            <option v-for="course in data.courses" :key="course.id" :value="course.id">{{ course.title }} ({{ course.code }})</option>
          </select>
        </FormField>
        <RouterLink v-if="createTarget" :to="createTarget" class="btn-primary">Continue to new game</RouterLink>
        <button v-else type="button" class="btn-primary" disabled>Continue to new game</button>
      </div>
    </section>

    <section class="card" aria-label="Game catalog">
      <div class="toolbar">
        <div class="title-wrap">
          <h2>Game catalog</h2>
          <span v-if="data && !loadError" class="meta-text">{{ count }} {{ count === 1 ? 'game' : 'games' }}</span>
        </div>
        <div class="filters">
          <CatalogSearch v-model="query" label="Search games" placeholder="Search title or course" />
          <select v-model="status" aria-label="Game status">
            <option value="all">All statuses</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
          <select v-model="courseFilter" class="course-filter" aria-label="Game course">
            <option value="">All courses</option>
            <option v-for="course in data?.courses" :key="course.id" :value="course.id">{{ course.title }}</option>
          </select>
        </div>
      </div>

      <p v-if="loading" class="empty-state" role="status">Loading games…</p>
      <div v-else-if="loadError" class="error-banner">
        <p role="alert">{{ loadError }}</p>
        <button type="button" class="btn-secondary" @click="reload">Retry</button>
      </div>
      <p v-else-if="!count" class="empty-state">
        {{ data?.games.length ? 'No games match these filters.' : 'Open a course to create your first game.' }}
      </p>
      <template v-else>
        <ul class="game-list">
          <li v-for="game in visible" :key="game.id" class="catalog-row">
            <span class="game-mark"><AppIcon name="games" /></span>
            <div>
              <RouterLink :to="{ name: 'game-workspace', params: { gameId: game.id } }" class="catalog-link"
                :aria-label="`Open workspace for ${game.title}`">
                {{ game.title }}
              </RouterLink>
              <p class="meta-text">{{ courseNames.get(game.course_id) ?? `Course #${game.course_id}` }}</p>
            </div>
            <span class="meta-text version">v{{ game.version }}</span>
            <StatusBadge :status="game.status" />
            <span class="catalog-action" aria-hidden="true"><span class="action-text">Open workspace</span><AppIcon name="arrow" /></span>
          </li>
        </ul>
        <ListPagination v-model="page" label="Game pages" :pages="pageCount" :total="count" :start="start" :end="end" />
      </template>
    </section>
  </AppLayout>
</template>

<style scoped>
.game-list { padding: 0; margin: 0; list-style: none; }
.game-list li {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto auto;
  align-items: center;
  justify-items: start;
  gap: .7rem;
  padding: .65rem .5rem;
}
.game-mark {
  display: grid;
  place-items: center;
  width: 2.3rem;
  height: 2.3rem;
  border-radius: var(--radius-sm);
  background: var(--accent-soft);
  color: var(--accent-hover);
}
.course-filter { max-width: 13rem; }
.inline-form { align-items: flex-end; }
@media (max-width: 550px) {
  .game-list li { grid-template-columns: minmax(0, 1fr) auto auto; }
  .game-mark, .version { display: none; }
}
</style>
