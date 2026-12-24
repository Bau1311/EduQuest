// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runtimeState } from '../services/runtimeState';
import type { ChallengeStudentData, GameObjectData } from '../types/api';
import { findNearestInteractable, triggerObjectInteraction } from './InteractionSystem';

const objects: GameObjectData[] = [
  { id: 1, room_id: 1, type: 'door', name: 'Far Door', x: 500, y: 500, sort_order: 1, config: null },
  { id: 2, room_id: 1, type: 'terminal', name: 'Near Terminal', x: 110, y: 100, sort_order: 2, config: null },
  { id: 3, room_id: 1, type: 'key', name: 'Brass Key', x: 130, y: 100, sort_order: 3, config: null },
  { id: 4, room_id: 1, type: 'note', name: 'Disabled Note', x: 102, y: 100, sort_order: 4, config: { enabled: false } },
];

const challenges: ChallengeStudentData[] = [
  {
    id: 99,
    room_id: 1,
    game_object_id: 2,
    type: 'multiple_choice',
    title: 'Terminal Puzzle',
    description: null,
    public_config: { prompt: 'Pick one', options: ['A', 'B'] },
    sort_order: 1,
    status: 'active',
  },
];

describe('Phase 6.6: InteractionSystem with authoritative session', () => {
  const fetchMock = vi.fn();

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
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('selects nearest enabled object within range', () => {
    const nearest = findNearestInteractable(100, 100, objects, 64);
    expect(nearest?.id).toBe(2);

    const outOfRange = findNearestInteractable(0, 0, objects, 64);
    expect(outOfRange).toBeNull();
  });

  it('opens linked challenge, blocks when modal/paused, and collects key via authoritative API', async () => {
    await triggerObjectInteraction(objects[1]!, challenges);
    expect(runtimeState.getState().activeChallenge?.id).toBe(99);

    // While modal is open, another interaction is blocked
    await triggerObjectInteraction(objects[2]!, challenges);
    expect(fetchMock).not.toHaveBeenCalled();

    runtimeState.openChallenge(null);
    runtimeState.setPaused(true);
    await triggerObjectInteraction(objects[2]!, challenges);
    expect(fetchMock).not.toHaveBeenCalled();

    runtimeState.setPaused(false);
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            game_object_id: 3,
            collected_item: { name: 'Brass Key' },
            session: {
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
              inventory_items: [
                { id: 1, game_object_id: 3, item_key: 'obj_3', name: 'Brass Key', quantity: 1, is_consumed: false },
              ],
              unlocks: [],
              rewards: [],
            },
          },
        }),
        { status: 200 },
      ),
    );

    await triggerObjectInteraction(objects[2]!, challenges);
    expect(runtimeState.getState().inventory).toHaveLength(1);
    expect(runtimeState.getState().inventory[0]?.name).toBe('Brass Key');
  });
});
