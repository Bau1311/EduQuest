import { ApiClientError, isAbortError } from '../api/client';
import { authState } from '../auth/authState';
import { gameDataService } from '../services/gameDataService';
import type { GameSummary } from '../types/api';

export class GameLauncherOverlay {
  private readonly container: HTMLElement;
  private readonly onSelectGame: (gameId: number) => void;
  private activeController: AbortController | null = null;
  private requestSeq = 0;

  constructor(container: HTMLElement, onSelectGame: (gameId: number) => void) {
    this.container = container;
    this.onSelectGame = onSelectGame;
  }

  async show(): Promise<void> {
    this.cancelPendingRequest();
    const seq = ++this.requestSeq;
    const controller = new AbortController();
    this.activeController = controller;

    this.container.style.display = 'block';
    this.renderStatus('Loading available escape-room games...');

    try {
      const games = await gameDataService.listAvailableGames({ signal: controller.signal });
      if (seq !== this.requestSeq || controller.signal.aborted) {
        return;
      }
      this.activeController = null;
      this.renderGames(games);
    } catch (err) {
      if (seq !== this.requestSeq || controller.signal.aborted || isAbortError(err)) {
        return;
      }
      this.activeController = null;
      const message =
        err instanceof ApiClientError ? err.message : 'Unable to load available games.';
      this.renderStatus(message, true);
    }
  }

  hide(): void {
    this.requestSeq += 1;
    this.cancelPendingRequest();
    this.container.style.display = 'none';
    this.container.innerHTML = '';
  }

  private cancelPendingRequest(): void {
    if (this.activeController) {
      this.activeController.abort();
      this.activeController = null;
    }
  }

  private renderStatus(message: string, isError = false): void {
    this.container.innerHTML = '';
    const card = this.createShell();
    const p = document.createElement('p');
    p.textContent = message;
    p.style.color = isError ? '#fca5a5' : '#cbd5e1';
    card.appendChild(p);

    if (isError) {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.textContent = 'Retry';
      retryBtn.setAttribute('data-testid', 'launcher-retry');
      retryBtn.style.cssText =
        'padding:0.45rem 0.9rem;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer;';
      retryBtn.addEventListener('click', () => {
        void this.show();
      });
      card.appendChild(retryBtn);
    }

    this.container.appendChild(card);
  }

  private renderGames(games: GameSummary[]): void {
    this.container.innerHTML = '';
    const card = this.createShell();

    if (games.length === 0) {
      const empty = document.createElement('p');
      empty.textContent = 'No published games are available in your enrolled courses yet.';
      card.appendChild(empty);
      this.container.appendChild(card);
      return;
    }

    const list = document.createElement('div');
    list.style.cssText = 'display:flex;flex-direction:column;gap:0.75rem;';

    for (const game of games) {
      const row = document.createElement('div');
      row.style.cssText =
        'display:flex;justify-content:space-between;align-items:center;padding:0.9rem;border:1px solid #334155;border-radius:6px;background:#0f172a;';

      const info = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = game.title;
      info.appendChild(title);

      if (game.description) {
        const desc = document.createElement('div');
        desc.style.cssText = 'font-size:0.85rem;color:#94a3b8;margin-top:0.25rem;';
        desc.textContent = game.description;
        info.appendChild(desc);
      }

      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.textContent = 'Play';
      playBtn.setAttribute('data-testid', `play-game-${game.id}`);
      playBtn.style.cssText =
        'padding:0.45rem 0.9rem;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer;';
      playBtn.addEventListener('click', () => {
        this.hide();
        this.onSelectGame(game.id);
      });

      row.appendChild(info);
      row.appendChild(playBtn);
      list.appendChild(row);
    }

    card.appendChild(list);
    this.container.appendChild(card);
  }

  private createShell(): HTMLDivElement {
    const card = document.createElement('div');
    card.style.cssText =
      'max-width:640px;margin:3rem auto;padding:1.5rem;border:1px solid #334155;border-radius:8px;background:#1e293b;color:#f8fafc;font-family:system-ui,sans-serif;';

    const header = document.createElement('div');
    header.style.cssText =
      'display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;';

    const h2 = document.createElement('h2');
    h2.style.margin = '0';
    h2.textContent = 'EduQuest — Select Escape Room';

    const logoutBtn = document.createElement('button');
    logoutBtn.type = 'button';
    logoutBtn.textContent = 'Sign Out';
    logoutBtn.style.cssText =
      'padding:0.4rem 0.8rem;background:#334155;color:#f8fafc;border:none;border-radius:4px;cursor:pointer;';
    logoutBtn.addEventListener('click', () => {
      void authState.logout();
    });

    header.appendChild(h2);
    header.appendChild(logoutBtn);
    card.appendChild(header);
    return card;
  }
}
