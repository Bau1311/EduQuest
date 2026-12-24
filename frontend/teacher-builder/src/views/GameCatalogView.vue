<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { coursesApi } from '../api/courses';
import { gamesApi } from '../api/games';
import AppIcon from '../components/AppIcon.vue';
import AppLayout from '../components/AppLayout.vue';
import CatalogSearch from '../components/CatalogSearch.vue';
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
const { data, loading, loadError, reload } = useResourceRequest(owner, {
  loadMessage: 'Unable to load games.',
  async load(_id, signal) {
    const [games, courses] = await Promise.all([gamesApi.listAll(signal), coursesApi.list(signal)]);
    return { games, courses };
  },
});
const courseNames = computed(() => new Map(data.value?.courses.map((course) => [course.id, course.title])));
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
</script>

<template>
  <AppLayout>
    <header class="page-header">
      <div>
        <h1>Games</h1>
        <p>Find drafts, published escape rooms, and archived games across your courses.</p>
      </div>
      <RouterLink :to="{ name: 'courses' }" class="btn-secondary">Choose a course to create a game</RouterLink>
    </header>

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

      <p v-if="loading" role="status">Loading games…</p>
      <div v-else-if="loadError" class="error-banner">
        <p role="alert">{{ loadError }}</p>
        <button type="button" class="btn-secondary" @click="reload">Retry</button>
      </div>
      <p v-else-if="!count" class="empty-state">
        {{ data?.games.length ? 'No games match these filters.' : 'Open a course to create your first game.' }}
      </p>
      <template v-else>
        <ul class="game-list">
          <li v-for="game in visible" :key="game.id">
            <span class="game-mark"><AppIcon name="games" /></span>
            <div>
              <RouterLink :to="{ name: 'game-workspace', params: { gameId: game.id } }" class="game-title">
                {{ game.title }}
              </RouterLink>
              <p class="meta-text">{{ courseNames.get(game.course_id) ?? `Course #${game.course_id}` }}</p>
            </div>
            <span class="meta-text version">v{{ game.version }}</span>
            <StatusBadge :status="game.status" />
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
  grid-template-columns: auto minmax(0, 1fr) minmax(2rem, 5rem) minmax(6.4rem, auto);
  align-items: center;
  justify-items: start;
  gap: .7rem;
  padding: .75rem 0;
  border-top: 1px solid var(--line);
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
.game-title { color: var(--ink); font-weight: 650; text-decoration: none; overflow-wrap: anywhere; }
.game-title:hover, .game-title:focus-visible { color: var(--accent); text-decoration: underline; }
.course-filter { max-width: 13rem; }
@media (max-width: 550px) {
  .game-list li { grid-template-columns: minmax(0, 1fr) auto; }
  .game-mark, .version { display: none; }
}
</style>