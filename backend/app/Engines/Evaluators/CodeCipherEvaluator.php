<?php

declare(strict_types=1);

namespace App\Engines\Evaluators;

use App\Models\Challenge;
use App\Models\GameSession;

class CodeCipherEvaluator implements ChallengeEvaluatorInterface
{
    public function evaluate(GameSession $session, Challenge $challenge, mixed $submittedAnswer): bool
    {
        if (! is_string($submittedAnswer)) {
            return false;
        }

        $expected = $challenge->secret_config['correct_answer']
            ?? $challenge->secret_config['answer']
            ?? null;

        if ($expected === null) {
            return false;
        }

        $caseSensitive = (bool) ($challenge->secret_config['case_sensitive'] ?? true);
        $actual = trim($submittedAnswer);
        $target = trim((string) $expected);

        return $caseSensitive
            ? hash_equals($target, $actual)
            : mb_strtolower($target, 'UTF-8') === mb_strtolower($actual, 'UTF-8');
    }
}
