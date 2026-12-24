<?php

declare(strict_types=1);

namespace App\Engines\Evaluators;

use App\Models\Challenge;
use App\Models\GameSession;

class SequenceOrderEvaluator implements ChallengeEvaluatorInterface
{
    public function evaluate(GameSession $session, Challenge $challenge, mixed $submittedAnswer): bool
    {
        if (! is_array($submittedAnswer) || $submittedAnswer === []) {
            return false;
        }

        $expected = $challenge->secret_config['correct_sequence']
            ?? $challenge->secret_config['expected_order']
            ?? null;

        if (! is_array($expected) || count($expected) !== count($submittedAnswer)) {
            return false;
        }

        $actualList = array_values(array_map(fn ($v) => trim((string) $v), $submittedAnswer));
        $expectedList = array_values(array_map(fn ($v) => trim((string) $v), $expected));

        if (count(array_unique($actualList)) !== count($actualList)) {
            return false;
        }

        return $actualList === $expectedList;
    }
}
