// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../stores/authStore';
import ChallengeEditorPanel from './ChallengeEditorPanel.vue';

describe('Phase 4.4: ChallengeEditorPanel', () => {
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

  it('validates public/secret config and creates challenge without logging secret_config', async () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            id: 41,
            room_id: 3,
            game_object_id: null,
            type: 'multiple_choice',
            title: 'Binary Quiz',
            description: null,
            public_config: { prompt: '1010?', options: ['8', '10'] },
            secret_config: { correct_answer: '10' },
            sort_order: 1,
            status: 'active',
            created_at: null,
            updated_at: null,
          },
        }),
        { status: 201 },
      ),
    );

    const wrapper = mount(ChallengeEditorPanel, {
      props: {
        roomId: 3,
        objects: [],
        challenges: [],
        isDraft: true,
      },
    });

    await wrapper.find('input[aria-label="Tiêu đề thử thách"]').setValue('Binary Quiz');
    await wrapper
      .find('textarea[aria-label="Cấu hình hiển thị (JSON)"]')
      .setValue('{"prompt":"1010?","options":["8","10"]}');
    await wrapper
      .find('textarea[aria-label="Cấu hình đáp án bí mật (JSON)"]')
      .setValue('{"correct_answer":"10"}');

    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(wrapper.emitted('update:challenges')?.[0]?.[0]).toHaveLength(1);
    expect(consoleSpy).not.toHaveBeenCalled();
  });

  it('rejects invalid secret_config JSON before sending request', async () => {
    const wrapper = mount(ChallengeEditorPanel, {
      props: {
        roomId: 3,
        objects: [],
        challenges: [],
        isDraft: true,
      },
    });

    await wrapper.find('input[aria-label="Tiêu đề thử thách"]').setValue('Bad Secret');
    await wrapper.find('textarea[aria-label="Cấu hình đáp án bí mật (JSON)"]').setValue('{invalid');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(wrapper.text()).toContain('Cấu hình đáp án bí mật: Cú pháp JSON không hợp lệ.');
    expect(fetchMock).toHaveBeenCalledTimes(1); // Only login call
  });

  it('displays placeholder badge and strips marker when teacher saves real answer', async () => {
    const placeholderChallenge = {
      id: 55,
      room_id: 3,
      game_object_id: null,
      type: 'multiple_choice' as const,
      title: 'Mẫu trắc nghiệm',
      description: null,
      public_config: { prompt: 'Câu hỏi?', options: ['A', 'B'] },
      secret_config: { correct_answer: 'A', _template_placeholder: true },
      sort_order: 1,
      status: 'active' as const,
      created_at: null,
      updated_at: null,
    };

    fetchMock.mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      return Response.json({ data: { ...placeholderChallenge, ...body } });
    });

    const wrapper = mount(ChallengeEditorPanel, {
      props: {
        roomId: 3,
        objects: [],
        challenges: [placeholderChallenge],
        isDraft: true,
      },
    });

    expect(wrapper.text()).toContain('Cần cập nhật đáp án');
    await wrapper.findAll('button').find((b) => b.text() === 'Chỉnh sửa')!.trigger('click');
    await wrapper.find('textarea[aria-label="Cấu hình đáp án bí mật (JSON)"]').setValue('{"correct_answer":"B"}');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    const updated = wrapper.emitted('update:challenges')?.[0]?.[0] as Array<{ secret_config: Record<string, unknown> }>;
    expect(updated[0]!.secret_config).toEqual({ correct_answer: 'B' });
    expect(updated[0]!.secret_config._template_placeholder).toBeUndefined();
  });

  it('creates a multiple_choice challenge using only visual no-code fields without editing raw JSON', async () => {
    let sentPayload: Record<string, unknown> | null = null;
    fetchMock.mockImplementation(async (_url, init) => {
      sentPayload = JSON.parse(String(init?.body ?? '{}'));
      return Response.json(
        {
          data: {
            id: 77,
            room_id: 3,
            sort_order: 1,
            ...sentPayload,
          },
        },
        { status: 201 },
      );
    });

    const wrapper = mount(ChallengeEditorPanel, {
      props: {
        roomId: 3,
        objects: [],
        challenges: [],
        isDraft: true,
      },
    });

    await wrapper.find('input[aria-label="Tiêu đề thử thách"]').setValue('Câu hỏi Địa lý');
    await wrapper.find('input[aria-label="Câu hỏi hiển thị cho học sinh"]').setValue('Thủ đô của Việt Nam là gì?');
    await wrapper.find('input[aria-label="Phương án 1"]').setValue('TP.HCM');
    await wrapper.find('input[aria-label="Phương án 2"]').setValue('Hà Nội');
    await wrapper.find('input[aria-label="Chọn phương án 2 là đáp án đúng"]').setValue(true);
    // Editing the selected option's text afterwards must keep correct_answer synced!
    await wrapper.find('input[aria-label="Phương án 2"]').setValue('Thủ đô Hà Nội');

    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(sentPayload).not.toBeNull();
    expect(sentPayload!.public_config).toEqual({
      prompt: 'Thủ đô của Việt Nam là gì?',
      options: ['TP.HCM', 'Thủ đô Hà Nội'],
    });
    expect(sentPayload!.secret_config).toEqual({
      correct_answer: 'Thủ đô Hà Nội',
    });
  });
});
