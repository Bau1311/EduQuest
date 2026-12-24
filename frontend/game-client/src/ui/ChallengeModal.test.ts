// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runtimeState } from '../services/runtimeState';
import type { ChallengeStudentData } from '../types/api';
import { ChallengeModal } from './ChallengeModal';

function makeChallenge(
  type: ChallengeStudentData['type'],
  publicConfig: Record<string, unknown>,
  id = 42,
): ChallengeStudentData {
  return {
    id,
    room_id: 1,
    game_object_id: 2,
    type,
    title: `Test ${type}`,
    description: null,
    public_config: publicConfig,
    sort_order: 1,
    status: 'active',
  };
}

describe('Phase 6.6: ChallengeModal authoritative submission', () => {
  const fetchMock = vi.fn();
  let container: HTMLDivElement;
  let modal: ChallengeModal;

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    runtimeState.setBundle(null, {
      id: 10,
      user_id: 1,
      game_id: 1,
      current_room_id: 1,
      status: 'active',
      total_score: 0,
      total_xp: 0,
      started_at: null,
      expires_at: null,
      completed_at: null,
      completed_challenge_ids: [],
      inventory_items: [],
      unlocks: [],
      rewards: [],
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    modal = new ChallengeModal(container);
  });

  afterEach(() => {
    modal.destroy();
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('submits answer to authoritative backend API and updates session score/xp', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            challenge_id: 42,
            is_correct: true,
            is_completed: true,
            score_awarded: 100,
            xp_awarded: 50,
            attempts_count: 1,
            feedback: 'Challenge completed.',
            session: {
              id: 10,
              user_id: 1,
              game_id: 1,
              current_room_id: 1,
              status: 'active',
              total_score: 100,
              total_xp: 50,
              started_at: null,
              expires_at: null,
              completed_at: null,
              completed_challenge_ids: [42],
              inventory_items: [],
              unlocks: [],
              rewards: [],
            },
          },
        }),
        { status: 200 },
      ),
    );

    runtimeState.openChallenge(
      makeChallenge('multiple_choice', { prompt: 'Pick A or B', options: ['A', 'B'] }),
    );

    const form = container.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));
    await Promise.resolve();
    expect(container.querySelector('[data-testid="challenge-feedback"]')?.textContent).toContain(
      'Please provide an answer',
    );
    expect(fetchMock).not.toHaveBeenCalled();

    const radio = container.querySelector('input[type="radio"]') as HTMLInputElement;
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    form.dispatchEvent(new Event('submit'));
    await new Promise((r) => setTimeout(r, 10));

    expect(container.querySelector('[data-testid="challenge-feedback"]')?.textContent).toContain(
      '+100 Score, +50 XP',
    );
    expect(runtimeState.getState().session?.total_score).toBe(100);
    expect(runtimeState.getState().session?.total_xp).toBe(50);
  });

  it('renders text_answer, code_cipher, sequence_order, and item_interaction and closes on cancel', async () => {
    let idx = 100;
    for (const [type, cfg] of [
      ['text_answer', { prompt: 'Enter word' }],
      ['code_cipher', { prompt: 'Decode', cipher_text: 'KHOOR' }],
      ['sequence_order', { prompt: 'Order', items: ['1', '2'] }],
      ['item_interaction', { prompt: 'Use key' }],
    ] as const) {
      runtimeState.openChallenge(makeChallenge(type, cfg, idx++));
      expect(container.textContent).toContain(`Type: ${type}`);
      expect(container.querySelector('[data-testid="challenge-input"]')).not.toBeNull();
    }

    (container.querySelector('[data-testid="challenge-cancel"]') as HTMLButtonElement).click();
    expect(runtimeState.getState().activeChallenge).toBeNull();
    expect(container.style.display).toBe('none');
  });
});
