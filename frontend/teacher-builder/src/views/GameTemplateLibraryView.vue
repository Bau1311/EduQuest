<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { coursesApi } from '../api/courses';
import AppLayout from '../components/AppLayout.vue';
import CatalogSearch from '../components/CatalogSearch.vue';
import FormField from '../components/FormField.vue';
import TemplateMiniMapPreview from '../components/TemplateMiniMapPreview.vue';
import {
  countTemplateStats,
  filterGameTemplates,
  GAME_TEMPLATES,
  getGameTemplateById,
  TEMPLATE_CATEGORY_LABELS,
  TEMPLATE_DIFFICULTY_LABELS,
  type GameTemplate,
  type TemplateCategory,
  type TemplateDifficulty,
} from '../catalog/gameTemplates';
import { useResourceRequest } from '../composables/useResourceRequest';
import { useAuthStore } from '../stores/authStore';
import { OBJECT_TYPE_LABELS } from '../utils/objectPresentation';
import {
  createInstantiationState,
  runTemplateInstantiation,
  type TemplateInstantiationState,
} from '../utils/templateInstantiator';
import { vi } from '../i18n';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const owner = computed(() => auth.hasRole(['teacher', 'admin']) ? auth.state.user?.id ?? null : null);

const { data: coursesData, loading: coursesLoading, loadError: coursesError, reload: reloadCourses } =
  useResourceRequest(owner, {
    loadMessage: 'Không thể tải danh sách khóa học.',
    load: (_id, signal) => coursesApi.list(signal),
  });

const activeCourses = computed(() => (coursesData.value ?? []).filter((c) => c.status === 'active'));

const query = ref('');
const topicFilter = ref('');
const categoryFilter = ref<TemplateCategory | ''>('');
const difficultyFilter = ref<TemplateDifficulty | ''>('');

const topics = computed(() => [...new Set(GAME_TEMPLATES.map((t) => t.topic))]);
const filteredTemplates = computed(() =>
  filterGameTemplates(
    GAME_TEMPLATES,
    query.value,
    topicFilter.value,
    categoryFilter.value,
    difficultyFilter.value,
  ),
);

const selectedTemplateId = ref<string>('');
const previewTemplate = computed<GameTemplate | null>(
  () => (selectedTemplateId.value ? getGameTemplateById(selectedTemplateId.value) ?? null : null),
);

const targetCourseId = ref<number | ''>('');
const customTitle = ref('');
const formError = ref<string | null>(null);
const creating = ref(false);
const instantiation = ref<TemplateInstantiationState | null>(null);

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

watch(
  previewTemplate,
  (tpl) => {
    if (tpl) {
      customTitle.value = tpl.title;
      instantiation.value = null;
      formError.value = null;
    }
  },
  { immediate: true },
);

function clearFilters(): void {
  query.value = '';
  topicFilter.value = '';
  categoryFilter.value = '';
  difficultyFilter.value = '';
}

function selectTemplate(id: string): void {
  selectedTemplateId.value = id;
}

async function startOrRetryInstantiation(isRetry = false): Promise<void> {
  const tpl = previewTemplate.value;
  if (!tpl || creating.value) return;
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
    instantiation.value.templateId !== tpl.id ||
    instantiation.value.courseId !== targetCourseId.value
  ) {
    instantiation.value = createInstantiationState(tpl, targetCourseId.value, title);
  }

  creating.value = true;
  try {
    const gameId = await runTemplateInstantiation(tpl, instantiation.value);
    await router.push({ name: 'game-workspace', params: { gameId } });
  } catch {
    formError.value = instantiation.value.error ?? 'Khởi tạo trò chơi chưa hoàn tất. Bạn có thể bấm thử lại để tiếp tục.';
  } finally {
    creating.value = false;
  }
}
</script>

<template>
  <AppLayout>
    <header class="page-header">
      <div>
        <h1>Thư viện mẫu trò chơi</h1>
        <p>Chọn mẫu trò chơi giáo dục có sẵn để khởi tạo nhanh, sau đó tùy chỉnh chi tiết trong Teacher Builder.</p>
      </div>
      <RouterLink :to="{ name: 'games' }" class="btn-secondary">Danh sách trò chơi</RouterLink>
    </header>

    <section class="card" aria-label="Bộ lọc mẫu trò chơi">
      <div class="toolbar">
        <div class="title-wrap">
          <h2>Danh sách mẫu</h2>
          <span class="meta-text">{{ filteredTemplates.length }} mẫu</span>
        </div>
        <div class="filters">
          <CatalogSearch
            v-model="query"
            label="Tìm kiếm mẫu trò chơi"
            placeholder="Tìm theo tên hoặc mô tả…"
          />
          <select v-model="topicFilter" aria-label="Lọc theo chủ đề">
            <option value="">Tất cả chủ đề</option>
            <option v-for="topic in topics" :key="topic" :value="topic">{{ topic }}</option>
          </select>
          <select v-model="categoryFilter" aria-label="Lọc theo thể loại">
            <option value="">Tất cả thể loại</option>
            <option v-for="(label, key) in TEMPLATE_CATEGORY_LABELS" :key="key" :value="key">{{ label }}</option>
          </select>
          <select v-model="difficultyFilter" aria-label="Lọc theo độ khó">
            <option value="">Tất cả độ khó</option>
            <option v-for="(label, key) in TEMPLATE_DIFFICULTY_LABELS" :key="key" :value="key">{{ label }}</option>
          </select>
        </div>
      </div>

      <div v-if="!filteredTemplates.length" class="empty-library">
        <p class="empty-state">Không tìm thấy mẫu trò chơi phù hợp.</p>
        <button type="button" class="btn-secondary" @click="clearFilters">Xóa bộ lọc</button>
      </div>

      <div v-else class="template-grid">
        <article
          v-for="tpl in filteredTemplates"
          :key="tpl.id"
          class="template-card"
          :class="{ 'is-selected': previewTemplate?.id === tpl.id }"
          @click="selectTemplate(tpl.id)"
        >
          <div class="template-card-head">
            <span class="template-badge">{{ TEMPLATE_DIFFICULTY_LABELS[tpl.difficulty] }}</span>
            <span class="meta-text">{{ tpl.estimatedMinutes }} phút</span>
          </div>
          <TemplateMiniMapPreview :rooms="tpl.rooms" compact />
          <h3>{{ tpl.title }}</h3>
          <p class="meta-text">{{ tpl.description }}</p>
          <p class="template-stats">
            <span>{{ countTemplateStats(tpl).rooms }} phòng</span> ·
            <span>{{ countTemplateStats(tpl).objects }} vật thể</span> ·
            <span>{{ countTemplateStats(tpl).challenges }} thử thách</span>
          </p>
          <div class="actions-row">
            <button type="button" class="btn-secondary" @click="selectTemplate(tpl.id)">Xem chi tiết</button>
            <button type="button" class="btn-primary" @click="selectTemplate(tpl.id)">Sử dụng mẫu</button>
          </div>
        </article>
      </div>
    </section>

    <section v-if="previewTemplate" class="card template-preview" aria-label="Xem trước và khởi tạo mẫu trò chơi">
      <div class="preview-columns">
        <div class="preview-details">
          <div class="title-wrap">
            <h2>{{ previewTemplate.title }}</h2>
            <span class="template-badge">{{ TEMPLATE_CATEGORY_LABELS[previewTemplate.category] }}</span>
            <span class="template-badge">{{ TEMPLATE_DIFFICULTY_LABELS[previewTemplate.difficulty] }}</span>
            <span class="meta-text">{{ previewTemplate.estimatedMinutes }} phút</span>
          </div>
          <p class="preview-desc">{{ previewTemplate.description }}</p>

          <h3>Mục tiêu học tập</h3>
          <ul class="bullet-list">
            <li v-for="(obj, i) in previewTemplate.learningObjectives" :key="i">{{ obj }}</li>
          </ul>

          <h3>Nội dung có thể tùy chỉnh sau khi tạo</h3>
          <ul class="bullet-list">
            <li v-for="(item, i) in previewTemplate.customizableParts" :key="i">{{ item }}</li>
          </ul>
          <p class="info-banner">{{ previewTemplate.teacherGuide }}</p>

          <h3>Minh họa bố cục bản đồ</h3>
          <TemplateMiniMapPreview :rooms="previewTemplate.rooms" />

          <h3>Cấu trúc phòng &amp; thử thách</h3>
          <ol class="room-preview-list">
            <li v-for="room in previewTemplate.rooms" :key="room.key" class="room-preview-item">
              <strong>{{ room.name }}</strong>
              <p class="meta-text">{{ room.description }}</p>
              <p class="meta-text">
                <strong>Vật thể:</strong>
                {{ room.objects.map((o) => `${o.name} (${OBJECT_TYPE_LABELS[o.type]})`).join(', ') }}
              </p>
              <p class="meta-text">
                <strong>Thử thách:</strong>
                {{ room.challenges.map((c) => `${c.title} (${vi.challengeEditor.types[c.type]})`).join(', ') }}
              </p>
            </li>
          </ol>
        </div>

        <aside class="instantiate-box" aria-label="Khởi tạo trò chơi từ mẫu">
          <h3>Khởi tạo trò chơi mới</h3>
          <p class="meta-text">Trò chơi sẽ được tạo ở trạng thái <strong>Bản nháp</strong> để bạn chỉnh sửa trước khi xuất bản.</p>

          <p v-if="coursesLoading" class="meta-text" role="status">Đang tải danh sách khóa học…</p>
          <div v-else-if="coursesError" class="error-banner">
            <p role="alert">{{ coursesError }}</p>
            <button type="button" class="btn-secondary" @click="reloadCourses">Thử lại</button>
          </div>
          <p v-else-if="!activeCourses.length" class="warn-banner">
            Bạn chưa có khóa học nào đang hoạt động. Hãy tạo khóa học trước khi khởi tạo trò chơi.
          </p>

          <form @submit.prevent="startOrRetryInstantiation(false)">
            <FormField v-slot="{ input }" label="Khóa học đích">
              <select v-bind="input" v-model="targetCourseId" aria-label="Chọn khóa học đích" :disabled="creating || !activeCourses.length">
                <option value="" disabled>Chọn khóa học</option>
                <option v-for="course in activeCourses" :key="course.id" :value="course.id">
                  {{ course.title }} ({{ course.code }})
                </option>
              </select>
            </FormField>

            <FormField v-slot="{ input }" label="Tên trò chơi mới">
              <input v-bind="input" v-model="customTitle" type="text" maxlength="255" aria-label="Tên trò chơi mới" :disabled="creating" />
            </FormField>

            <p v-if="formError" role="alert" class="error-banner">{{ formError }}</p>

            <div class="actions-row">
              <button
                type="submit"
                class="btn-primary"
                :disabled="creating || !activeCourses.length"
              >
                {{ creating ? 'Đang tạo trò chơi…' : 'Tạo trò chơi từ mẫu' }}
              </button>
              <button
                v-if="instantiation && !instantiation.completed && !creating"
                type="button"
                class="btn-secondary"
                @click="startOrRetryInstantiation(true)"
              >
                Thử lại bước lỗi
              </button>
            </div>
          </form>

          <ol v-if="instantiation" class="progress-steps" aria-label="Tiến trình khởi tạo">
            <li v-for="step in instantiation.steps" :key="step.key" :class="`step--${step.status}`">
              <span class="step-label">{{ step.label }}</span>
              <span class="step-status">
                {{
                  step.status === 'done'
                    ? 'Hoàn tất'
                    : step.status === 'running'
                      ? 'Đang tạo…'
                      : step.status === 'failed'
                        ? 'Lỗi'
                        : 'Chờ'
                }}
              </span>
              <p v-if="step.error" class="meta-text step-err">{{ step.error }}</p>
            </li>
          </ol>
        </aside>
      </div>
    </section>
  </AppLayout>
</template>

<style scoped>
.template-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(16.5rem, 1fr));
  gap: var(--space-3);
  margin-top: var(--space-3);
}
.template-card {
  display: flex;
  flex-direction: column;
  gap: .45rem;
  padding: var(--space-3);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface-alt);
  cursor: pointer;
  transition: border-color .15s, box-shadow .15s, background-color .15s;
}
.template-card:hover { border-color: color-mix(in srgb, var(--accent) 55%, var(--line)); }
.template-card.is-selected {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 22%, transparent);
  background: var(--accent-soft);
}
.template-card-head { display: flex; justify-content: space-between; align-items: center; }
.template-badge {
  display: inline-flex;
  padding: .15rem .5rem;
  border-radius: 999px;
  font-size: .74rem;
  font-weight: 650;
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--accent-hover);
}
.template-stats { font-size: .82rem; font-weight: 600; color: var(--ink); margin-top: auto; }
.empty-library { display: flex; flex-direction: column; align-items: center; gap: .5rem; padding: 1rem 0; }

.preview-columns {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(17rem, 1fr);
  gap: var(--space-4);
  align-items: start;
}
.preview-desc { margin: .5rem 0 1rem; }
.bullet-list { margin: .35rem 0 1rem; padding-left: 1.2rem; }
.room-preview-list { margin: .5rem 0 0; padding-left: 1.2rem; display: grid; gap: .6rem; }
.room-preview-item { padding: .6rem .75rem; border: 1px solid var(--line); border-radius: var(--radius-sm); background: var(--surface-alt); }
.instantiate-box {
  padding: var(--space-3);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface-alt);
}
.instantiate-box form { margin-top: .75rem; }
.progress-steps { list-style: none; padding: 0; margin: .85rem 0 0; display: grid; gap: .35rem; font-size: .82rem; }
.progress-steps li {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: .25rem;
  padding: .35rem .5rem;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--line);
}
.step--done { border-color: var(--success-ink); color: var(--success-ink); }
.step--failed { border-color: #dc2626; color: #991b1b; }
.step-err { width: 100%; color: #991b1b; }
@media (max-width: 960px) {
  .preview-columns { grid-template-columns: 1fr; }
}
</style>
