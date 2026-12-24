<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Room\ReorderItemsRequest;
use App\Http\Requests\Room\StoreRoomRequest;
use App\Http\Requests\Room\UpdateRoomRequest;
use App\Http\Resources\RoomResource;
use App\Models\Game;
use App\Models\Room;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class RoomController extends Controller
{
    public function index(Game $game): JsonResponse
    {
        Gate::authorize('view', $game);

        $paginator = $game->rooms()->paginate(25);

        return response()->json([
            'data' => RoomResource::collection($paginator->items())->resolve(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function show(Game $game, Room $room): JsonResponse
    {
        Gate::authorize('view', $game);

        if ($room->game_id !== $game->id) {
            abort(404);
        }

        return response()->json([
            'data' => (new RoomResource($room))->resolve(),
        ]);
    }

    public function store(StoreRoomRequest $request, Game $game): JsonResponse
    {
        Gate::authorize('update', $game);

        if (! $game->isDraft()) {
            return response()->json([
                'error' => [
                    'code' => 'GAME_NOT_EDITABLE',
                    'message' => 'Rooms can only be modified while the game is in draft.',
                ],
            ], 409);
        }

        $validated = $request->validated();

        $room = DB::transaction(function () use ($game, $validated): Room {
            $nextOrder = ((int) $game->rooms()->max('sort_order')) + 1;

            $room = new Room([
                'name' => $validated['name'],
                'description' => $validated['description'] ?? null,
                'sort_order' => $validated['sort_order'] ?? $nextOrder,
                'layout' => $validated['layout'] ?? null,
            ]);
            $room->game_id = $game->id;
            $room->save();

            return $room;
        });

        return response()->json([
            'data' => (new RoomResource($room))->resolve(),
        ], 201);
    }

    public function update(UpdateRoomRequest $request, Game $game, Room $room): JsonResponse
    {
        Gate::authorize('update', $game);

        if ($room->game_id !== $game->id) {
            abort(404);
        }

        if (! $game->isDraft()) {
            return response()->json([
                'error' => [
                    'code' => 'GAME_NOT_EDITABLE',
                    'message' => 'Rooms can only be modified while the game is in draft.',
                ],
            ], 409);
        }

        DB::transaction(function () use ($room, $request): void {
            $room->fill($request->validated());
            $room->save();
        });

        return response()->json([
            'data' => (new RoomResource($room->refresh()))->resolve(),
        ]);
    }

    public function destroy(Game $game, Room $room): JsonResponse
    {
        Gate::authorize('update', $game);

        if ($room->game_id !== $game->id) {
            abort(404);
        }

        if (! $game->isDraft()) {
            return response()->json([
                'error' => [
                    'code' => 'GAME_NOT_EDITABLE',
                    'message' => 'Rooms can only be deleted while the game is in draft.',
                ],
            ], 409);
        }

        $room->delete();

        return response()->json([
            'data' => ['message' => 'Room deleted.'],
        ]);
    }

    public function reorder(ReorderItemsRequest $request, Game $game): JsonResponse
    {
        Gate::authorize('update', $game);

        if (! $game->isDraft()) {
            return response()->json([
                'error' => [
                    'code' => 'GAME_NOT_EDITABLE',
                    'message' => 'Rooms can only be reordered while the game is in draft.',
                ],
            ], 409);
        }

        /** @var list<int> $orderedIds */
        $orderedIds = $request->validated('ordered_ids');
        $ownedCount = $game->rooms()->whereIn('id', $orderedIds)->count();

        if ($ownedCount !== count($orderedIds)) {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_ROOM_IDS',
                    'message' => 'All room IDs must belong to this game.',
                ],
            ], 422);
        }

        DB::transaction(function () use ($game, $orderedIds): void {
            foreach ($orderedIds as $index => $roomId) {
                $game->rooms()->where('id', $roomId)->update(['sort_order' => $index + 1]);
            }
        });

        return response()->json([
            'data' => RoomResource::collection($game->rooms()->get())->resolve(),
        ]);
    }
}
