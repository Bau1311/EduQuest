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
import { vi } from '../i18n';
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
  loadMessage: vi.gameCatalog.unableToLoad,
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
        <h1>{{ vi.nav.games }}</h1>
        <p>Tìm bản nháp, trò chơi đã xuất bản và trò chơi đã lưu trữ trong các khóa học của bạn.</p>
      </div>
      <button v-if="courseNames.size" type="button" class="btn-primary" :disabled="loading || !!loadError"
        :aria-expanded="choosingCourse" aria-controls="game-course-chooser" @click="toggleCourseChooser">
        <AppIcon v-if="!choosingCourse" name="plus" />{{ choosingCourse ? 'Đóng chọn khóa học' : 'Tạo trò chơi mới' }}
      </button>
      <RouterLink v-else-if="data && !loadError" :to="{ name: 'courses' }" class="btn-secondary">Đi tới Khóa học</RouterLink>
    </header>

    <section v-if="choosingCourse && data && !loadError" id="game-course-chooser" class="card" aria-label="Chọn khóa học cho trò chơi mới">
      <h2>Chọn khóa học</h2>
      <div class="inline-form">
        <FormField v-slot="{ input }" label="Khóa học">
          <select ref="courseSelect" v-bind="input" v-model="createCourse" class="course-filter">
            <option value="" disabled>Chọn một khóa học</option>
            <option v-for="course in data.courses" :key="course.id" :value="course.id">{{ course.title }} ({{ course.code }})</option>
          </select>
        </FormField>
        <RouterLink v-if="createTarget" :to="createTarget" class="btn-primary">Tiếp tục tạo trò chơi</RouterLink>
        <button v-else type="button" class="btn-primary" disabled>Tiếp tục tạo trò chơi</button>
      </div>
    </section>

    <section class="card" aria-label="Thư viện trò chơi">
      <div class="toolbar">
        <div class="title-wrap">
          <h2>{{ vi.gameCatalog.title }}</h2>
          <span v-if="data && !loadError" class="meta-text">{{ count }} trò chơi</span>
        </div>
        <div class="filters">
          <CatalogSearch v-model="query" :label="vi.gameCatalog.searchLabel" :placeholder="vi.gameCatalog.searchPlaceholder" />
          <select v-model="status" aria-label="Trạng thái trò chơi">
            <option value="all">Tất cả trạng thái</option>
            <option value="draft">{{ vi.status.draft }}</option>
            <option value="published">{{ vi.status.published }}</option>
            <option value="archived">{{ vi.status.archived }}</option>
          </select>
          <select v-model="courseFilter" class="course-filter" aria-label="Khóa học của trò chơi">
            <option value="">Tất cả khóa học</option>
            <option v-for="course in data?.courses" :key="course.id" :value="course.id">{{ course.title }}</option>
          </select>
        </div>
      </div>

      <p v-if="loading" class="empty-state" role="status">{{ vi.gameCatalog.loading }}</p>
      <div v-else-if="loadError" class="error-banner">
        <p role="alert">{{ loadError }}</p>
        <button type="button" class="btn-secondary" @click="reload">{{ vi.common.retry }}</button>
      </div>
      <p v-else-if="!count" class="empty-state">
        {{ data?.games.length ? vi.gameCatalog.noMatch : vi.gameCatalog.empty }}
      </p>
      <template v-else>
        <ul class="game-list">
          <li v-for="game in visible" :key="game.id" class="catalog-row">
            <span class="game-mark"><AppIcon name="games" /></span>
            <div>
              <RouterLink :to="{ name: 'game-workspace', params: { gameId: game.id } }" class="catalog-link"
                :aria-label="`Mở không gian thiết kế cho ${game.title}`">
                {{ game.title }}
              </RouterLink>
              <p class="meta-text">{{ courseNames.get(game.course_id) ?? `Khóa học #${game.course_id}` }}</p>
            </div>
            <span class="meta-text version">v{{ game.version }}</span>
            <StatusBadge :status="game.status" />
            <span class="catalog-action" aria-hidden="true"><span class="action-text">{{ vi.gameCatalog.openWorkspace }}</span><AppIcon name="arrow" /></span>
          </li>
        </ul>
        <ListPagination v-model="page" label="Phân trang trò chơi" :pages="pageCount" :total="count" :start="start" :end="end" />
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
