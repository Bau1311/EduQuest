// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRouter } from '../router';
import { useAuthStore } from '../stores/authStore';
import GamePreviewView from './GamePreviewView.vue';

describe('Phase 4.5: GamePreviewView & Publish', () => {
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

  it('renders structural preview without exposing secret_config and publishes game', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 7,
              course_id: 10,
              title: 'Cipher Escape',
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
            data: [
              {
                id: 3,
                game_id: 7,
                name: 'Entry Hall',
                description: null,
                sort_order: 1,
                layout: null,
                created_at: null,
                updated_at: null,
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: 12,
                room_id: 3,
                type: 'door',
                name: 'North Door',
                x: 10,
                y: 20,
                sort_order: 1,
                config: null,
                created_at: null,
                updated_at: null,
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: 41,
                room_id: 3,
                game_object_id: 12,
                type: 'multiple_choice',
                title: 'Binary Quiz',
                description: null,
                public_config: { prompt: 'What is 1010?' },
                secret_config: { correct_answer: 'TOP_SECRET_10' },
                sort_order: 1,
                status: 'active',
                created_at: null,
                updated_at: null,
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 7,
              course_id: 10,
              title: 'Cipher Escape',
              description: null,
              status: 'published',
              version: 1,
              published_at: '2026-12-24T10:00:00Z',
              created_at: null,
              updated_at: null,
            },
          }),
          { status: 200 },
        ),
      );

    const router = createAppRouter(true);
    await router.push('/games/7/preview');
    await router.isReady();

    const wrapper = mount(GamePreviewView, { global: { plugins: [router] } });
    await flushPromises();

    expect(wrapper.text()).toContain('Entry Hall');
    expect(wrapper.text()).toContain('North Door');
    expect(wrapper.text()).toContain('What is 1010?');
    expect(wrapper.text()).not.toContain('TOP_SECRET_10');

    await wrapper.find('[data-testid="preview-publish-btn"]').trigger('click');
    await wrapper.find('.dialog-box .btn-danger').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Game published successfully.');
  });
});
