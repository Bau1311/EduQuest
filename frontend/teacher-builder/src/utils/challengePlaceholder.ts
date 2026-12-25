import type { ChallengeAuthor, ChallengeType, Room } from '../types/api';

export const TEMPLATE_PLACEHOLDER_KEY = '_template_placeholder';

export interface IncompleteChallengeInfo {
  roomId: number;
  roomName: string;
  challengeId: number;
  challengeTitle: string;
  challengeType: ChallengeType;
}

/**
 * Detect whether a Challenge still carries an unconfigured template placeholder.
 * Checks the persistent `_template_placeholder` marker in `secret_config`
 * (or the literal `'CHANGE_ME'` default for text/code challenges).
 */
export function isPlaceholderChallenge(
  challenge: Pick<ChallengeAuthor, 'secret_config'>,
): boolean {
  const secret = challenge.secret_config;
  if (!secret || typeof secret !== 'object' || Array.isArray(secret)) {
    return false;
  }
  if (secret[TEMPLATE_PLACEHOLDER_KEY] === true) {
    return true;
  }
  return secret.correct_answer === 'CHANGE_ME';
}

export function withPlaceholderMarker(
  secretConfig: Record<string, unknown>,
): Record<string, unknown> {
  return {
    ...secretConfig,
    [TEMPLATE_PLACEHOLDER_KEY]: true,
  };
}

export function stripPlaceholderMarker(
  secretConfig: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...secretConfig };
  delete next[TEMPLATE_PLACEHOLDER_KEY];
  return next;
}

export function findIncompleteChallenges(
  rooms: readonly Room[],
  challengesByRoom: Record<number, readonly ChallengeAuthor[]>,
): IncompleteChallengeInfo[] {
  const result: IncompleteChallengeInfo[] = [];
  for (const room of rooms) {
    const list = challengesByRoom[room.id] ?? [];
    for (const ch of list) {
      if (isPlaceholderChallenge(ch)) {
        result.push({
          roomId: room.id,
          roomName: room.name,
          challengeId: ch.id,
          challengeTitle: ch.title,
          challengeType: ch.type,
        });
      }
    }
  }
  return result;
}
