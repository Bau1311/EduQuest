<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Engines\GameEngine;
use App\Engines\ProgressEngine;
use App\Enums\GameSessionStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\GameSessionResource;
use App\Models\Game;
use App\Models\GameSession;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class GameSessionController extends Controller
{
    public function __construct(
        private readonly GameEngine $gameEngine,
        private readonly ProgressEngine $progressEngine,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $paginator = GameSession::query()
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->paginate(15);

        return response()->json([
            'data' => GameSessionResource::collection($paginator->items())->resolve(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function store(Request $request, Game $game): JsonResponse
    {
        Gate::authorize('view', $game);

        if (! $game->isPublished()) {
            return response()->json([
                'error' => [
                    'code' => 'GAME_NOT_PUBLISHED',
                    'message' => 'Only published games can be played.',
                ],
            ], 409);
        }

        /** @var User $user */
        $user = $request->user();
        $session = $this->gameEngine->startOrResume($user, $game);

        return response()->json([
            'data' => (new GameSessionResource($session))->resolve(),
        ], $session->wasRecentlyCreated ? 201 : 200);
    }

    public function show(GameSession $session): JsonResponse
    {
        Gate::authorize('view', $session);

        $this->gameEngine->refreshExpiration($session);
        $session->load(['completions', 'inventoryItems', 'unlocks', 'rewardGrants']);

        return response()->json([
            'data' => (new GameSessionResource($session))->resolve(),
        ]);
    }

    public function abandon(GameSession $session): JsonResponse
    {
        Gate::authorize('operate', $session);

        $this->gameEngine->refreshExpiration($session);
        if ($session->status !== GameSessionStatus::ACTIVE) {
            return response()->json([
                'error' => [
                    'code' => 'SESSION_NOT_ACTIVE',
                    'message' => 'Only active sessions can be abandoned.',
                ],
            ], 409);
        }

        $updated = $this->gameEngine->abandon($session);

        return response()->json([
            'data' => (new GameSessionResource($updated))->resolve(),
        ]);
    }

    public function complete(GameSession $session): JsonResponse
    {
        Gate::authorize('operate', $session);

        $result = $this->progressEngine->complete($session);

        if (! $result['ok']) {
            return response()->json([
                'error' => [
                    'code' => $result['code'] ?? 'CANNOT_COMPLETE',
                    'message' => $result['message'] ?? 'Unable to complete session.',
                ],
            ], 409);
        }

        return response()->json([
            'data' => (new GameSessionResource($result['session']))->resolve(),
        ]);
    }

    public function results(GameSession $session): JsonResponse
    {
        Gate::authorize('view', $session);

        $this->gameEngine->refreshExpiration($session);

        return response()->json([
            'data' => $this->progressEngine->buildResults($session),
        ]);
    }
}
