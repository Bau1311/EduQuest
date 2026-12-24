<?php

declare(strict_types=1);

namespace App\Engines;

use App\Engines\Evaluators\ChallengeEvaluatorInterface;
use App\Engines\Evaluators\CodeCipherEvaluator;
use App\Engines\Evaluators\ItemInteractionEvaluator;
use App\Engines\Evaluators\MultipleChoiceEvaluator;
use App\Engines\Evaluators\SequenceOrderEvaluator;
use App\Engines\Evaluators\TextAnswerEvaluator;
use App\Enums\ChallengeStatus;
use App\Enums\ChallengeType;
use App\Enums\GameSessionStatus;
use App\Models\Challenge;
use App\Models\ChallengeAttempt;
use App\Models\ChallengeCompletion;
use App\Models\GameSession;
use App\Models\SessionUnlock;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class ChallengeEngine
{
    public function __construct(
        private readonly GameEngine $gameEngine,
        private readonly ScoringEngine $scoringEngine,
        private readonly ?RuleEngine $ruleEngine = null,
    ) {}

    /**
     * @return array{
     *   ok?: bool,
     *   status?: int,
     *   code?: string,
     *   message?: string,
     *   attempt?: ChallengeAttempt,
     *   is_correct?: bool,
     *   is_completed?: bool,
     *   newly_completed?: bool,
     *   score_awarded?: int,
     *   xp_awarded?: int,
     *   attempts_count?: int,
     *   feedback?: string,
     *   session?: GameSession
     * }
     */
    public function submit(
        GameSession $session,
        Challenge $challenge,
        mixed $submittedAnswer,
        ?string $idempotencyKey = null,
        bool $enforceRoomContext = false,
    ): array {
        return DB::transaction(function () use ($session, $challenge, $submittedAnswer, $idempotencyKey, $enforceRoomContext): array {
            /** @var GameSession $lockedSession */
            $lockedSession = GameSession::query()
                ->whereKey($session->id)
                ->lockForUpdate()
                ->firstOrFail();

            $this->gameEngine->refreshExpiration($lockedSession);
            if ($lockedSession->status !== GameSessionStatus::ACTIVE) {
                if ($enforceRoomContext) {
                    return [
                        'ok' => false,
                        'status' => 409,
                        'code' => 'SESSION_NOT_ACTIVE',
                        'message' => 'Cannot submit challenges to a non-active session.',
                    ];
                }

                throw new InvalidArgumentException('Session is not active.');
            }

            if ($enforceRoomContext) {
                $challenge->loadMissing(['room', 'gameObject.room']);

                if ($challenge->room === null || $challenge->room->game_id !== $lockedSession->game_id || $challenge->status !== ChallengeStatus::ACTIVE) {
                    return [
                        'ok' => false,
                        'status' => 404,
                        'code' => 'CHALLENGE_NOT_FOUND',
                        'message' => 'Challenge not found in this game.',
                    ];
                }

                if ($lockedSession->current_room_id === null || $challenge->room_id !== $lockedSession->current_room_id) {
                    return [
                        'ok' => false,
                        'status' => 403,
                        'code' => 'CHALLENGE_NOT_IN_CURRENT_ROOM',
                        'message' => 'You can only submit challenges in your current room.',
                    ];
                }

                if ($challenge->game_object_id !== null) {
                    $linkedObject = $challenge->gameObject;
                    if ($linkedObject === null || $linkedObject->room_id !== $challenge->room_id || $linkedObject->room?->game_id !== $lockedSession->game_id) {
                        return [
                            'ok' => false,
                            'status' => 404,
                            'code' => 'OBJECT_NOT_FOUND',
                            'message' => 'Linked game object not found.',
                        ];
                    }

                    $alreadyUnlocked = SessionUnlock::query()
                        ->where('game_session_id', $lockedSession->id)
                        ->where('unlock_type', 'object')
                        ->where('target_id', $linkedObject->id)
                        ->exists();

                    if (! $alreadyUnlocked) {
                        $ruleEngine = $this->ruleEngine ?? new RuleEngine;
                        $unlockCheck = $ruleEngine->evaluateObjectUnlock($lockedSession, $linkedObject);
                        if (! $unlockCheck['allowed']) {
                            return [
                                'ok' => false,
                                'status' => 403,
                                'code' => 'UNLOCK_REQUIREMENT_NOT_MET',
                                'message' => $unlockCheck['reason'] ?? 'Required object is locked.',
                            ];
                        }
                    }
                }
            }

            if ($idempotencyKey !== null) {
                /** @var ChallengeAttempt|null $existingAttempt */
                $existingAttempt = ChallengeAttempt::query()
                    ->where('game_session_id', $lockedSession->id)
                    ->where('idempotency_key', $idempotencyKey)
                    ->first();

                if ($existingAttempt !== null) {
                    $alreadyCompleted = ChallengeCompletion::query()
                        ->where('game_session_id', $lockedSession->id)
                        ->where('challenge_id', $challenge->id)
                        ->exists();

                    return [
                        'attempt' => $existingAttempt,
                        'is_correct' => $existingAttempt->is_correct,
                        'is_completed' => $alreadyCompleted,
                        'newly_completed' => false,
                        'score_awarded' => 0,
                        'xp_awarded' => 0,
                        'attempts_count' => ChallengeAttempt::query()
                            ->where('game_session_id', $lockedSession->id)
                            ->where('challenge_id', $challenge->id)
                            ->count(),
                        'feedback' => $existingAttempt->is_correct
                            ? 'Challenge completed.'
                            : 'Incorrect answer. Please try again.',
                        'session' => $lockedSession->load(['completions', 'inventoryItems', 'unlocks', 'rewardGrants']),
                    ];
                }
            }

            $priorCount = ChallengeAttempt::query()
                ->where('game_session_id', $lockedSession->id)
                ->where('challenge_id', $challenge->id)
                ->count();

            $evaluator = $this->resolveEvaluator($challenge->type);
            $isCorrect = $evaluator->evaluate($lockedSession, $challenge, $submittedAnswer);

            $attempt = new ChallengeAttempt;
            $attempt->game_session_id = $lockedSession->id;
            $attempt->challenge_id = $challenge->id;
            $attempt->idempotency_key = $idempotencyKey;
            $attempt->submitted_answer = ['value' => $submittedAnswer];
            $attempt->is_correct = $isCorrect;
            $attempt->attempt_number = $priorCount + 1;
            try {
                $attempt->save();
            } catch (UniqueConstraintViolationException) {
                $existing = ChallengeAttempt::query()
                    ->where('game_session_id', $lockedSession->id)
                    ->where('idempotency_key', $idempotencyKey)
                    ->firstOrFail();

                $alreadyCompleted = ChallengeCompletion::query()
                    ->where('game_session_id', $lockedSession->id)
                    ->where('challenge_id', $challenge->id)
                    ->exists();

                return [
                    'attempt' => $existing,
                    'is_correct' => $existing->is_correct,
                    'is_completed' => $alreadyCompleted,
                    'newly_completed' => false,
                    'score_awarded' => 0,
                    'xp_awarded' => 0,
                    'attempts_count' => ChallengeAttempt::query()
                        ->where('game_session_id', $lockedSession->id)
                        ->where('challenge_id', $challenge->id)
                        ->count(),
                    'feedback' => $existing->is_correct
                        ? 'Challenge completed.'
                        : 'Incorrect answer. Please try again.',
                    'session' => $lockedSession->load(['completions', 'inventoryItems', 'unlocks', 'rewardGrants']),
                ];
            }

            $newlyCompleted = false;
            $scoreAwarded = 0;
            $xpAwarded = 0;
            $alreadyCompleted = ChallengeCompletion::query()
                ->where('game_session_id', $lockedSession->id)
                ->where('challenge_id', $challenge->id)
                ->exists();

            if ($isCorrect && ! $alreadyCompleted) {
                $completion = new ChallengeCompletion;
                $completion->game_session_id = $lockedSession->id;
                $completion->challenge_id = $challenge->id;
                $completion->score_awarded = 0;
                $completion->xp_awarded = 0;
                $completion->completed_at = now();
                $completion->save();

                $awarded = $this->scoringEngine->awardForChallenge(
                    $lockedSession,
                    $challenge,
                    $completion,
                    $attempt->attempt_number,
                );
                $scoreAwarded = $awarded['score_awarded'];
                $xpAwarded = $awarded['xp_awarded'];
                $newlyCompleted = true;
            }

            return [
                'attempt' => $attempt,
                'is_correct' => $isCorrect,
                'is_completed' => $alreadyCompleted || $newlyCompleted,
                'newly_completed' => $newlyCompleted,
                'score_awarded' => $scoreAwarded,
                'xp_awarded' => $xpAwarded,
                'attempts_count' => $attempt->attempt_number,
                'feedback' => $isCorrect
                    ? 'Challenge completed.'
                    : 'Incorrect answer. Please try again.',
                'session' => $lockedSession->load(['completions', 'inventoryItems', 'unlocks', 'rewardGrants']),
            ];
        });
    }

    private function resolveEvaluator(ChallengeType $type): ChallengeEvaluatorInterface
    {
        return match ($type) {
            ChallengeType::MULTIPLE_CHOICE => new MultipleChoiceEvaluator,
            ChallengeType::TEXT_ANSWER => new TextAnswerEvaluator,
            ChallengeType::CODE_CIPHER => new CodeCipherEvaluator,
            ChallengeType::SEQUENCE_ORDER => new SequenceOrderEvaluator,
            ChallengeType::ITEM_INTERACTION => new ItemInteractionEvaluator,
        };
    }
}
