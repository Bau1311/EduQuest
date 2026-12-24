<?php

declare(strict_types=1);

namespace App\Engines;

use App\Models\Challenge;
use App\Models\ChallengeCompletion;
use App\Models\GameSession;
use App\Models\RewardGrant;
use App\Models\ScoreTransaction;

class ScoringEngine
{
    public const POLICY_VERSION = 'v1';

    public const BASE_CHALLENGE_SCORE = 100;

    public const PENALTY_PER_WRONG_ATTEMPT = 10;

    public const MIN_CHALLENGE_SCORE = 20;

    public const BASE_CHALLENGE_XP = 50;

    public const GAME_COMPLETION_SCORE = 200;

    public const GAME_COMPLETION_XP = 100;

    /**
     * @return array{score: int, xp: int}
     */
    public function calculateChallengeReward(int $attemptNumber): array
    {
        $wrongAttempts = max(0, $attemptNumber - 1);
        $score = max(
            self::MIN_CHALLENGE_SCORE,
            self::BASE_CHALLENGE_SCORE - ($wrongAttempts * self::PENALTY_PER_WRONG_ATTEMPT),
        );

        return [
            'score' => $score,
            'xp' => self::BASE_CHALLENGE_XP,
        ];
    }

    /**
     * @return array{score_awarded: int, xp_awarded: int}
     */
    public function awardForChallenge(
        GameSession $session,
        Challenge $challenge,
        ChallengeCompletion $completion,
        int $attemptNumber,
    ): array {
        $referenceKey = 'challenge:'.$challenge->id;

        $alreadyGranted = ScoreTransaction::query()
            ->where('game_session_id', $session->id)
            ->where('reference_key', $referenceKey)
            ->exists();

        if ($alreadyGranted) {
            return ['score_awarded' => 0, 'xp_awarded' => 0];
        }

        $reward = $this->calculateChallengeReward($attemptNumber);

        $tx = new ScoreTransaction;
        $tx->game_session_id = $session->id;
        $tx->challenge_id = $challenge->id;
        $tx->reference_key = $referenceKey;
        $tx->score_delta = $reward['score'];
        $tx->xp_delta = $reward['xp'];
        $tx->reason = 'challenge_completed';
        $tx->policy_version = self::POLICY_VERSION;
        $tx->save();

        $completion->score_awarded = $reward['score'];
        $completion->xp_awarded = $reward['xp'];
        $completion->save();

        $session->total_score += $reward['score'];
        $session->total_xp += $reward['xp'];
        $session->save();

        return [
            'score_awarded' => $reward['score'],
            'xp_awarded' => $reward['xp'],
        ];
    }

    public function awardForGameCompletion(GameSession $session): void
    {
        $referenceKey = 'game:complete';

        $alreadyGranted = ScoreTransaction::query()
            ->where('game_session_id', $session->id)
            ->where('reference_key', $referenceKey)
            ->exists();

        if (! $alreadyGranted) {
            $tx = new ScoreTransaction;
            $tx->game_session_id = $session->id;
            $tx->challenge_id = null;
            $tx->reference_key = $referenceKey;
            $tx->score_delta = self::GAME_COMPLETION_SCORE;
            $tx->xp_delta = self::GAME_COMPLETION_XP;
            $tx->reason = 'game_completed';
            $tx->policy_version = self::POLICY_VERSION;
            $tx->save();

            $session->total_score += self::GAME_COMPLETION_SCORE;
            $session->total_xp += self::GAME_COMPLETION_XP;
            $session->save();
        }

        $rewardExists = RewardGrant::query()
            ->where('game_session_id', $session->id)
            ->where('reward_code', 'game_completed')
            ->exists();

        if (! $rewardExists) {
            $grant = new RewardGrant;
            $grant->game_session_id = $session->id;
            $grant->reward_code = 'game_completed';
            $grant->title = 'Escape Room Cleared';
            $grant->metadata = ['policy_version' => self::POLICY_VERSION];
            $grant->granted_at = now();
            $grant->save();
        }
    }
}
