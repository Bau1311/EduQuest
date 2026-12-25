// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../api/client';
import {
  cancelPendingInteraction,
  isInteractionInFlight,
  triggerObjectInteraction,
} from '../systems/InteractionSystem';
import type { ChallengeStudentData, GameObjectData, GameSessionData } from '../types/api';
import { ChallengeModal } from '../ui/ChallengeModal';
import { HudOverlays } from '../ui/HudOverlays';
import { gameDataService } from './gameDataService';
import { gameplaySessionService } from './gameplaySessionService';
import { runtimeState } from './runtimeState';

function makeSession(overrides: Partial<GameSessionData> = {}): GameSessionData {
  return {
    id: 700,
    user_id: 5,
    game_id: 1,
    current_room_id: 10,
    status: 'active',
    total_score: 0,
    total_xp: 0,
    started_at: '2026-01-01T00:00:00Z',
    expires_at: null,
    completed_at: null,
    completed_challenge_ids: [],
    inventory_items: [],
    unlocks: [],
    rewards: [],
    ...overrides,
  };
}

describe('Phase 10 G3: Gameplay UX & Regression Suite', () => {
  const fetchMock = vi.fn();
  let hudContainer: HTMLDivElement;
  let challengeContainer: HTMLDivElement;
  let hudOverlays: HudOverlays;
  let challengeModal: ChallengeModal;

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    cancelPendingInteraction();
    runtimeState.reset();

    hudContainer = document.createElement('div');
    challengeContainer = document.createElement('div');
    document.body.appendChild(hudContainer);
    document.body.appendChild(challengeContainer);
    hudOverlays = new HudOverlays(hudContainer, vi.fn());
    challengeModal = new ChallengeModal(challengeContainer);
  });

  afterEach(() => {
    cancelPendingInteraction();
    hudOverlays.destroy();
    challengeModal.destroy();
    hudContainer.remove();
    challengeContainer.remove();
    runtimeState.reset();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('G3.1: executes end-to-end client gameplay flow from list -> load -> interact -> use item -> submit -> complete -> results', async () => {
    const keyObj: GameObjectData = {
      id: 301,
      room_id: 10,
      type: 'key',
      name: 'Lab Key',
      x: 100,
      y: 100,
      sort_order: 1,
      config: { collectible: true },
    };
    const terminalChallenge: ChallengeStudentData = {
      id: 401,
      room_id: 10,
      game_object_id: 302,
      type: 'text_answer',
      title: 'Access Code',
      description: null,
      public_config: { prompt: 'Enter code' },
      sort_order: 1,
      status: 'active',
    };

    // 1. List games
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            { id: 1, course_id: 1, title: 'Bio Lab', description: null, status: 'published', version: 1, published_at: null },
          ],
          meta: { current_page: 1, last_page: 1 },
        }),
        { status: 200 },
      ),
    );
    const games = await gameDataService.listAvailableGames();
    expect(games).toHaveLength(1);

    // 2. Load bundle + start session
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: { id: 1, course_id: 1, title: 'Bio Lab', description: null, status: 'published', version: 1, published_at: null },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              { id: 10, game_id: 1, name: 'Room 1', description: null, sort_order: 1, layout: null },
              { id: 11, game_id: 1, name: 'Room 2', description: null, sort_order: 2, layout: null },
            ],
            meta: { current_page: 1, last_page: 1 },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ data: [keyObj], meta: { current_page: 1, last_page: 1 } }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ data: [terminalChallenge], meta: { current_page: 1, last_page: 1 } }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: [], meta: { current_page: 1, last_page: 1 } }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: [], meta: { current_page: 1, last_page: 1 } }), { status: 200 }),
      );

    const bundle = await gameDataService.loadGameBundle(1);

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: makeSession() }), { status: 200 }),
    );
    const session = await gameplaySessionService.startOrResume(1);
    runtimeState.setBundle(bundle, session);
    expect(runtimeState.getCurrentRoomBundle()?.room.id).toBe(10);

    // 3. Collect key via authoritative interact
    const sessionWithKey = makeSession({
      inventory_items: [
        { id: 90, game_object_id: 301, item_key: 'lab_key', name: 'Lab Key', quantity: 1, is_consumed: false },
      ],
    });
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            game_object_id: 301,
            collected_item: { name: 'Lab Key' },
            session: sessionWithKey,
          },
        }),
        { status: 200 },
      ),
    );
    await triggerObjectInteraction(keyObj, [terminalChallenge]);
    expect(runtimeState.getState().inventory).toHaveLength(1);
    runtimeState.openObjectNotice(null);

    // 4. Use item via Inventory Drawer
    runtimeState.setInventoryOpen(true);
    const sessionWithConsumedKey = makeSession({
      inventory_items: [
        { id: 90, game_object_id: 301, item_key: 'lab_key', name: 'Lab Key', quantity: 1, is_consumed: true },
      ],
    });
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            item_id: 90,
            is_consumed: true,
            unlocked_object: null,
            session: sessionWithConsumedKey,
          },
        }),
        { status: 200 },
      ),
    );
    (hudContainer.querySelector('[data-testid="use-item-90"]') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(runtimeState.getState().inventory[0]?.is_consumed).toBe(true);
    });
    runtimeState.setInventoryOpen(false);

    // 5. Submit challenge answer
    runtimeState.openChallenge(terminalChallenge);
    const input = challengeContainer.querySelector('[data-testid="challenge-input"]') as HTMLInputElement;
    input.value = 'ALPHA';

    const sessionSolved = makeSession({
      total_score: 150,
      total_xp: 75,
      completed_challenge_ids: [401],
      inventory_items: sessionWithConsumedKey.inventory_items,
    });
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            challenge_id: 401,
            is_correct: true,
            is_completed: true,
            score_awarded: 150,
            xp_awarded: 75,
            attempts_count: 1,
            feedback: 'Correct!',
            session: sessionSolved,
          },
        }),
        { status: 200 },
      ),
    );
    challengeContainer.querySelector('form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      expect(runtimeState.getState().session?.completed_challenge_ids).toEqual([401]);
    });
    runtimeState.openChallenge(null);

    // 6. Enter Room 2 + Complete Session + Results Screen
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ data: { ...sessionSolved, current_room_id: 11 } }),
        { status: 200 },
      ),
    );
    const entered = await gameplaySessionService.enterRoom(700, 11);
    runtimeState.setSession(entered);
    runtimeState.setRoomIndex(1);
    expect(runtimeState.getCurrentRoomBundle()?.room.id).toBe(11);

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ data: { ...sessionSolved, current_room_id: 11, status: 'completed' } }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              game_title: 'Bio Lab',
              status: 'completed',
              total_score: 150,
              total_xp: 75,
              challenges_completed: 1,
              challenges_total: 1,
            },
          }),
          { status: 200 },
        ),
      );
    const completed = await gameplaySessionService.completeSession(700);
    runtimeState.setSession(completed);
    const results = await gameplaySessionService.getResults(700);
    runtimeState.setCompletionResults(results);

    const resultsDialog = hudContainer.querySelector('[data-testid="session-results"]');
    expect(resultsDialog).not.toBeNull();
    expect(Array.from(resultsDialog!.querySelectorAll('button'), (button) => button.textContent))
      .toEqual(['Quay lại trang chủ']);
    expect(hudContainer.textContent).toContain('Bio Lab');
    expect(hudContainer.textContent).toContain('150');
    expect(hudContainer.textContent).toContain('1/1');
  });

  it('G3.3: prevents duplicate challenge submit, aborts on modal close, and preserves draft on timeout retry', async () => {
    runtimeState.setBundle(null, makeSession());
    const challenge: ChallengeStudentData = {
      id: 500,
      room_id: 10,
      game_object_id: null,
      type: 'text_answer',
      title: 'Cipher',
      description: null,
      public_config: { prompt: 'Decode' },
      sort_order: 1,
      status: 'active',
    };

    runtimeState.openChallenge(challenge);
    const input = challengeContainer.querySelector('[data-testid="challenge-input"]') as HTMLInputElement;
    input.value = 'MY-DRAFT-ANSWER';

    // First attempt times out: draft must remain intact
    fetchMock.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
    const form = challengeContainer.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));

    await vi.waitFor(() => {
      expect(
        challengeContainer.querySelector('[data-testid="challenge-feedback"]')?.textContent,
      ).toContain('timed out');
    });
    expect(input.value).toBe('MY-DRAFT-ANSWER');

    // Duplicate rapid submits while in flight must only trigger 1 fetch, and closing modal aborts it
    let capturedSignal: AbortSignal | undefined;
    fetchMock.mockImplementationOnce((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>(() => {
        // stays pending until aborted
      });
    });

    form.dispatchEvent(new Event('submit'));
    form.dispatchEvent(new Event('submit'));
    expect(fetchMock).toHaveBeenCalledTimes(2); // 1 timeout + 1 in-flight (second ignored)

    runtimeState.openChallenge(null);
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('G3.3 & G3.4: prevents duplicate interaction, cancels on room switch, and does not mutate inventory on 404/409', async () => {
    const keyObj: GameObjectData = {
      id: 301,
      room_id: 10,
      type: 'key',
      name: 'Brass Key',
      x: 50,
      y: 50,
      sort_order: 1,
      config: { collectible: true },
    };

    runtimeState.setBundle(
      {
        game: { id: 1, course_id: 1, title: 'G', description: null, status: 'published', version: 1, published_at: null },
        rooms: [
          { room: { id: 10, game_id: 1, name: 'R1', description: null, sort_order: 1, layout: null }, objects: [keyObj], challenges: [] },
        ],
      },
      makeSession({
        inventory_items: [
          { id: 91, game_object_id: 301, item_key: 'brass', name: 'Brass Key', quantity: 1, is_consumed: false },
        ],
      }),
    );

    let interactSignal: AbortSignal | undefined;
    fetchMock.mockImplementationOnce((_url: string, init?: RequestInit) => {
      interactSignal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });

    const firstCall = triggerObjectInteraction(keyObj, []);
    const duplicateCall = triggerObjectInteraction(keyObj, []);
    expect(isInteractionInFlight()).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Room switch / scene cleanup cancels in-flight interaction
    cancelPendingInteraction();
    expect(interactSignal?.aborted).toBe(true);
    expect(isInteractionInFlight()).toBe(false);
    await Promise.all([firstCall, duplicateCall]);

    // Inventory item use returning 409 must not mutate local item to consumed
    runtimeState.setInventoryOpen(true);
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: 'ITEM_ALREADY_CONSUMED', message: 'Already consumed.' },
        }),
        { status: 409 },
      ),
    );
    (hudContainer.querySelector('[data-testid="use-item-91"]') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(hudContainer.querySelector('[data-testid="inventory-feedback"]')?.textContent).toContain(
        'Already consumed.',
      );
    });
    expect(runtimeState.getState().inventory[0]?.is_consumed).toBe(false);
  });

  it('G3.2: rejects malformed results and inventory-use payloads with ApiClientError', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ data: {} }), { status: 200 }));
    await expect(gameplaySessionService.getResults(700)).rejects.toBeInstanceOf(ApiClientError);

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { item_id: 1, is_consumed: true, session: null } }), {
        status: 200,
      }),
    );
    await expect(gameplaySessionService.useInventoryItem(700, 1)).rejects.toBeInstanceOf(
      ApiClientError,
    );
  });
});
