import {
  authoritativeSubmissionAdapter,
  type ChallengeSubmissionAdapter,
} from '../services/challengeSubmissionAdapter';
import { runtimeState } from '../services/runtimeState';
import type { ChallengeStudentData } from '../types/api';

export class ChallengeModal {
  private readonly container: HTMLElement;
  private readonly adapter: ChallengeSubmissionAdapter;
  private unsubscribe: (() => void) | null = null;
  private activeChallengeId: number | null = null;
  private activeSubmitController: AbortController | null = null;
  private submitSeq = 0;

  constructor(
    container: HTMLElement,
    adapter: ChallengeSubmissionAdapter = authoritativeSubmissionAdapter,
  ) {
    this.container = container;
    this.adapter = adapter;
    this.unsubscribe = runtimeState.subscribe((state) => {
      if (state.activeChallenge) {
        if (this.activeChallengeId !== state.activeChallenge.id) {
          this.cancelPendingSubmission();
          this.activeChallengeId = state.activeChallenge.id;
          this.render(state.activeChallenge);
        }
      } else {
        this.cancelPendingSubmission();
        this.activeChallengeId = null;
        this.container.innerHTML = '';
        this.container.style.display = 'none';
      }
    });
  }

  private cancelPendingSubmission(): void {
    this.submitSeq += 1;
    if (this.activeSubmitController) {
      this.activeSubmitController.abort();
      this.activeSubmitController = null;
    }
  }

  private render(challenge: ChallengeStudentData): void {
    this.container.style.display = 'flex';
    this.container.innerHTML = '';

    const card = document.createElement('div');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.style.cssText =
      'background:#1e293b;color:#f8fafc;max-width:480px;width:92%;max-height:85vh;overflow-y:auto;padding:1.5rem;border-radius:8px;border:1px solid #475569;font-family:system-ui,sans-serif;';

    const title = document.createElement('h3');
    title.style.marginTop = '0';
    title.textContent = challenge.title;
    card.appendChild(title);

    const typeBadge = document.createElement('div');
    typeBadge.style.cssText = 'font-size:12px;color:#93c5fd;margin-bottom:0.75rem;';
    typeBadge.textContent = `Type: ${challenge.type}`;
    card.appendChild(typeBadge);

    const promptText =
      typeof challenge.public_config.prompt === 'string'
        ? challenge.public_config.prompt
        : challenge.description ?? 'Complete this challenge.';

    const promptEl = document.createElement('p');
    promptEl.textContent = promptText;
    card.appendChild(promptEl);

    const form = document.createElement('form');
    const getAnswer = this.buildTypeInputs(form, challenge);

    const feedback = document.createElement('p');
    feedback.setAttribute('data-testid', 'challenge-feedback');
    feedback.style.cssText = 'font-size:0.9rem;min-height:1.25rem;color:#fcd34d;';
    form.appendChild(feedback);

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;justify-content:flex-end;gap:0.75rem;margin-top:1rem;';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Close';
    cancelBtn.setAttribute('data-testid', 'challenge-cancel');
    cancelBtn.style.cssText =
      'padding:0.45rem 0.9rem;background:#334155;color:#f8fafc;border:none;border-radius:4px;cursor:pointer;';
    cancelBtn.addEventListener('click', () => {
      runtimeState.openChallenge(null);
    });

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.textContent = 'Submit';
    submitBtn.setAttribute('data-testid', 'challenge-submit');
    submitBtn.style.cssText =
      'padding:0.45rem 0.9rem;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer;';

    actions.appendChild(cancelBtn);
    actions.appendChild(submitBtn);
    form.appendChild(actions);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (this.activeSubmitController !== null) {
        return;
      }

      const seq = ++this.submitSeq;
      const controller = new AbortController();
      this.activeSubmitController = controller;
      submitBtn.disabled = true;
      feedback.textContent = 'Submitting answer...';
      feedback.style.color = '#cbd5e1';
      const submittedChallengeId = challenge.id;

      try {
        const result = await this.adapter.submit(
          challenge,
          {
            challengeId: challenge.id,
            answer: getAnswer(),
          },
          { signal: controller.signal },
        );
        if (
          seq !== this.submitSeq ||
          controller.signal.aborted ||
          this.activeChallengeId !== submittedChallengeId ||
          result.status === 'aborted'
        ) {
          return;
        }
        feedback.textContent = result.message;
        feedback.style.color =
          result.status === 'accepted' ? '#86efac' : '#fca5a5';
      } catch {
        if (
          seq !== this.submitSeq ||
          controller.signal.aborted ||
          this.activeChallengeId !== submittedChallengeId
        ) {
          return;
        }
        feedback.textContent =
          'Submission failed due to a server error. Your answer was preserved — try again.';
        feedback.style.color = '#fca5a5';
      } finally {
        if (this.activeSubmitController === controller) {
          this.activeSubmitController = null;
        }
        if (this.activeChallengeId === submittedChallengeId) {
          submitBtn.disabled = false;
        }
      }
    });

    card.appendChild(form);
    this.container.appendChild(card);
  }

  private buildTypeInputs(
    form: HTMLFormElement,
    challenge: ChallengeStudentData,
  ): () => string | string[] {
    if (challenge.type === 'multiple_choice') {
      const options = Array.isArray(challenge.public_config.options)
        ? challenge.public_config.options.map(String)
        : [];
      let selected = '';

      const list = document.createElement('div');
      list.style.cssText = 'display:flex;flex-direction:column;gap:0.4rem;margin:0.75rem 0;';
      for (const opt of options) {
        const label = document.createElement('label');
        label.style.cssText = 'display:flex;align-items:center;gap:0.5rem;cursor:pointer;';
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = `challenge-${challenge.id}`;
        radio.value = opt;
        radio.addEventListener('change', () => {
          selected = opt;
        });
        const span = document.createElement('span');
        span.textContent = opt;
        label.appendChild(radio);
        label.appendChild(span);
        list.appendChild(label);
      }
      form.appendChild(list);
      return () => selected;
    }

    if (challenge.type === 'sequence_order') {
      const items = Array.isArray(challenge.public_config.items)
        ? challenge.public_config.items.map(String)
        : [];
      const hint = document.createElement('p');
      hint.style.cssText = 'font-size:0.85rem;color:#cbd5e1;';
      hint.textContent = items.length > 0 ? `Items: ${items.join(', ')}` : 'Enter ordered sequence.';
      form.appendChild(hint);

      const input = document.createElement('input');
      input.type = 'text';
      input.placeholder = 'Comma-separated order (e.g. A, B, C)';
      input.setAttribute('data-testid', 'challenge-input');
      input.style.cssText = 'width:100%;padding:0.5rem;box-sizing:border-box;margin:0.5rem 0;';
      form.appendChild(input);

      return () =>
        input.value
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    }

    if (challenge.type === 'item_interaction') {
      const inventory = runtimeState.getState().inventory;
      const select = document.createElement('select');
      select.setAttribute('data-testid', 'challenge-input');
      select.style.cssText = 'width:100%;padding:0.5rem;margin:0.5rem 0;';

      const emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.textContent =
        inventory.length > 0 ? 'Select an item...' : 'No temporary items collected';
      select.appendChild(emptyOpt);

      for (const item of inventory) {
        const opt = document.createElement('option');
        opt.value = `obj-${item.game_object_id}`;
        opt.textContent = item.name;
        select.appendChild(opt);
      }
      form.appendChild(select);
      return () => select.value;
    }

    // text_answer, code_cipher, or safe fallback
    if (challenge.type === 'code_cipher' && typeof challenge.public_config.cipher_text === 'string') {
      const cipherBox = document.createElement('pre');
      cipherBox.style.cssText =
        'background:#0f172a;padding:0.6rem;border-radius:4px;font-family:monospace;overflow-x:auto;';
      cipherBox.textContent = challenge.public_config.cipher_text;
      form.appendChild(cipherBox);
    }

    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder =
      typeof challenge.public_config.placeholder === 'string'
        ? challenge.public_config.placeholder
        : 'Enter your answer...';
    input.setAttribute('data-testid', 'challenge-input');
    input.style.cssText = 'width:100%;padding:0.5rem;box-sizing:border-box;margin:0.5rem 0;';
    form.appendChild(input);

    return () => input.value;
  }

  destroy(): void {
    this.cancelPendingSubmission();
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.container.innerHTML = '';
  }
}
