<?php

declare(strict_types=1);

namespace App\Engines;

use App\Engines\Evaluators\ChallengeEvaluatorInterface;
use App\Engines\Evaluators\CodeCipherEvaluator;
use App\Engines\Evaluators\ItemInteractionEvaluator;
use App\Engines\Evaluators\MultipleChoiceEvaluator;
use App\Engines\Evaluators\SequenceOrderEvaluator;
use App\Engines\Evaluators\TextAnswerEvaluator;
use App\Enums\ChallengeType;
use App\Enums\GameSessionStatus;
use App\Models\Challenge;
use App\Models\ChallengeAttempt;
use App\Models\ChallengeCompletion;
use App\Models\GameSession;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class ChallengeEngine
{
    public function __construct(
        private readonly GameEngine $gameEngine,
    ) {}

    /**
     * @return array{
     *   attempt: ChallengeAttempt,
     *   is_correct: bool,
     *   is_completed: bool,
     *   newly_completed: bool,
     *   attempts_count: int,
     *   feedback: string,
     *   session: GameSession
     * }
     */
    public function submit(
        GameSession $session,
        Challenge $challenge,
        mixed $submittedAnswer,
        ?string $idempotencyKey = null,
    ): array {
        return DB::transaction(function () use ($session, $challenge, $submittedAnswer, $idempotencyKey): array {
            /** @var GameSession $lockedSession */
            $lockedSession = GameSession::query()
                ->whereKey($session->id)
                ->lockForUpdate()
                ->firstOrFail();

            $this->gameEngine->refreshExpiration($lockedSession);
            if ($lockedSession->status !== GameSessionStatus::ACTIVE) {
                throw new InvalidArgumentException('Session is not active.');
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
            $attempt->save();

            $newlyCompleted = false;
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
                $newlyCompleted = true;
            }

            return [
                'attempt' => $attempt,
                'is_correct' => $isCorrect,
                'is_completed' => $alreadyCompleted || $newlyCompleted,
                'newly_completed' => $newlyCompleted,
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
