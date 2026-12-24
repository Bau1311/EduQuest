<?php

declare(strict_types=1);

namespace App\Engines\Evaluators;

use App\Models\Challenge;
use App\Models\GameSession;

class MultipleChoiceEvaluator implements ChallengeEvaluatorInterface
{
    public function evaluate(GameSession $session, Challenge $challenge, mixed $submittedAnswer): bool
    {
        if (! is_string($submittedAnswer) && ! is_int($submittedAnswer)) {
            return false;
        }

        $expected = $challenge->secret_config['correct_answer']
            ?? $challenge->secret_config['correct_option']
            ?? null;

        if ($expected === null) {
            return false;
        }

        return trim((string) $submittedAnswer) === trim((string) $expected);
    }
}
