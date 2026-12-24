import { beforeEach, describe, expect, it } from 'vitest';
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

describe('Phase 5.3: InteractionSystem', () => {
  beforeEach(() => {
    runtimeState.reset();
  });

  it('selects nearest enabled object within range', () => {
    const nearest = findNearestInteractable(100, 100, objects, 64);
    expect(nearest?.id).toBe(2);

    const outOfRange = findNearestInteractable(0, 0, objects, 64);
    expect(outOfRange).toBeNull();
  });

  it('opens linked challenge and blocks interaction while paused or modal is open', () => {
    triggerObjectInteraction(objects[1]!, challenges);
    expect(runtimeState.getState().activeChallenge?.id).toBe(99);

    // While modal is open, another interaction is blocked
    triggerObjectInteraction(objects[2]!, challenges);
    expect(runtimeState.getState().inventory).toHaveLength(0);

    runtimeState.openChallenge(null);
    runtimeState.setPaused(true);
    triggerObjectInteraction(objects[2]!, challenges);
    expect(runtimeState.getState().inventory).toHaveLength(0);

    runtimeState.setPaused(false);
    triggerObjectInteraction(objects[2]!, challenges);
    expect(runtimeState.getState().inventory).toHaveLength(1);
  });
});
