<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { coursesApi } from '../api/courses';
import {
  filterMapTemplates,
  getMapTemplateById,
  MAP_DIFFICULTY_LABELS,
  MAP_TEMPLATES,
  MAP_THEME_LABELS,
} from '../catalog/mapTemplates';
import AppLayout from '../components/AppLayout.vue';
import CatalogSearch from '../components/CatalogSearch.vue';
import FormField from '../components/FormField.vue';
import MapPreviewPanel from '../components/MapPreviewPanel.vue';
import TemplateMiniMapPreview from '../components/TemplateMiniMapPreview.vue';
import { useResourceRequest } from '../composables/useResourceRequest';
import { useAuthStore } from '../stores/authStore';
import type { MapTemplate, MapTemplateDifficulty, MapTemplateTheme } from '../types/mapTemplate';
import {
  createMapInstantiationState,
  runMapInstantiation,
  type MapInstantiationState,
} from '../utils/mapTemplateInstantiator';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const owner = computed(() => (auth.hasRole(['teacher', 'admin']) ? auth.state.user?.id ?? null : null));

const {
  data: coursesData,
  loading: coursesLoading,
  loadError: coursesError,
  reload: reloadCourses,
} = useResourceRequest(owner, {
  loadMessage: 'Không thể tải danh sách khóa học.',
  load: (_id, signal) => coursesApi.list(signal),
});

const activeCourses = computed(() => (coursesData.value ?? []).filter((c) => c.status === 'active'));

const query = ref('');
const themeFilter = ref<MapTemplateTheme | ''>('');
const difficultyFilter = ref<MapTemplateDifficulty | ''>('');
const previewingId = ref<string | null>(null);
const selectedMap = ref<MapTemplate | null>(null);

const targetCourseId = ref<number | ''>('');
const customTitle = ref('');
const customDescription = ref('');
const extraStudentEmails = ref('');
const formError = ref<string | null>(null);
const creating = ref(false);
const instantiation = ref<MapInstantiationState | null>(null);

watch(
  activeCourses,
  (list) => {
    const queryCourse = Number(route.query.courseId);
    if (Number.isInteger(queryCourse) && list.some((c) => c.id === queryCourse)) {
      targetCourseId.value = queryCourse;
    } else if (targetCourseId.value === '' && list[0]) {
      targetCourseId.value = list[0].id;
    }
  },
  { immediate: true },
);

const filteredTemplates = computed(() =>
  filterMapTemplates(MAP_TEMPLATES, query.value, themeFilter.value, difficultyFilter.value),
);

const previewTemplate = computed<MapTemplate | null>(() =>
  previewingId.value ? getMapTemplateById(previewingId.value) ?? null : null,
);

function clearFilters(): void {
  query.value = '';
  themeFilter.value = '';
  difficultyFilter.value = '';
}

function openPreview(id: string): void {
  previewingId.value = id;
}

function closePreview(): void {
  previewingId.value = null;
}

function handleSelectMap(clonedTemplate: MapTemplate): void {
  selectedMap.value = clonedTemplate;
  customTitle.value = clonedTemplate.name;
  customDescription.value = clonedTemplate.description;
  extraStudentEmails.value = '';
  formError.value = null;
  instantiation.value = null;
}

function objectCount(template: MapTemplate): number {
  return template.rooms.reduce((sum, room) => sum + room.objects.length, 0);
}

function challengeCount(template: MapTemplate): number {
  return template.rooms.reduce((sum, room) => sum + room.challenges.length, 0);
}

async function startOrRetryInstantiation(isRetry = false): Promise<void> {
  const map = selectedMap.value;
  if (!map || creating.value) return;
  formError.value = null;

  if (typeof targetCourseId.value !== 'number') {
    formError.value = 'Vui lòng chọn khóa học đích để tạo trò chơi.';
    return;
  }

  const title = customTitle.value.trim();
  if (!title) {
    formError.value = 'Vui lòng nhập tên trò chơi.';
    return;
  }

  if (
    !isRetry ||
    !instantiation.value ||
    instantiation.value.mapTemplateId !== map.id ||
    instantiation.value.courseId !== targetCourseId.value
  ) {
    instantiation.value = createMapInstantiationState(
      map,
      targetCourseId.value,
      title,
      customDescription.value,
    );
  }

  if (instantiation.value.operationStatus === 'ambiguous') {
    return;
  }

  creating.value = true;
  try {
    const gameId = await runMapInstantiation(map, instantiation.value);
    const extraEmails = extraStudentEmails.value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const email of extraEmails) {
      await coursesApi.enrollStudent(targetCourseId.value, { student_email: email }).catch(() => {});
    }
    await router.push({ name: 'game-workspace', params: { gameId } });
  } catch {
    formError.value =
      instantiation.value.error ?? 'Khởi tạo trò chơi chưa hoàn tất. Vui lòng kiểm tra trạng thái.';
  } finally {
    creating.value = false;
  }
}
</script>

<template>
  <AppLayout>
    <header class="page-header">
      <div>
        <h1>Thư viện bản đồ</h1>
        <p>Chọn cấu trúc bản đồ mẫu theo chủ đề, xem trước bố cục phòng, vật thể và khởi tạo trò chơi bản nháp.</p>
      </div>
      <RouterLink :to="{ name: 'templates' }" class="btn-secondary">Thư viện mẫu trò chơi</RouterLink>
    </header>

    <section v-if="selectedMap" class="card instantiate-card" data-testid="selected-map-banner" aria-label="Khởi tạo trò chơi từ bản đồ">
      <div class="instantiate-header">
        <div>
          <h2>Khởi tạo từ bản đồ: {{ selectedMap.name }}</h2>
          <p class="meta-text">
            {{ selectedMap.rooms.length }} phòng · {{ objectCount(selectedMap) }} vật thể ·
            {{ challengeCount(selectedMap) }} thử thách · Trò chơi sẽ được tạo ở trạng thái <strong>Bản nháp</strong>.
          </p>
        </div>
      </div>

      <p v-if="coursesLoading" role="status">Đang tải danh sách khóa học…</p>
      <div v-else-if="coursesError" class="error-banner">
        <p role="alert">{{ coursesError }}</p>
        <button type="button" class="btn-secondary" @click="reloadCourses">Thử lại</button>
      </div>
      <p v-else-if="!activeCourses.length" class="warn-banner">
        Bạn chưa có khóa học đang hoạt động nào. Hãy tạo khóa học trước khi khởi tạo trò chơi.
      </p>

      <form v-else class="instantiate-form" @submit.prevent="startOrRetryInstantiation(false)">
        <FormField label="Lớp sinh viên tham gia *">
          <select v-model="targetCourseId" aria-label="Khóa học đích" :disabled="creating">
            <option value="" disabled>Chọn lớp sinh viên…</option>
            <option v-for="c in activeCourses" :key="c.id" :value="c.id">
              {{ c.code }} — {{ c.title }}
            </option>
          </select>
        </FormField>

        <FormField label="Tên trò chơi *">
          <input
            v-model="customTitle"
            type="text"
            aria-label="Tên trò chơi"
            placeholder="Nhập tên trò chơi mới…"
            :disabled="creating"
          />
        </FormField>

        <FormField label="Mô tả trò chơi">
          <input
            v-model="customDescription"
            type="text"
            aria-label="Mô tả trò chơi"
            placeholder="Mô tả ngắn cho học sinh (tùy chọn)…"
            :disabled="creating"
          />
        </FormField>

        <FormField label="Thêm sinh viên ngoài lớp (tùy chọn)">
          <input
            v-model="extraStudentEmails"
            type="text"
            aria-label="Email sinh viên ngoài lớp"
            placeholder="VD: khach.ngoai@eduquest.test (cách nhau dấu phẩy)"
            :disabled="creating"
          />
        </FormField>

        <div class="actions-row">
          <button
            type="submit"
            class="btn-primary"
            data-testid="map-instantiate-submit"
            :disabled="creating || instantiation?.operationStatus === 'ambiguous'"
          >
            {{ creating ? 'Đang khởi tạo…' : 'Tạo trò chơi nháp' }}
          </button>
          <button
            v-if="instantiation?.operationStatus === 'retryable_error'"
            type="button"
            class="btn-secondary"
            data-testid="map-instantiate-retry"
            :disabled="creating"
            @click="startOrRetryInstantiation(true)"
          >
            Thử lại từ bước lỗi
          </button>
        </div>
      </form>

      <div
        v-if="formError"
        :class="instantiation?.operationStatus === 'ambiguous' ? 'warn-banner' : 'error-banner'"
        role="alert"
        data-testid="map-instantiate-error"
      >
        <p>{{ formError }}</p>
        <RouterLink
          v-if="instantiation?.operationStatus === 'ambiguous'"
          :to="{ name: 'games' }"
          class="btn-link"
        >
          Kiểm tra danh sách Trò chơi bản nháp →
        </RouterLink>
      </div>

      <ol v-if="instantiation" class="progress-steps" data-testid="map-instantiate-steps">
        <li
          v-for="step in instantiation.steps"
          :key="step.key"
          :class="`step-${step.status}`"
        >
          <span>{{ step.label }}</span>
          <small>
            {{
              step.status === 'done'
                ? 'Hoàn tất'
                : step.status === 'running'
                  ? 'Đang xử lý…'
                  : step.status === 'failed'
                    ? 'Lỗi'
                    : 'Chờ'
            }}
          </small>
        </li>
      </ol>
    </section>

    <MapPreviewPanel
      v-if="previewTemplate"
      :template="previewTemplate"
      :is-selected="selectedMap?.id === previewTemplate.id"
      @back="closePreview"
      @select="handleSelectMap"
    />

    <section v-else class="card" aria-label="Danh sách bản đồ mẫu">
      <div class="toolbar">
        <div class="title-wrap">
          <h2>Bản đồ có sẵn</h2>
          <span class="meta-text">{{ filteredTemplates.length }} bản đồ</span>
        </div>
        <div class="filters">
          <CatalogSearch
            v-model="query"
            label="Tìm kiếm bản đồ"
            placeholder="Tìm theo tên hoặc mô tả…"
          />
          <select v-model="themeFilter" aria-label="Lọc theo chủ đề bản đồ">
            <option value="">Tất cả chủ đề</option>
            <option v-for="(label, key) in MAP_THEME_LABELS" :key="key" :value="key">{{ label }}</option>
          </select>
          <select v-model="difficultyFilter" aria-label="Lọc theo độ khó bản đồ">
            <option value="">Tất cả độ khó</option>
            <option v-for="(label, key) in MAP_DIFFICULTY_LABELS" :key="key" :value="key">{{ label }}</option>
          </select>
        </div>
      </div>

      <div v-if="!filteredTemplates.length" class="empty-library" data-testid="map-empty-state">
        <p class="empty-state">Không tìm thấy bản đồ phù hợp.</p>
        <button type="button" class="btn-secondary" @click="clearFilters">Xóa bộ lọc</button>
      </div>

      <div v-else class="map-grid">
        <article
          v-for="tpl in filteredTemplates"
          :key="tpl.id"
          class="map-card"
          :class="{ 'is-selected': selectedMap?.id === tpl.id }"
          data-testid="map-card"
        >
          <div class="card-badges">
            <span class="badge">{{ MAP_THEME_LABELS[tpl.theme] }}</span>
            <span class="badge">{{ MAP_DIFFICULTY_LABELS[tpl.difficulty] }}</span>
          </div>
          <TemplateMiniMapPreview :rooms="tpl.rooms" compact />
          <h3>{{ tpl.name }}</h3>
          <p class="card-desc">{{ tpl.description }}</p>
          <dl class="card-stats">
            <div><dt>Thời lượng</dt><dd>{{ tpl.estimatedMinutes }} phút</dd></div>
            <div><dt>Số phòng</dt><dd>{{ tpl.rooms.length }} phòng</dd></div>
            <div><dt>Thử thách</dt><dd>{{ challengeCount(tpl) }} vị trí</dd></div>
          </dl>
          <div class="card-actions">
            <button
              type="button"
              class="btn-primary"
              :data-testid="`preview-map-${tpl.id}`"
              @click="openPreview(tpl.id)"
            >
              Xem trước
            </button>
          </div>
        </article>
      </div>
    </section>
  </AppLayout>
</template>

<style scoped>
.instantiate-card { display: grid; gap: var(--space-3); margin-bottom: var(--space-4); border-color: var(--accent); }
.instantiate-form { display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); align-items: end; }
.progress-steps { margin: 0; padding-left: 1.25rem; display: grid; gap: .35rem; font-size: .9rem; }
.progress-steps li { display: flex; justify-content: space-between; gap: var(--space-2); }
.step-done { color: var(--success, #15803d); }
.step-failed { color: var(--danger, #b91c1c); font-weight: 600; }
.toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--space-3); margin-bottom: var(--space-4); }
.title-wrap { display: flex; align-items: center; gap: var(--space-2); }
.filters { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
.empty-library { display: grid; justify-items: center; gap: var(--space-2); padding: var(--space-4) 0; }
.map-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: var(--space-3); }
.map-card { border: 1px solid var(--border); border-radius: var(--radius); padding: var(--space-3); display: grid; gap: var(--space-2); align-content: space-between; cursor: pointer; transition: border-color .15s, box-shadow .15s; }
.map-card:hover { border-color: color-mix(in srgb, var(--accent) 55%, var(--border)); }
.map-card.is-selected { border-color: var(--accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 22%, transparent); background: color-mix(in srgb, var(--accent) 4%, #fff); }
.card-badges { display: flex; flex-wrap: wrap; gap: .4rem; }
.badge { padding: .15rem .5rem; border-radius: 999px; background: var(--bg-subtle, #f1f5f9); font-size: .8rem; font-weight: 600; }
.card-desc { margin: 0; color: var(--text-muted); font-size: .92rem; }
.card-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-2); margin: var(--space-2) 0; font-size: .85rem; }
.card-stats dt { color: var(--text-muted); font-size: .78rem; }
.card-stats dd { margin: 0; font-weight: 600; }
.card-actions { display: flex; justify-content: flex-end; }
</style>
