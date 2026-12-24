// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runtimeState } from '../services/runtimeState';
import type { ChallengeStudentData } from '../types/api';
import { ChallengeModal } from './ChallengeModal';

function makeChallenge(
  type: ChallengeStudentData['type'],
  publicConfig: Record<string, unknown>,
): ChallengeStudentData {
  return {
    id: Math.floor(Math.random() * 1000) + 1,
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

describe('Phase 5.4: ChallengeModal', () => {
  let container: HTMLDivElement;
  let modal: ChallengeModal;

  beforeEach(() => {
    runtimeState.reset();
    container = document.createElement('div');
    document.body.appendChild(container);
    modal = new ChallengeModal(container);
  });

  afterEach(() => {
    modal.destroy();
    container.remove();
  });

  it('renders multiple_choice, rejects empty submit, and returns pending_phase_6 on valid input', async () => {
    runtimeState.openChallenge(
      makeChallenge('multiple_choice', { prompt: 'Pick A or B', options: ['A', 'B'] }),
    );

    const form = container.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));
    await Promise.resolve();
    expect(container.querySelector('[data-testid="challenge-feedback"]')?.textContent).toContain(
      'Please provide an answer',
    );

    const radio = container.querySelector('input[type="radio"]') as HTMLInputElement;
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    form.dispatchEvent(new Event('submit'));
    await Promise.resolve();

    expect(container.querySelector('[data-testid="challenge-feedback"]')?.textContent).toContain(
      'pending Phase 6',
    );
  });

  it('renders text_answer, code_cipher, sequence_order, and item_interaction and closes on cancel', async () => {
    for (const [type, cfg] of [
      ['text_answer', { prompt: 'Enter word' }],
      ['code_cipher', { prompt: 'Decode', cipher_text: 'KHOOR' }],
      ['sequence_order', { prompt: 'Order', items: ['1', '2'] }],
      ['item_interaction', { prompt: 'Use key' }],
    ] as const) {
      runtimeState.openChallenge(makeChallenge(type, cfg));
      expect(container.textContent).toContain(`Type: ${type}`);
      expect(container.querySelector('[data-testid="challenge-input"]')).not.toBeNull();
    }

    (container.querySelector('[data-testid="challenge-cancel"]') as HTMLButtonElement).click();
    expect(runtimeState.getState().activeChallenge).toBeNull();
    expect(container.style.display).toBe('none');
  });
});
