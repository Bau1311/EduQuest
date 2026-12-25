import { getAllPages } from '../api/pagination';
import { roomsApi } from '../api/rooms';
import type { ChallengeAuthor, Room } from '../types/api';
import { findIncompleteChallenges, type IncompleteChallengeInfo } from './challengePlaceholder';

export type PublishGuardResult =
  | { allowed: true; incomplete: [] }
  | {
      allowed: false;
      reason: 'incomplete_challenges' | 'verification_failed';
      message: string;
      incomplete: IncompleteChallengeInfo[];
    };

/**
 * Fail-closed Publish Guard: loads all rooms and all challenges of a game
 * and blocks publishing if any challenge still has a template placeholder
 * or if verification fails.
 */
export async function verifyGamePublishReadiness(
  gameId: number,
  signal?: AbortSignal,
  existingRooms?: readonly Room[],
): Promise<PublishGuardResult> {
  try {
    const rooms = existingRooms ? [...existingRooms] : await roomsApi.list(gameId, signal);
    if (rooms.length === 0) {
      return { allowed: true, incomplete: [] };
    }

    const challengesByRoom: Record<number, ChallengeAuthor[]> = {};
    for (const room of rooms) {
      signal?.throwIfAborted();
      challengesByRoom[room.id] = await getAllPages<ChallengeAuthor>(
        `/rooms/${room.id}/challenges`,
        signal,
      );
    }

    const incomplete = findIncompleteChallenges(rooms, challengesByRoom);
    if (incomplete.length > 0) {
      return {
        allowed: false,
        reason: 'incomplete_challenges',
        message:
          `Không thể xuất bản: còn ${incomplete.length} thử thách từ mẫu chưa được cập nhật đáp án thật. ` +
          'Vui lòng mở từng phòng bên dưới để cấu hình đáp án trước khi xuất bản.',
        incomplete,
      };
    }

    return { allowed: true, incomplete: [] };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    return {
      allowed: false,
      reason: 'verification_failed',
      message:
        'Không thể xác minh trạng thái hoàn thiện của toàn bộ thử thách. Hệ thống tạm chặn xuất bản để đảm bảo an toàn.',
      incomplete: [],
    };
  }
}
