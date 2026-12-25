import { ApiClientError, isAbortError } from '../api/client';
import { authState } from '../auth/authState';
import { gameDataService } from '../services/gameDataService';
import { gameplaySessionService } from '../services/gameplaySessionService';
import type { GameSessionData, GameSummary } from '../types/api';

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
      const [games, sessions] = await Promise.all([
        gameDataService.listAvailableGames({ signal: controller.signal }),
        gameplaySessionService.listMySessions({ signal: controller.signal }).catch(() => [] as GameSessionData[]),
      ]);
      if (seq !== this.requestSeq || controller.signal.aborted) {
        return;
      }
      this.activeController = null;
      this.renderGames(games, sessions);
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

  private renderGames(games: GameSummary[], sessions: GameSessionData[] = []): void {
    this.container.innerHTML = '';
    const card = this.createShell();

    const completedSessions = sessions.filter((s) => s.status === 'completed');
    const totalScore = sessions.reduce((sum, s) => sum + (s.total_score ?? 0), 0);
    const totalXp = sessions.reduce((sum, s) => sum + (s.total_xp ?? 0), 0);
    const completedGameIds = new Set(completedSessions.map((s) => s.game_id));

    const statsBar = document.createElement('div');
    statsBar.setAttribute('data-testid', 'launcher-student-stats');
    statsBar.style.cssText =
      'display:grid;grid-template-columns:repeat(3,1fr);gap:0.65rem;margin-bottom:1rem;';
    const statItems: ReadonlyArray<readonly [string, string, string]> = [
      ['Total Score', String(totalScore), '#86efac'],
      ['Total XP', String(totalXp), '#93c5fd'],
      ['Completed', `${completedGameIds.size}/${games.length}`, '#fde047'],
    ];
    for (const [label, value, color] of statItems) {
      const box = document.createElement('div');
      box.style.cssText =
        'background:#0f172a;border:1px solid #334155;border-radius:6px;padding:0.65rem 0.8rem;text-align:center;';
      const lbl = document.createElement('div');
      lbl.style.cssText = 'font-size:0.75rem;color:#94a3b8;';
      lbl.textContent = label;
      const val = document.createElement('div');
      val.style.cssText = `font-size:1.15rem;font-weight:700;color:${color};margin-top:0.15rem;`;
      val.textContent = value;
      box.appendChild(lbl);
      box.appendChild(val);
      statsBar.appendChild(box);
    }
    card.appendChild(statsBar);

    if (games.length === 0) {
      const empty = document.createElement('p');
      empty.textContent = 'No published games are available in your enrolled courses yet.';
      card.appendChild(empty);
      this.container.appendChild(card);
      return;
    }

    const bestByGame = new Map<number, GameSessionData>();
    for (const s of sessions) {
      const existing = bestByGame.get(s.game_id);
      if (!existing || s.total_score > existing.total_score) {
        bestByGame.set(s.game_id, s);
      }
    }

    const list = document.createElement('div');
    list.style.cssText = 'display:flex;flex-direction:column;gap:0.75rem;';

    for (const game of games) {
      const row = document.createElement('div');
      row.style.cssText =
        'display:flex;justify-content:space-between;align-items:center;gap:1rem;padding:0.9rem;border:1px solid #334155;border-radius:6px;background:#0f172a;';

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

      const best = bestByGame.get(game.id);
      if (best) {
        const progress = document.createElement('div');
        progress.style.cssText = 'font-size:0.8rem;color:#86efac;margin-top:0.35rem;';
        const statusLabel = best.status === 'completed' ? 'Completed' : best.status === 'active' ? 'In Progress' : best.status;
        progress.textContent = `${statusLabel} · Best Score: ${best.total_score} · XP: ${best.total_xp}`;
        info.appendChild(progress);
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
      'display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;margin-bottom:1rem;';

    const titleWrap = document.createElement('div');
    const h2 = document.createElement('h2');
    h2.style.margin = '0';
    h2.textContent = 'EduQuest — Select Escape Room';
    titleWrap.appendChild(h2);

    const currentUser = authState.getUser();
    if (currentUser) {
      const userLine = document.createElement('p');
      userLine.setAttribute('data-testid', 'launcher-student-name');
      userLine.style.cssText = 'margin:0.35rem 0 0;font-size:0.88rem;color:#94a3b8;';
      userLine.textContent = currentUser.email
        ? `Student: ${currentUser.name} (${currentUser.email})`
        : `Student: ${currentUser.name}`;
      titleWrap.appendChild(userLine);
    }

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:0.5rem;align-items:center;';

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.textContent = 'Refresh';
    refreshBtn.setAttribute('data-testid', 'launcher-refresh');
    refreshBtn.style.cssText =
      'padding:0.4rem 0.8rem;background:#2563eb;color:#f8fafc;border:none;border-radius:4px;cursor:pointer;';
    refreshBtn.addEventListener('click', () => {
      void this.show();
    });

    const logoutBtn = document.createElement('button');
    logoutBtn.type = 'button';
    logoutBtn.textContent = 'Sign Out';
    logoutBtn.style.cssText =
      'padding:0.4rem 0.8rem;background:#334155;color:#f8fafc;border:none;border-radius:4px;cursor:pointer;';
    logoutBtn.addEventListener('click', () => {
      void authState.logout();
    });

    actions.appendChild(refreshBtn);
    actions.appendChild(logoutBtn);

    header.appendChild(titleWrap);
    header.appendChild(actions);
    card.appendChild(header);
    return card;
  }
}
