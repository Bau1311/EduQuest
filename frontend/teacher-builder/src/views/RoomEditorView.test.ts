// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRouter } from '../router';
import { useAuthStore } from '../stores/authStore';
import RoomEditorView from './RoomEditorView.vue';

describe('Phase 4.3: Room & GameObject Editor', () => {
  const fetchMock = vi.fn();

  beforeEach(async () => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    useAuthStore().resetForTesting();

    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            token: 'teacher-token',
            token_type: 'Bearer',
            expires_at: futureExpiry,
            user: {
              id: 2,
              name: 'Teacher One',
              email: 'teacher@eduquest.test',
              role: 'teacher',
              status: 'active',
              last_login_at: null,
            },
          },
        }),
        { status: 200 },
      ),
    );
    await useAuthStore().login('teacher@eduquest.test', 'StrongPass123!');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('creates a GameObject and rejects unsafe JSON config before calling API', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 7,
              course_id: 10,
              title: 'Draft Escape',
              description: null,
              status: 'draft',
              version: 1,
              published_at: null,
              created_at: null,
              updated_at: null,
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 3,
              game_id: 7,
              name: 'Entry Hall',
              description: null,
              sort_order: 1,
              layout: null,
              created_at: null,
              updated_at: null,
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 12,
              room_id: 3,
              type: 'door',
              name: 'North Door',
              x: 10,
              y: 20,
              sort_order: 1,
              config: { locked: true },
              created_at: null,
              updated_at: null,
            },
          }),
          { status: 201 },
        ),
      );

    const router = createAppRouter(true);
    await router.push('/games/7/rooms/3');
    await router.isReady();

    const wrapper = mount(RoomEditorView, { global: { plugins: [router] } });
    await flushPromises();
    expect(wrapper.text()).toContain('Challenge authoring is unavailable');
    const challengePanel = wrapper.get('.challenge-card');
    expect(challengePanel.text()).toContain('CR-01 pending');
    expect(challengePanel.find('fieldset[disabled] select').exists()).toBe(true);
    expect(challengePanel.find('button[type="submit"]').exists()).toBe(false);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/challenges'))).toBe(false);
    await wrapper.get('#room-objects .navigator-add').trigger('click');

    // Unsafe script in config is rejected client-side
    await wrapper.find('input[aria-label="Object Name"]').setValue('Bad Door');
    await wrapper.find('textarea[aria-label="Object Config JSON"]').setValue('{"x":"<script>alert(1)</script>"}');
    await wrapper.get('form[aria-label="Object details"]').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('prohibited script');

    // Valid object succeeds
    await wrapper.find('input[aria-label="Object Name"]').setValue('North Door');
    await wrapper.find('textarea[aria-label="Object Config JSON"]').setValue('{"locked": true}');
    await wrapper.get('form[aria-label="Object details"]').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('North Door');
  });
});
