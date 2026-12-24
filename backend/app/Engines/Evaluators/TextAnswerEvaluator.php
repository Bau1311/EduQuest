<?php

declare(strict_types=1);

namespace App\Engines\Evaluators;

use App\Models\Challenge;
use App\Models\GameSession;
use Normalizer;

class TextAnswerEvaluator implements ChallengeEvaluatorInterface
{
    public function evaluate(GameSession $session, Challenge $challenge, mixed $submittedAnswer): bool
    {
        if (! is_string($submittedAnswer)) {
            return false;
        }

        $caseSensitive = (bool) ($challenge->secret_config['case_sensitive'] ?? false);
        $normalizedInput = $this->normalize($submittedAnswer, $caseSensitive);

        if ($normalizedInput === '') {
            return false;
        }

        $accepted = $challenge->secret_config['accepted_answers'] ?? null;
        if (is_array($accepted)) {
            foreach ($accepted as $candidate) {
                if ($this->normalize((string) $candidate, $caseSensitive) === $normalizedInput) {
                    return true;
                }
            }

            return false;
        }

        $expected = $challenge->secret_config['correct_answer']
            ?? $challenge->secret_config['answer']
            ?? null;

        if ($expected === null) {
            return false;
        }

        return $this->normalize((string) $expected, $caseSensitive) === $normalizedInput;
    }

    private function normalize(string $value, bool $caseSensitive): string
    {
        $trimmed = preg_replace('/\s+/u', ' ', trim($value)) ?? trim($value);
        if (class_exists(Normalizer::class)) {
            $normalized = Normalizer::normalize($trimmed, Normalizer::FORM_C);
            if ($normalized !== false) {
                $trimmed = $normalized;
            }
        }

        return $caseSensitive ? $trimmed : mb_strtolower($trimmed, 'UTF-8');
    }
}
