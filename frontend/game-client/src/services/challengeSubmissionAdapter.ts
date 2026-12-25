import { ApiClientError, isAbortError } from '../api/client';
import type { ChallengeStudentData, RequestOptions } from '../types/api';
import { gameplaySessionService } from './gameplaySessionService';
import { runtimeState } from './runtimeState';

export interface ChallengeSubmissionPayload {
  challengeId: number;
  answer: string | string[];
}

export interface ChallengeSubmissionResult {
  status: 'accepted' | 'rejected' | 'error' | 'aborted';
  message: string;
}

export interface ChallengeSubmissionAdapter {
  submit(
    challenge: ChallengeStudentData,
    payload: ChallengeSubmissionPayload,
    options?: RequestOptions,
  ): Promise<ChallengeSubmissionResult>;
}

export const authoritativeSubmissionAdapter: ChallengeSubmissionAdapter = {
  async submit(
    challenge: ChallengeStudentData,
    payload: ChallengeSubmissionPayload,
    options?: RequestOptions,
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

    const activeSessionId = session.id;
    const idempotencyKey =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `sub-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    try {
      const res = await gameplaySessionService.submitChallenge(
        activeSessionId,
        challenge.id,
        payload.answer,
        idempotencyKey,
        options,
      );

      if (options?.signal?.aborted || runtimeState.getState().session?.id !== activeSessionId) {
        return {
          status: 'aborted',
          message: 'Submission cancelled.',
        };
      }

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
      if (options?.signal?.aborted || isAbortError(err)) {
        return {
          status: 'aborted',
          message: 'Submission cancelled.',
        };
      }
      return {
        status: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to submit answer.',
      };
    }
  },
};
