<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Engines\ChallengeEngine;
use App\Engines\GameEngine;
use App\Engines\RuleEngine;
use App\Enums\ChallengeStatus;
use App\Enums\GameSessionStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Gameplay\SubmitChallengeRequest;
use App\Http\Resources\GameSessionResource;
use App\Models\Challenge;
use App\Models\GameSession;
use App\Models\SessionUnlock;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class ChallengeSubmissionController extends Controller
{
    public function __construct(
        private readonly GameEngine $gameEngine,
        private readonly ChallengeEngine $challengeEngine,
        private readonly RuleEngine $ruleEngine,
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

        $challenge->loadMissing(['room', 'gameObject.room']);

        if ($challenge->room === null || $challenge->room->game_id !== $session->game_id || $challenge->status !== ChallengeStatus::ACTIVE) {
            abort(404);
        }

        if ($session->current_room_id === null || $challenge->room_id !== $session->current_room_id) {
            return response()->json([
                'error' => [
                    'code' => 'CHALLENGE_NOT_IN_CURRENT_ROOM',
                    'message' => 'You can only submit challenges in your current room.',
                ],
            ], 403);
        }

        if ($challenge->game_object_id !== null) {
            $linkedObject = $challenge->gameObject;
            if ($linkedObject === null || $linkedObject->room_id !== $challenge->room_id || $linkedObject->room?->game_id !== $session->game_id) {
                abort(404);
            }

            $alreadyUnlocked = SessionUnlock::query()
                ->where('game_session_id', $session->id)
                ->where('unlock_type', 'object')
                ->where('target_id', $linkedObject->id)
                ->exists();

            if (! $alreadyUnlocked) {
                $unlockCheck = $this->ruleEngine->evaluateObjectUnlock($session, $linkedObject);
                if (! $unlockCheck['allowed']) {
                    return response()->json([
                        'error' => [
                            'code' => 'UNLOCK_REQUIREMENT_NOT_MET',
                            'message' => $unlockCheck['reason'] ?? 'Required object is locked.',
                        ],
                    ], 403);
                }
            }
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
