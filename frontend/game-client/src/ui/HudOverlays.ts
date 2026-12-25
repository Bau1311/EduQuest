import { ApiClientError, isAbortError } from '../api/client';
import { gameplaySessionService } from '../services/gameplaySessionService';
import { runtimeState, type SessionResultsSnapshot } from '../services/runtimeState';

export class HudOverlays {
  private readonly container: HTMLElement;
  private readonly onExitGame: () => void;
  private unsubscribe: (() => void) | null = null;
  private activeInventoryController: AbortController | null = null;
  private inventoryActionSeq = 0;
  private inventoryFeedback: { message: string; isError: boolean } | null = null;

  constructor(container: HTMLElement, onExitGame: () => void) {
    this.container = container;
    this.onExitGame = onExitGame;

    this.unsubscribe = runtimeState.subscribe((state) => {
      if (state.completionResults) {
        this.cancelInventoryAction();
        this.renderCompletionResults(state.completionResults);
        return;
      }
      if (state.isPaused) {
        this.cancelInventoryAction();
        this.renderPauseMenu();
        return;
      }
      if (state.isQuestLogOpen) {
        this.cancelInventoryAction();
        this.renderQuestTracker();
        return;
      }
      if (state.isInventoryOpen) {
        this.renderInventory();
        return;
      }
      this.cancelInventoryAction();
      this.inventoryFeedback = null;
      if (state.activeObjectNotice) {
        this.renderNotice(state.activeObjectNotice.title, state.activeObjectNotice.message);
        return;
      }
      this.container.innerHTML = '';
      this.container.style.display = 'none';
    });
  }

  private cancelInventoryAction(): void {
    this.inventoryActionSeq += 1;
    if (this.activeInventoryController) {
      this.activeInventoryController.abort();
      this.activeInventoryController = null;
    }
  }

  private renderCompletionResults(results: SessionResultsSnapshot): void {
    this.container.style.display = 'flex';
    this.container.innerHTML = '';

    const card = this.createCard('Escape Room Completed!');
    card.setAttribute('data-testid', 'session-results');

    if (results.game_title) {
      const subtitle = document.createElement('p');
      subtitle.style.cssText = 'color:#93c5fd;margin-top:0;font-weight:600;';
      subtitle.textContent = results.game_title;
      card.appendChild(subtitle);
    }

    const stats = document.createElement('div');
    stats.style.cssText =
      'display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:0.65rem;margin:1rem 0;';

    const durationSec = results.duration_seconds ?? (() => {
      const s = runtimeState.getState().session;
      if (!s?.started_at) return null;
      const startMs = Date.parse(s.started_at);
      const endMs = s.completed_at ? Date.parse(s.completed_at) : Date.now();
      return Number.isFinite(startMs) && Number.isFinite(endMs)
        ? Math.max(0, Math.floor((endMs - startMs) / 1000))
        : null;
    })();
    const durationText =
      durationSec !== null
        ? `${String(Math.floor(durationSec / 60)).padStart(2, '0')}:${String(durationSec % 60).padStart(2, '0')}`
        : '—';

    const statRows: ReadonlyArray<readonly [string, string]> = [
      ['Final Score', String(results.total_score)],
      ['Total XP', String(results.total_xp)],
      ['Challenges', `${results.challenges_completed}/${results.challenges_total}`],
      ['Play Time', durationText],
    ];

    for (const [label, value] of statRows) {
      const box = document.createElement('div');
      box.style.cssText =
        'background:#0f172a;border:1px solid #334155;border-radius:6px;padding:0.75rem;text-align:center;';
      const lbl = document.createElement('div');
      lbl.style.cssText = 'font-size:0.78rem;color:#94a3b8;';
      lbl.textContent = label;
      const val = document.createElement('div');
      val.style.cssText = 'font-size:1.15rem;font-weight:700;color:#86efac;margin-top:0.2rem;';
      val.textContent = value;
      box.appendChild(lbl);
      box.appendChild(val);
      stats.appendChild(box);
    }
    card.appendChild(stats);

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:0.75rem;margin-top:1rem;';

    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.textContent = 'Back to Games';
    exitBtn.setAttribute('data-testid', 'results-exit');
    exitBtn.style.cssText =
      'padding:0.5rem 1rem;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer;';
    exitBtn.addEventListener('click', () => {
      runtimeState.setCompletionResults(null);
      this.onExitGame();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close';
    closeBtn.setAttribute('data-testid', 'results-close');
    closeBtn.style.cssText =
      'padding:0.5rem 1rem;background:#334155;color:#fff;border:none;border-radius:4px;cursor:pointer;';
    closeBtn.addEventListener('click', () => {
      runtimeState.setCompletionResults(null);
    });

    actions.appendChild(exitBtn);
    actions.appendChild(closeBtn);
    card.appendChild(actions);
    this.container.appendChild(card);
  }

  private renderPauseMenu(): void {
    this.container.style.display = 'flex';
    this.container.innerHTML = '';

    const card = this.createCard('Game Paused');
    const note = document.createElement('p');
    note.textContent = 'Movement and interactions are paused.';
    card.appendChild(note);

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:0.75rem;margin-top:1rem;';

    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.textContent = 'Resume';
    resumeBtn.setAttribute('data-testid', 'pause-resume');
    resumeBtn.style.cssText =
      'padding:0.5rem 1rem;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer;';
    resumeBtn.addEventListener('click', () => runtimeState.setPaused(false));

    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.textContent = 'Exit Game';
    exitBtn.setAttribute('data-testid', 'pause-exit');
    exitBtn.style.cssText =
      'padding:0.5rem 1rem;background:#dc2626;color:#fff;border:none;border-radius:4px;cursor:pointer;';
    exitBtn.addEventListener('click', () => {
      this.onExitGame();
    });

    actions.appendChild(resumeBtn);
    actions.appendChild(exitBtn);
    card.appendChild(actions);
    this.container.appendChild(card);
  }

  private renderQuestTracker(): void {
    const state = runtimeState.getState();
    this.container.style.display = 'flex';
    this.container.innerHTML = '';

    const card = this.createCard('Quest & Challenge Tracker');
    card.setAttribute('data-testid', 'quest-tracker');

    const completedIds = new Set(state.session?.completed_challenge_ids ?? []);
    const rooms = state.bundle?.rooms ?? [];

    const summary = document.createElement('p');
    summary.style.cssText = 'font-size:0.85rem;color:#94a3b8;margin-top:0;';
    summary.textContent = `Score: ${state.session?.total_score ?? 0} | XP: ${state.session?.total_xp ?? 0} (server-verified)`;
    card.appendChild(summary);

    if (rooms.length === 0) {
      const empty = document.createElement('p');
      empty.textContent = 'No active objectives loaded.';
      card.appendChild(empty);
    } else {
      for (const roomBundle of rooms) {
        const roomHeading = document.createElement('div');
        roomHeading.style.cssText =
          'font-weight:600;color:#cbd5e1;margin-top:0.75rem;margin-bottom:0.35rem;';
        roomHeading.textContent = roomBundle.room.name;
        card.appendChild(roomHeading);

        const activeChallenges = roomBundle.challenges.filter((c) => c.status === 'active');
        if (activeChallenges.length === 0) {
          const none = document.createElement('div');
          none.style.cssText = 'font-size:0.82rem;color:#64748b;margin-left:0.5rem;';
          none.textContent = 'Explore this room for clues or doors.';
          card.appendChild(none);
          continue;
        }

        const list = document.createElement('ul');
        list.style.cssText = 'margin:0.25rem 0 0.5rem 1.25rem;padding:0;';
        for (const challenge of activeChallenges) {
          const li = document.createElement('li');
          const solved = completedIds.has(challenge.id);
          li.style.cssText = `margin-bottom:0.3rem;color:${solved ? '#86efac' : '#f8fafc'};`;
          li.textContent = `${solved ? '[Solved]' : '[Pending]'} ${challenge.title}`;
          list.appendChild(li);
        }
        card.appendChild(list);
      }
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close';
    closeBtn.setAttribute('data-testid', 'quest-close');
    closeBtn.style.cssText =
      'margin-top:0.75rem;padding:0.45rem 0.9rem;background:#334155;color:#fff;border:none;border-radius:4px;cursor:pointer;';
    closeBtn.addEventListener('click', () => runtimeState.setQuestLogOpen(false));
    card.appendChild(closeBtn);
    this.container.appendChild(card);
  }

  private renderInventory(): void {
    const state = runtimeState.getState();
    this.container.style.display = 'flex';
    this.container.innerHTML = '';

    const card = this.createCard(`Inventory (${state.inventory.length})`);
    card.setAttribute('data-testid', 'inventory-drawer');

    const note = document.createElement('p');
    note.style.cssText = 'font-size:0.85rem;color:#94a3b8;margin-top:0;';
    note.textContent = 'Authoritative items persisted in your active GameSession.';
    card.appendChild(note);

    if (this.inventoryFeedback) {
      const feedbackEl = document.createElement('p');
      feedbackEl.setAttribute('data-testid', 'inventory-feedback');
      feedbackEl.style.cssText = `font-size:0.85rem;color:${
        this.inventoryFeedback.isError ? '#fca5a5' : '#86efac'
      };margin:0.4rem 0;`;
      feedbackEl.textContent = this.inventoryFeedback.message;
      card.appendChild(feedbackEl);
    }

    if (state.inventory.length === 0) {
      const empty = document.createElement('p');
      empty.textContent = 'No items collected yet.';
      card.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.style.cssText = 'display:flex;flex-direction:column;gap:0.5rem;';
      for (const item of state.inventory) {
        const row = document.createElement('div');
        row.style.cssText =
          'display:flex;justify-content:space-between;align-items:center;gap:0.75rem;padding:0.55rem 0.7rem;background:#0f172a;border:1px solid #334155;border-radius:6px;';

        const label = document.createElement('span');
        label.textContent = `${item.name} (x${item.quantity})${item.is_consumed ? ' [Used]' : ''}`;
        label.style.color = item.is_consumed ? '#94a3b8' : '#f8fafc';
        row.appendChild(label);

        if (!item.is_consumed && state.session?.status === 'active') {
          const useBtn = document.createElement('button');
          useBtn.type = 'button';
          useBtn.textContent = 'Use';
          useBtn.setAttribute('data-testid', `use-item-${item.id}`);
          useBtn.disabled = this.activeInventoryController !== null;
          useBtn.style.cssText =
            'padding:0.3rem 0.65rem;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:0.82rem;';
          useBtn.addEventListener('click', () => {
            void this.handleUseItem(item.id, item.name);
          });
          row.appendChild(useBtn);
        }

        list.appendChild(row);
      }
      card.appendChild(list);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close';
    closeBtn.setAttribute('data-testid', 'inventory-close');
    closeBtn.style.cssText =
      'margin-top:0.75rem;padding:0.45rem 0.9rem;background:#334155;color:#fff;border:none;border-radius:4px;cursor:pointer;';
    closeBtn.addEventListener('click', () => runtimeState.setInventoryOpen(false));
    card.appendChild(closeBtn);
    this.container.appendChild(card);
  }

  private async handleUseItem(itemId: number, itemName: string): Promise<void> {
    if (this.activeInventoryController !== null) {
      return;
    }

    const session = runtimeState.getState().session;
    if (!session) {
      return;
    }

    const activeSessionId = session.id;
    const seq = ++this.inventoryActionSeq;
    const controller = new AbortController();
    this.activeInventoryController = controller;
    this.inventoryFeedback = { message: `Using ${itemName}...`, isError: false };
    this.renderInventory();

    try {
      const result = await gameplaySessionService.useInventoryItem(
        activeSessionId,
        itemId,
        undefined,
        { signal: controller.signal },
      );

      if (
        seq !== this.inventoryActionSeq ||
        controller.signal.aborted ||
        runtimeState.getState().session?.id !== activeSessionId
      ) {
        return;
      }

      this.activeInventoryController = null;
      this.inventoryFeedback = {
        message: `Used ${itemName}.`,
        isError: false,
      };
      runtimeState.setSession(result.session);
    } catch (err) {
      if (this.activeInventoryController === controller) {
        this.activeInventoryController = null;
      }
      if (
        seq !== this.inventoryActionSeq ||
        controller.signal.aborted ||
        isAbortError(err) ||
        runtimeState.getState().session?.id !== activeSessionId
      ) {
        return;
      }
      this.inventoryFeedback = {
        message: err instanceof ApiClientError ? err.message : `Unable to use ${itemName}.`,
        isError: true,
      };
      if (runtimeState.getState().isInventoryOpen) {
        this.renderInventory();
      }
    }
  }

  private renderNotice(title: string, message: string): void {
    this.container.style.display = 'flex';
    this.container.innerHTML = '';

    const card = this.createCard(title);
    const body = document.createElement('p');
    body.textContent = message;
    card.appendChild(body);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close';
    closeBtn.style.cssText =
      'margin-top:0.75rem;padding:0.45rem 0.9rem;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer;';
    closeBtn.addEventListener('click', () => runtimeState.openObjectNotice(null));
    card.appendChild(closeBtn);
    this.container.appendChild(card);
  }

  private createCard(titleText: string): HTMLDivElement {
    const card = document.createElement('div');
    card.setAttribute('role', 'dialog');
    card.style.cssText =
      'background:#1e293b;color:#f8fafc;max-width:460px;width:92%;max-height:80vh;overflow-y:auto;padding:1.5rem;border-radius:8px;border:1px solid #475569;font-family:system-ui,sans-serif;';
    const title = document.createElement('h3');
    title.style.marginTop = '0';
    title.textContent = titleText;
    card.appendChild(title);
    return card;
  }

  destroy(): void {
    this.cancelInventoryAction();
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.container.innerHTML = '';
  }
}
