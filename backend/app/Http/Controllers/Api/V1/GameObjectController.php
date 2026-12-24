<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\GameObject\StoreGameObjectRequest;
use App\Http\Requests\GameObject\UpdateGameObjectRequest;
use App\Http\Requests\Room\ReorderItemsRequest;
use App\Http\Resources\GameObjectResource;
use App\Models\GameObject;
use App\Models\Room;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class GameObjectController extends Controller
{
    public function index(Room $room): JsonResponse
    {
        Gate::authorize('view', $room->game);

        $paginator = $room->gameObjects()->paginate(50);

        return response()->json([
            'data' => GameObjectResource::collection($paginator->items())->resolve(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function store(StoreGameObjectRequest $request, Room $room): JsonResponse
    {
        $game = $room->game;
        Gate::authorize('update', $game);

        if (! $game->isDraft()) {
            return response()->json([
                'error' => [
                    'code' => 'GAME_NOT_EDITABLE',
                    'message' => 'Objects can only be modified while the game is in draft.',
                ],
            ], 409);
        }

        $validated = $request->validated();

        $object = DB::transaction(function () use ($room, $validated): GameObject {
            $nextOrder = ((int) $room->gameObjects()->max('sort_order')) + 1;

            $object = new GameObject([
                'type' => $validated['type'],
                'name' => $validated['name'],
                'x' => $validated['x'] ?? 0,
                'y' => $validated['y'] ?? 0,
                'sort_order' => $validated['sort_order'] ?? $nextOrder,
                'config' => $validated['config'] ?? null,
            ]);
            $object->room_id = $room->id;
            $object->save();

            return $object;
        });

        return response()->json([
            'data' => (new GameObjectResource($object))->resolve(),
        ], 201);
    }

    public function update(UpdateGameObjectRequest $request, Room $room, GameObject $gameObject): JsonResponse
    {
        $game = $room->game;
        Gate::authorize('update', $game);

        if ($gameObject->room_id !== $room->id) {
            abort(404);
        }

        if (! $game->isDraft()) {
            return response()->json([
                'error' => [
                    'code' => 'GAME_NOT_EDITABLE',
                    'message' => 'Objects can only be modified while the game is in draft.',
                ],
            ], 409);
        }

        DB::transaction(function () use ($gameObject, $request): void {
            $gameObject->fill($request->validated());
            $gameObject->save();
        });

        return response()->json([
            'data' => (new GameObjectResource($gameObject->refresh()))->resolve(),
        ]);
    }

    public function destroy(Room $room, GameObject $gameObject): JsonResponse
    {
        $game = $room->game;
        Gate::authorize('update', $game);

        if ($gameObject->room_id !== $room->id) {
            abort(404);
        }

        if (! $game->isDraft()) {
            return response()->json([
                'error' => [
                    'code' => 'GAME_NOT_EDITABLE',
                    'message' => 'Objects can only be deleted while the game is in draft.',
                ],
            ], 409);
        }

        $gameObject->delete();

        return response()->json([
            'data' => ['message' => 'Game object deleted.'],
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
                    'message' => 'Objects can only be reordered while the game is in draft.',
                ],
            ], 409);
        }

        /** @var list<int> $orderedIds */
        $orderedIds = $request->validated('ordered_ids');
        $ownedCount = $room->gameObjects()->whereIn('id', $orderedIds)->count();

        if ($ownedCount !== count($orderedIds)) {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_OBJECT_IDS',
                    'message' => 'All object IDs must belong to this room.',
                ],
            ], 422);
        }

        DB::transaction(function () use ($room, $orderedIds): void {
            foreach ($orderedIds as $index => $objectId) {
                $room->gameObjects()->where('id', $objectId)->update(['sort_order' => $index + 1]);
            }
        });

        return response()->json([
            'data' => GameObjectResource::collection($room->gameObjects()->get())->resolve(),
        ]);
    }
}
