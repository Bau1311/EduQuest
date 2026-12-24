<?php

declare(strict_types=1);

namespace App\Engines\Evaluators;

use App\Models\Challenge;
use App\Models\GameSession;

interface ChallengeEvaluatorInterface
{
    public function evaluate(GameSession $session, Challenge $challenge, mixed $submittedAnswer): bool;
}
