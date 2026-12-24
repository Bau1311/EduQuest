<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Engines\ChallengeEngine;
use App\Engines\GameEngine;
use App\Enums\ChallengeStatus;
use App\Enums\GameSessionStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Gameplay\SubmitChallengeRequest;
use App\Http\Resources\GameSessionResource;
use App\Models\Challenge;
use App\Models\GameSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class ChallengeSubmissionController extends Controller
{
    public function __construct(
        private readonly GameEngine $gameEngine,
        private readonly ChallengeEngine $challengeEngine,
    ) {}

    public function store(
        SubmitChallengeRequest $request,
        GameSession $session,
        Challenge $challenge,
    ): JsonResponse {
        Gate::authorize('operate', $session);

        $this->gameEngine->refreshExpiration($session);
        if ($session->status !== GameSessionStatus::ACTIVE) {
            return response()->json([
                'error' => [
                    'code' => 'SESSION_NOT_ACTIVE',
                    'message' => 'Cannot submit challenges to a non-active session.',
                ],
            ], 409);
        }

        if ($challenge->room?->game_id !== $session->game_id || $challenge->status !== ChallengeStatus::ACTIVE) {
            abort(404);
        }

        $result = $this->challengeEngine->submit(
            $session,
            $challenge,
            $request->validated('answer'),
            $request->validated('idempotency_key'),
        );

        return response()->json([
            'data' => [
                'challenge_id' => $challenge->id,
                'is_correct' => $result['is_correct'],
                'is_completed' => $result['is_completed'],
                'score_awarded' => $result['score_awarded'],
                'xp_awarded' => $result['xp_awarded'],
                'attempts_count' => $result['attempts_count'],
                'feedback' => $result['feedback'],
                'session' => (new GameSessionResource($result['session']))->resolve(),
            ],
        ]);
    }
}
