<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Engines\Evaluators\CodeCipherEvaluator;
use App\Engines\Evaluators\MultipleChoiceEvaluator;
use App\Engines\Evaluators\SequenceOrderEvaluator;
use App\Engines\Evaluators\TextAnswerEvaluator;
use App\Models\Challenge;
use App\Models\GameSession;
use PHPUnit\Framework\TestCase;

class ChallengeEvaluatorsTest extends TestCase
{
    private function makeChallenge(array $secret): Challenge
    {
        $challenge = new Challenge;
        $challenge->secret_config = $secret;

        return $challenge;
    }

    public function test_multiple_choice_evaluator(): void
    {
        $eval = new MultipleChoiceEvaluator;
        $session = new GameSession;
        $challenge = $this->makeChallenge(['correct_answer' => '10']);

        $this->assertTrue($eval->evaluate($session, $challenge, '10'));
        $this->assertTrue($eval->evaluate($session, $challenge, ' 10 '));
        $this->assertFalse($eval->evaluate($session, $challenge, '8'));
        $this->assertFalse($eval->evaluate($session, $challenge, ['10']));
    }

    public function test_text_answer_evaluator_normalizes_case_whitespace_and_unicode(): void
    {
        $eval = new TextAnswerEvaluator;
        $session = new GameSession;
        $challenge = $this->makeChallenge(['accepted_answers' => ['Alan Turing', 'Turing']]);

        $this->assertTrue($eval->evaluate($session, $challenge, '  alan   turing '));
        $this->assertTrue($eval->evaluate($session, $challenge, 'TURING'));
        $this->assertFalse($eval->evaluate($session, $challenge, 'Ada Lovelace'));
    }

    public function test_code_cipher_evaluator(): void
    {
        $eval = new CodeCipherEvaluator;
        $session = new GameSession;
        $challenge = $this->makeChallenge(['correct_answer' => 'OPEN-42']);

        $this->assertTrue($eval->evaluate($session, $challenge, 'OPEN-42'));
        $this->assertFalse($eval->evaluate($session, $challenge, 'open-42'));
    }

    public function test_sequence_order_evaluator_rejects_duplicates_and_wrong_order(): void
    {
        $eval = new SequenceOrderEvaluator;
        $session = new GameSession;
        $challenge = $this->makeChallenge(['correct_sequence' => ['A', 'B', 'C']]);

        $this->assertTrue($eval->evaluate($session, $challenge, ['A', 'B', 'C']));
        $this->assertFalse($eval->evaluate($session, $challenge, ['C', 'B', 'A']));
        $this->assertFalse($eval->evaluate($session, $challenge, ['A', 'A', 'C']));
        $this->assertFalse($eval->evaluate($session, $challenge, ['A', 'B']));
    }
}
