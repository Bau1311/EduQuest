import { describe, expect, it } from 'vitest';
import type { ChallengeAuthor, Room } from '../types/api';
import {
  findIncompleteChallenges,
  isPlaceholderChallenge,
  stripPlaceholderMarker,
  withPlaceholderMarker,
} from './challengePlaceholder';

function makeChallenge(
  id: number,
  type: ChallengeAuthor['type'],
  secret_config: Record<string, unknown>,
): ChallengeAuthor {
  return {
    id,
    room_id: 1,
    game_object_id: null,
    type,
    title: `Challenge ${id}`,
    description: null,
    public_config: {},
    secret_config,
    sort_order: id,
    status: 'active',
    created_at: null,
    updated_at: null,
  };
}

describe('Phase 4.2: challengePlaceholder', () => {
  it('detects placeholder for all 5 ChallengeTypes using persistent marker', () => {
    expect(isPlaceholderChallenge(makeChallenge(1, 'text_answer', withPlaceholderMarker({ correct_answer: 'CHANGE_ME' })))).toBe(true);
    expect(isPlaceholderChallenge(makeChallenge(2, 'code_cipher', withPlaceholderMarker({ correct_answer: 'CHANGE_ME' })))).toBe(true);
    expect(isPlaceholderChallenge(makeChallenge(3, 'multiple_choice', withPlaceholderMarker({ correct_answer: 'Phương án A' })))).toBe(true);
    expect(isPlaceholderChallenge(makeChallenge(4, 'sequence_order', withPlaceholderMarker({ correct_sequence: ['B1', 'B2'] })))).toBe(true);
    expect(isPlaceholderChallenge(makeChallenge(5, 'item_interaction', withPlaceholderMarker({ required_game_object_id: 10 })))).toBe(true);
  });

  it('does not falsely flag real teacher-configured answers as placeholder', () => {
    expect(isPlaceholderChallenge(makeChallenge(1, 'text_answer', { correct_answer: 'Hà Nội' }))).toBe(false);
    expect(isPlaceholderChallenge(makeChallenge(2, 'multiple_choice', { correct_answer: 'Phương án A' }))).toBe(false);
    expect(isPlaceholderChallenge(makeChallenge(3, 'sequence_order', { correct_sequence: ['B1', 'B2'] }))).toBe(false);
    expect(isPlaceholderChallenge(makeChallenge(4, 'item_interaction', { required_game_object_id: 10 }))).toBe(false);
  });

  it('strips placeholder marker when teacher saves real answer', () => {
    const marked = withPlaceholderMarker({ correct_answer: 'Phương án A' });
    expect(isPlaceholderChallenge({ secret_config: marked })).toBe(true);
    const cleaned = stripPlaceholderMarker(marked);
    expect(cleaned).toEqual({ correct_answer: 'Phương án A' });
    expect(isPlaceholderChallenge({ secret_config: cleaned })).toBe(false);
  });

  it('collects incomplete challenges across multiple rooms', () => {
    const rooms = [
      { id: 1, game_id: 7, name: 'Phòng 1', description: null, sort_order: 1, layout: null, created_at: null, updated_at: null },
      { id: 2, game_id: 7, name: 'Phòng 2', description: null, sort_order: 2, layout: null, created_at: null, updated_at: null },
    ] satisfies Room[];

    const incomplete = findIncompleteChallenges(rooms, {
      1: [makeChallenge(10, 'text_answer', { correct_answer: 'Real' })],
      2: [makeChallenge(20, 'multiple_choice', withPlaceholderMarker({ correct_answer: 'A' }))],
    });
    expect(incomplete).toHaveLength(1);
    expect(incomplete[0]).toMatchObject({ roomId: 2, roomName: 'Phòng 2', challengeId: 20 });
  });
});
