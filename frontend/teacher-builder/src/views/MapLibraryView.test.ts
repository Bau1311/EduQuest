// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAP_TEMPLATES } from '../catalog/mapTemplates';
import { createAppRouter } from '../router';
import { useAuthStore } from '../stores/authStore';
import MapLibraryView from './MapLibraryView.vue';

describe('Phase 5.3 & 5.5: MapLibraryView, Preview & Instantiation', () => {
  const fetchMock = vi.fn();

  beforeEach(async () => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    useAuthStore().resetForTesting();

    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: {
          token: 'teacher-token',
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          user: { id: 2, name: 'Teacher', role: 'teacher', status: 'active' },
        },
      }),
    );
    await useAuthStore().login('t@eduquest.test', 'StrongPass123!');
    fetchMock.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function openMapLibrary(courses = [{ id: 1, code: 'TIN10', title: 'Tin học 10', status: 'active' }]) {
    fetchMock.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      const method = init?.method ?? 'GET';
      if (path === '/courses' && method === 'GET') {
        return Response.json({ data: courses, meta: { current_page: 1, last_page: 1, per_page: 15, total: courses.length } });
      }
      throw new Error(`Unexpected request ${method} ${path}`);
    });

    const router = createAppRouter(true);
    await router.push('/maps');
    const wrapper = mount(MapLibraryView, { global: { plugins: [router] } });
    await flushPromises();
    return { router, wrapper };
  }

  it('displays navigation link to Map Library and renders all 5 catalog templates', async () => {
    const { wrapper } = await openMapLibrary();
    expect(wrapper.find('a[href="/maps"]').text()).toContain('Thư viện bản đồ');
    expect(wrapper.findAll('[data-testid="map-card"]')).toHaveLength(5);
    for (const tpl of MAP_TEMPLATES) {
      expect(wrapper.text()).toContain(tpl.name);
    }
    wrapper.unmount();
  });

  it('supports search by name/description, theme filter, difficulty filter, combined filters, and empty state', async () => {
    const { wrapper } = await openMapLibrary();

    const searchInput = wrapper.get('input[type="search"]');
    await searchInput.setValue('Thư viện bí mật');
    expect(wrapper.findAll('[data-testid="map-card"]')).toHaveLength(1);
    expect(wrapper.text()).toContain('Lớp học và Thư viện bí mật');

    await searchInput.setValue('Chìa khóa Đá Cổ');
    expect(wrapper.findAll('[data-testid="map-card"]')).toHaveLength(1);
    expect(wrapper.text()).toContain('Khu rừng và Hang động cổ');

    await searchInput.setValue('');
    const themeSelect = wrapper.get('select[aria-label="Lọc theo chủ đề bản đồ"]');
    await themeSelect.setValue('science');
    expect(wrapper.findAll('[data-testid="map-card"]')).toHaveLength(1);
    expect(wrapper.text()).toContain('Trạm nghiên cứu không gian');

    const difficultySelect = wrapper.get('select[aria-label="Lọc theo độ khó bản đồ"]');
    await difficultySelect.setValue('easy');
    expect(wrapper.find('[data-testid="map-empty-state"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Không tìm thấy bản đồ phù hợp.');

    await wrapper.get('[data-testid="map-empty-state"] button').trigger('click');
    expect(wrapper.findAll('[data-testid="map-card"]')).toHaveLength(5);

    await difficultySelect.setValue('medium');
    expect(wrapper.findAll('[data-testid="map-card"]')).toHaveLength(2);
    wrapper.unmount();
  });

  it('renders map preview with rooms, objects, challenge slots, connections, validation, and no secrets', async () => {
    const { wrapper } = await openMapLibrary();

    await wrapper.get('[data-testid="preview-map-mystery-secret-house"]').trigger('click');
    await flushPromises();

    const preview = wrapper.get('[data-testid="map-preview-panel"]');
    expect(preview.findAll('[data-testid="map-preview-room"]')).toHaveLength(3);
    expect(preview.text()).toContain('Ngôi nhà cổ và Phòng bí mật');
    expect(preview.text()).toContain('Quản gia ngôi nhà cổ');
    expect(preview.text()).toContain('Giải mã thông điệp bức thư');
    expect(preview.text()).toContain('4 thử thách');

    const connections = preview.get('[data-testid="map-connections-list"]').text();
    expect(connections).toContain('Tiền sảnh');
    expect(connections).toContain('Thư phòng');
    expect(connections).toContain('chamber_key');

    expect(preview.get('[data-testid="map-validation-status"]').text()).toContain('Hợp lệ');
    expect(preview.text()).not.toContain('secret_config');
    expect(preview.text()).not.toContain('CHANGE_ME');
    expect(preview.text()).not.toContain('correct_answer');
    wrapper.unmount();
  });

  it('preserves filters when returning to list and does not send write APIs before confirmation', async () => {
    const { wrapper } = await openMapLibrary();

    const themeSelect = wrapper.get('select[aria-label="Lọc theo chủ đề bản đồ"]');
    await themeSelect.setValue('school');
    expect(wrapper.findAll('[data-testid="map-card"]')).toHaveLength(1);

    await wrapper.get('[data-testid="preview-map-school-secret-library"]').trigger('click');
    await flushPromises();

    await wrapper.get('[data-testid="map-preview-select"]').trigger('click');
    expect(wrapper.get('[data-testid="selected-map-banner"]').text()).toContain('Lớp học và Thư viện bí mật');

    // Only GET /courses was called, zero POST calls
    const postCalls = fetchMock.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === 'POST');
    expect(postCalls).toHaveLength(0);

    await wrapper.get('[data-testid="map-preview-back"]').trigger('click');
    expect(wrapper.findAll('[data-testid="map-card"]')).toHaveLength(1);
    expect((wrapper.get('select[aria-label="Lọc theo chủ đề bản đồ"]').element as HTMLSelectElement).value).toBe('school');
    wrapper.unmount();
  });

  it('instantiates a draft game from selected map and navigates to GameWorkspaceView', async () => {
    const { router, wrapper } = await openMapLibrary();
    let nextId = 50;
    const postPaths: string[] = [];

    fetchMock.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      const method = init?.method ?? 'GET';
      if (method === 'POST') {
        postPaths.push(path);
        if (path === '/courses/1/games') {
          return Response.json({ data: { id: 88, course_id: 1, title: 'Game từ bản đồ', status: 'draft' } }, { status: 201 });
        }
        return Response.json({ data: { id: ++nextId } }, { status: 201 });
      }
      throw new Error(`Unexpected ${method} ${path}`);
    });

    await wrapper.get('[data-testid="preview-map-school-secret-library"]').trigger('click');
    await wrapper.get('[data-testid="map-preview-select"]').trigger('click');
    await wrapper.get('input[aria-label="Tên trò chơi"]').setValue('Game từ bản đồ');
    await wrapper.get('form.instantiate-form').trigger('submit');
    await flushPromises();

    expect(postPaths[0]).toBe('/courses/1/games');
    expect(postPaths.some((p) => p.includes('/publish'))).toBe(false);
    expect(router.currentRoute.value.name).toBe('game-workspace');
    expect(router.currentRoute.value.params.gameId).toBe('88');
    wrapper.unmount();
  });

  it('blocks retry POST and warns teacher on ambiguous timeout error', async () => {
    const { wrapper } = await openMapLibrary();

    fetchMock.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname.replace('/api/v1', '');
      if (init?.method === 'POST' && path === '/courses/1/games') {
        throw new TypeError('Failed to fetch');
      }
      throw new Error(`Unexpected ${path}`);
    });

    await wrapper.get('[data-testid="preview-map-school-secret-library"]').trigger('click');
    await wrapper.get('[data-testid="map-preview-select"]').trigger('click');
    await wrapper.get('form.instantiate-form').trigger('submit');
    await flushPromises();

    expect(wrapper.get('[data-testid="map-instantiate-error"]').text()).toContain('hết thời gian chờ');
    expect(wrapper.find('[data-testid="map-instantiate-retry"]').exists()).toBe(false);
    expect((wrapper.get('[data-testid="map-instantiate-submit"]').element as HTMLButtonElement).disabled).toBe(true);
    wrapper.unmount();
  });
});
