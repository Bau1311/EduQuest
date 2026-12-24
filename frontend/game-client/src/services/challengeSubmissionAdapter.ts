import type { ChallengeStudentData } from '../types/api';

export interface ChallengeSubmissionPayload {
  challengeId: number;
  answer: string | string[];
}

export interface ChallengeSubmissionResult {
  status: 'pending_phase_6' | 'accepted' | 'rejected';
  message: string;
}

export interface ChallengeSubmissionAdapter {
  submit(
    challenge: ChallengeStudentData,
    payload: ChallengeSubmissionPayload,
  ): Promise<ChallengeSubmissionResult>;
}

/**
 * Phase 5 boundary adapter: validates non-empty input format only.
 * Authoritative answer evaluation, XP, and progression belong to Phase 6.
 */
export const phase5PendingSubmissionAdapter: ChallengeSubmissionAdapter = {
  async submit(
    _challenge: ChallengeStudentData,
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

    return {
      status: 'pending_phase_6',
      message:
        'Input captured. Authoritative answer evaluation is pending Phase 6 server integration.',
    };
  },
};
