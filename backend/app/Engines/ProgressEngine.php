<?php

declare(strict_types=1);

namespace App\Engines;

use App\Enums\ChallengeStatus;
use App\Enums\GameSessionStatus;
use App\Models\Challenge;
use App\Models\ChallengeCompletion;
use App\Models\GameSession;
use Illuminate\Support\Facades\DB;

class ProgressEngine
{
    public function __construct(
        private readonly GameEngine $gameEngine,
        private readonly ScoringEngine $scoringEngine,
    ) {}

    /**
     * @return array{ok: bool, code?: string, message?: string, session: GameSession}
     */
    public function complete(GameSession $session): array
    {
        return DB::transaction(function () use ($session): array {
            /** @var GameSession $locked */
            $locked = GameSession::query()->whereKey($session->id)->lockForUpdate()->firstOrFail();
            $this->gameEngine->refreshExpiration($locked);

            if ($locked->status === GameSessionStatus::COMPLETED) {
                return [
                    'ok' => true,
                    'session' => $locked->load(['completions', 'inventoryItems', 'unlocks', 'rewardGrants']),
                ];
            }

            if ($locked->status !== GameSessionStatus::ACTIVE) {
                return [
                    'ok' => false,
                    'code' => 'SESSION_NOT_ACTIVE',
                    'message' => 'Only active sessions can be completed.',
                    'session' => $locked,
                ];
            }

            $requiredChallengeIds = Challenge::query()
                ->whereHas('room', fn ($q) => $q->where('game_id', $locked->game_id))
                ->where('status', ChallengeStatus::ACTIVE->value)
                ->pluck('id');

            $completedCount = $requiredChallengeIds->isEmpty()
                ? 0
                : ChallengeCompletion::query()
                    ->where('game_session_id', $locked->id)
                    ->whereIn('challenge_id', $requiredChallengeIds)
                    ->count();

            if ($completedCount < $requiredChallengeIds->count()) {
                return [
                    'ok' => false,
                    'code' => 'COMPLETION_REQUIREMENTS_NOT_MET',
                    'message' => 'Complete all required challenges before finishing the game.',
                    'session' => $locked,
                ];
            }

            $locked->status = GameSessionStatus::COMPLETED;
            $locked->completed_at = now();
            $locked->save();

            $this->scoringEngine->awardForGameCompletion($locked);

            return [
                'ok' => true,
                'session' => $locked->load(['completions', 'inventoryItems', 'unlocks', 'rewardGrants']),
            ];
        });
    }

    /**
     * @return array<string, mixed>
     */
    public function buildResults(GameSession $session): array
    {
        $session->loadMissing(['game', 'completions', 'rewardGrants']);

        $totalChallenges = Challenge::query()
            ->whereHas('room', fn ($q) => $q->where('game_id', $session->game_id))
            ->where('status', ChallengeStatus::ACTIVE->value)
            ->count();

        $durationSeconds = null;
        if ($session->started_at !== null && $session->completed_at !== null) {
            $durationSeconds = (int) $session->started_at->diffInSeconds($session->completed_at);
        }

        return [
            'session_id' => $session->id,
            'game_id' => $session->game_id,
            'game_title' => $session->game?->title,
            'status' => $session->status->value,
            'total_score' => $session->total_score,
            'total_xp' => $session->total_xp,
            'challenges_completed' => $session->completions->count(),
            'challenges_total' => $totalChallenges,
            'duration_seconds' => $durationSeconds,
            'started_at' => $session->started_at?->toIso8601String(),
            'completed_at' => $session->completed_at?->toIso8601String(),
            'rewards' => $session->rewardGrants->map(fn ($r) => [
                'reward_code' => $r->reward_code,
                'title' => $r->title,
                'granted_at' => $r->granted_at?->toIso8601String(),
            ])->values()->all(),
        ];
    }
}
