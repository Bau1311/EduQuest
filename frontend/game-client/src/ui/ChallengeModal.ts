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
  private autoCloseTimer: ReturnType<typeof setTimeout> | null = null;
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
    if (this.autoCloseTimer !== null) {
      globalThis.clearTimeout(this.autoCloseTimer);
      this.autoCloseTimer = null;
    }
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

    const alreadyCompleted =
      runtimeState.getState().session?.completed_challenge_ids.includes(challenge.id) ?? false;
    if (alreadyCompleted) {
      feedback.textContent = 'Challenge already completed.';
      feedback.style.color = '#86efac';
      submitBtn.disabled = true;
      submitBtn.textContent = 'Completed';
      submitBtn.style.opacity = '0.6';
      submitBtn.style.cursor = 'default';
    }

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
        if (result.status === 'accepted') {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Completed';
          submitBtn.style.opacity = '0.6';
          submitBtn.style.cursor = 'default';
          this.autoCloseTimer = globalThis.setTimeout(() => {
            this.autoCloseTimer = null;
            if (this.activeChallengeId === submittedChallengeId) {
              runtimeState.openChallenge(null);
            }
          }, 900);
        }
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
        if (this.activeChallengeId === submittedChallengeId && submitBtn.textContent !== 'Completed') {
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
      const initialItems = Array.isArray(challenge.public_config.items)
        ? challenge.public_config.items.map(String)
        : [];
      const ordered = [...initialItems];

      const hint = document.createElement('p');
      hint.style.cssText = 'font-size:0.85rem;color:#cbd5e1;margin-bottom:0.5rem;';
      hint.textContent =
        ordered.length > 0
          ? 'Drag items or use ↑ / ↓ buttons to arrange in the correct order:'
          : 'No items configured.';
      form.appendChild(hint);

      const list = document.createElement('div');
      list.setAttribute('data-testid', 'challenge-input');
      list.style.cssText = 'display:flex;flex-direction:column;gap:0.4rem;margin:0.5rem 0;';

      let dragIndex: number | null = null;

      const renderList = (): void => {
        list.innerHTML = '';
        ordered.forEach((item, idx) => {
          const row = document.createElement('div');
          row.draggable = true;
          row.style.cssText =
            'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;padding:0.45rem 0.65rem;background:#0f172a;border:1px solid #334155;border-radius:6px;cursor:grab;';

          row.addEventListener('dragstart', () => {
            dragIndex = idx;
          });
          row.addEventListener('dragover', (e) => {
            e.preventDefault();
          });
          row.addEventListener('drop', (e) => {
            e.preventDefault();
            if (dragIndex === null || dragIndex === idx) return;
            const [moved] = ordered.splice(dragIndex, 1);
            if (moved !== undefined) {
              ordered.splice(idx, 0, moved);
            }
            dragIndex = null;
            renderList();
          });

          const label = document.createElement('span');
          label.style.cssText = 'font-size:0.9rem;color:#f8fafc;flex:1;';
          label.textContent = `${idx + 1}. ${item}`;

          const btns = document.createElement('div');
          btns.style.cssText = 'display:flex;gap:0.25rem;';

          const upBtn = document.createElement('button');
          upBtn.type = 'button';
          upBtn.textContent = '↑';
          upBtn.disabled = idx === 0;
          upBtn.style.cssText =
            'padding:0.2rem 0.45rem;background:#334155;color:#f8fafc;border:none;border-radius:4px;cursor:pointer;';
          upBtn.addEventListener('click', () => {
            if (idx === 0) return;
            const [moved] = ordered.splice(idx, 1);
            if (moved !== undefined) ordered.splice(idx - 1, 0, moved);
            renderList();
          });

          const downBtn = document.createElement('button');
          downBtn.type = 'button';
          downBtn.textContent = '↓';
          downBtn.disabled = idx === ordered.length - 1;
          downBtn.style.cssText =
            'padding:0.2rem 0.45rem;background:#334155;color:#f8fafc;border:none;border-radius:4px;cursor:pointer;';
          downBtn.addEventListener('click', () => {
            if (idx >= ordered.length - 1) return;
            const [moved] = ordered.splice(idx, 1);
            if (moved !== undefined) ordered.splice(idx + 1, 0, moved);
            renderList();
          });

          btns.appendChild(upBtn);
          btns.appendChild(downBtn);
          row.appendChild(label);
          row.appendChild(btns);
          list.appendChild(row);
        });
      };

      renderList();
      form.appendChild(list);

      return () => [...ordered];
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
