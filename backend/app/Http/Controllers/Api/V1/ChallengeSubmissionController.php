<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Engines\ChallengeEngine;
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
        private readonly ChallengeEngine $challengeEngine,
    ) {}

    public function store(
        SubmitChallengeRequest $request,
        GameSession $session,
        Challenge $challenge,
    ): JsonResponse {
        Gate::authorize('operate', $session);

        $result = $this->challengeEngine->submit(
            $session,
            $challenge,
            $request->validated('answer'),
            $request->validated('idempotency_key'),
            enforceRoomContext: true,
        );

        if (($result['ok'] ?? true) === false) {
            $status = $result['status'] ?? 409;
            if ($status === 404) {
                abort(404);
            }

            return response()->json([
                'error' => [
                    'code' => $result['code'] ?? 'CHALLENGE_SUBMISSION_FAILED',
                    'message' => $result['message'] ?? 'Unable to submit challenge.',
                ],
            ], $status);
        }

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
