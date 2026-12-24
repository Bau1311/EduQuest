<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Enums\ChallengeStatus;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Challenge\StoreChallengeRequest;
use App\Http\Requests\Challenge\UpdateChallengeRequest;
use App\Http\Requests\Room\ReorderItemsRequest;
use App\Http\Resources\ChallengeAuthorResource;
use App\Http\Resources\ChallengeStudentResource;
use App\Models\Challenge;
use App\Models\Room;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class ChallengeController extends Controller
{
    public function index(Request $request, Room $room): JsonResponse
    {
        Gate::authorize('view', $room->game);

        /** @var User $user */
        $user = $request->user();
        $isStudent = $user->hasRole(UserRole::STUDENT);

        $query = $room->challenges();
        if ($isStudent) {
            // Never select secret_config for student queries
            $query->select([
                'id',
                'room_id',
                'game_object_id',
                'type',
                'title',
                'description',
                'public_config',
                'sort_order',
                'status',
            ])->where('status', ChallengeStatus::ACTIVE->value);
        }

        $paginator = $query->paginate(25);
        $resourceClass = $isStudent ? ChallengeStudentResource::class : ChallengeAuthorResource::class;

        return response()->json([
            'data' => $resourceClass::collection($paginator->items())->resolve(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function show(Request $request, Room $room, Challenge $challenge): JsonResponse
    {
        Gate::authorize('view', $room->game);

        if ($challenge->room_id !== $room->id) {
            abort(404);
        }

        /** @var User $user */
        $user = $request->user();
        if ($user->hasRole(UserRole::STUDENT)) {
            if ($challenge->status !== ChallengeStatus::ACTIVE) {
                abort(404);
            }

            return response()->json([
                'data' => (new ChallengeStudentResource($challenge))->resolve(),
            ]);
        }

        return response()->json([
            'data' => (new ChallengeAuthorResource($challenge))->resolve(),
        ]);
    }

    public function store(StoreChallengeRequest $request, Room $room): JsonResponse
    {
        $game = $room->game;
        Gate::authorize('update', $game);

        if (! $game->isDraft()) {
            return response()->json([
                'error' => [
                    'code' => 'GAME_NOT_EDITABLE',
                    'message' => 'Challenges can only be modified while the game is in draft.',
                ],
            ], 409);
        }

        $validated = $request->validated();

        $challenge = DB::transaction(function () use ($room, $validated): Challenge {
            $nextOrder = ((int) $room->challenges()->max('sort_order')) + 1;

            $challenge = new Challenge([
                'game_object_id' => $validated['game_object_id'] ?? null,
                'type' => $validated['type'],
                'title' => $validated['title'],
                'description' => $validated['description'] ?? null,
                'public_config' => $validated['public_config'],
                'secret_config' => $validated['secret_config'],
                'sort_order' => $validated['sort_order'] ?? $nextOrder,
                'status' => $validated['status'] ?? ChallengeStatus::ACTIVE->value,
            ]);
            $challenge->room_id = $room->id;
            $challenge->save();

            return $challenge;
        });

        return response()->json([
            'data' => (new ChallengeAuthorResource($challenge))->resolve(),
        ], 201);
    }

    public function update(UpdateChallengeRequest $request, Room $room, Challenge $challenge): JsonResponse
    {
        $game = $room->game;
        Gate::authorize('update', $game);

        if ($challenge->room_id !== $room->id) {
            abort(404);
        }

        if (! $game->isDraft()) {
            return response()->json([
                'error' => [
                    'code' => 'GAME_NOT_EDITABLE',
                    'message' => 'Challenges can only be modified while the game is in draft.',
                ],
            ], 409);
        }

        DB::transaction(function () use ($challenge, $request): void {
            $challenge->fill($request->validated());
            $challenge->save();
        });

        return response()->json([
            'data' => (new ChallengeAuthorResource($challenge->refresh()))->resolve(),
        ]);
    }

    public function destroy(Room $room, Challenge $challenge): JsonResponse
    {
        $game = $room->game;
        Gate::authorize('update', $game);

        if ($challenge->room_id !== $room->id) {
            abort(404);
        }

        if (! $game->isDraft()) {
            return response()->json([
                'error' => [
                    'code' => 'GAME_NOT_EDITABLE',
                    'message' => 'Challenges can only be deleted while the game is in draft.',
                ],
            ], 409);
        }

        $challenge->delete();

        return response()->json([
            'data' => ['message' => 'Challenge deleted.'],
        ]);
    }

    public function reorder(ReorderItemsRequest $request, Room $room): JsonResponse
    {
        $game = $room->game;
        Gate::authorize('update', $game);

        if (! $game->isDraft()) {
            return response()->json([
                'error' => [
                    'code' => 'GAME_NOT_EDITABLE',
                    'message' => 'Challenges can only be reordered while the game is in draft.',
                ],
            ], 409);
        }

        /** @var list<int> $orderedIds */
        $orderedIds = $request->validated('ordered_ids');
        $ownedCount = $room->challenges()->whereIn('id', $orderedIds)->count();

        if ($ownedCount !== count($orderedIds)) {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_CHALLENGE_IDS',
                    'message' => 'All challenge IDs must belong to this room.',
                ],
            ], 422);
        }

        DB::transaction(function () use ($room, $orderedIds): void {
            foreach ($orderedIds as $index => $challengeId) {
                $room->challenges()->where('id', $challengeId)->update(['sort_order' => $index + 1]);
            }
        });

        return response()->json([
            'data' => ChallengeAuthorResource::collection($room->challenges()->get())->resolve(),
        ]);
    }
}
