import { ApiClientError } from '../api/client';
import { gameplaySessionService } from './gameplaySessionService';
import { runtimeState } from './runtimeState';
import type { ChallengeStudentData } from '../types/api';

export interface ChallengeSubmissionPayload {
  challengeId: number;
  answer: string | string[];
}

export interface ChallengeSubmissionResult {
  status: 'accepted' | 'rejected' | 'error';
  message: string;
}

export interface ChallengeSubmissionAdapter {
  submit(
    challenge: ChallengeStudentData,
    payload: ChallengeSubmissionPayload,
  ): Promise<ChallengeSubmissionResult>;
}

export const authoritativeSubmissionAdapter: ChallengeSubmissionAdapter = {
  async submit(
    challenge: ChallengeStudentData,
    payload: ChallengeSubmissionPayload,
  ): Promise<ChallengeSubmissionResult> {
    const empty =
      typeof payload.answer === 'string'
        ? payload.answer.trim().length === 0
        : payload.answer.length === 0;

    if (empty) {
      return {
        status: 'rejected',
        message: 'Please provide an answer before submitting.',
      };
    }

    const session = runtimeState.getState().session;
    if (!session) {
      return {
        status: 'error',
        message: 'No active game session.',
      };
    }

    const idempotencyKey =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `sub-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    try {
      const res = await gameplaySessionService.submitChallenge(
        session.id,
        challenge.id,
        payload.answer,
        idempotencyKey,
      );
      runtimeState.setSession(res.session);

      if (res.is_correct) {
        const rewardNote =
          res.score_awarded > 0
            ? ` (+${res.score_awarded} Score, +${res.xp_awarded} XP)`
            : '';
        return {
          status: 'accepted',
          message: `${res.feedback}${rewardNote}`,
        };
      }

      return {
        status: 'rejected',
        message: `${res.feedback} (Attempt #${res.attempts_count})`,
      };
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to submit answer.',
      };
    }
  },
};
