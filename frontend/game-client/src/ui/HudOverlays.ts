import { runtimeState } from '../services/runtimeState';

export class HudOverlays {
  private readonly container: HTMLElement;
  private readonly onExitGame: () => void;
  private unsubscribe: (() => void) | null = null;

  constructor(container: HTMLElement, onExitGame: () => void) {
    this.container = container;
    this.onExitGame = onExitGame;

    this.unsubscribe = runtimeState.subscribe((state) => {
      if (state.isPaused) {
        this.renderPauseMenu();
        return;
      }
      if (state.isQuestLogOpen) {
        this.renderQuestTracker();
        return;
      }
      if (state.isInventoryOpen) {
        this.renderInventory();
        return;
      }
      if (state.activeObjectNotice) {
        this.renderNotice(state.activeObjectNotice.title, state.activeObjectNotice.message);
        return;
      }
      this.container.innerHTML = '';
      this.container.style.display = 'none';
    });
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
    note.style.cssText = 'font-size:0.85rem;color:#94a3b8;';
    note.textContent = 'Authoritative items persisted in your active GameSession.';
    card.appendChild(note);

    if (state.inventory.length === 0) {
      const empty = document.createElement('p');
      empty.textContent = 'No items collected yet.';
      card.appendChild(empty);
    } else {
      const list = document.createElement('ul');
      for (const item of state.inventory) {
        const li = document.createElement('li');
        li.textContent = `${item.name} (x${item.quantity})${item.is_consumed ? ' [Used]' : ''}`;
        list.appendChild(li);
      }
      card.appendChild(list);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close';
    closeBtn.style.cssText =
      'margin-top:0.75rem;padding:0.45rem 0.9rem;background:#334155;color:#fff;border:none;border-radius:4px;cursor:pointer;';
    closeBtn.addEventListener('click', () => runtimeState.setInventoryOpen(false));
    card.appendChild(closeBtn);
    this.container.appendChild(card);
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
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.container.innerHTML = '';
  }
}
