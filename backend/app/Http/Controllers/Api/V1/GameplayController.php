<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Engines\GameEngine;
use App\Engines\InventoryEngine;
use App\Engines\RuleEngine;
use App\Enums\GameSessionStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Gameplay\InteractRequest;
use App\Http\Requests\Gameplay\UseItemRequest;
use App\Http\Resources\GameSessionResource;
use App\Models\GameObject;
use App\Models\GameSession;
use App\Models\Room;
use App\Models\SessionInventoryItem;
use App\Models\SessionUnlock;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class GameplayController extends Controller
{
    public function __construct(
        private readonly GameEngine $gameEngine,
        private readonly InventoryEngine $inventoryEngine,
        private readonly RuleEngine $ruleEngine,
    ) {}

    public function interact(InteractRequest $request, GameSession $session): JsonResponse
    {
        Gate::authorize('operate', $session);

        /** @var GameObject $object */
        $object = GameObject::query()->with('room')->findOrFail($request->validated('game_object_id'));
        if ($object->room === null || $object->room->game_id !== $session->game_id) {
            abort(404);
        }

        $result = DB::transaction(function () use ($session, $object): array {
            /** @var GameSession $lockedSession */
            $lockedSession = GameSession::query()
                ->whereKey($session->id)
                ->lockForUpdate()
                ->firstOrFail();

            $this->gameEngine->refreshExpiration($lockedSession);

            if ($lockedSession->status !== GameSessionStatus::ACTIVE) {
                return [
                    'ok' => false,
                    'status' => 409,
                    'code' => 'SESSION_NOT_ACTIVE',
                    'message' => 'Session is not active.',
                ];
            }

            if ($lockedSession->current_room_id === null || $object->room_id !== $lockedSession->current_room_id) {
                return [
                    'ok' => false,
                    'status' => 403,
                    'code' => 'OBJECT_NOT_IN_CURRENT_ROOM',
                    'message' => 'You can only interact with objects in your current room.',
                ];
            }

            $unlockCheck = $this->ruleEngine->evaluateObjectUnlock($lockedSession, $object);
            if (! $unlockCheck['allowed']) {
                return [
                    'ok' => false,
                    'status' => 403,
                    'code' => 'UNLOCK_REQUIREMENT_NOT_MET',
                    'message' => $unlockCheck['reason'] ?? 'Interaction is locked.',
                ];
            }

            $collected = null;
            if ($this->inventoryEngine->isCollectible($object)) {
                $collectResult = $this->inventoryEngine->collect($lockedSession, $object);
                $collected = $collectResult['item'];
            } else {
                SessionUnlock::query()->createOrFirst(
                    [
                        'game_session_id' => $lockedSession->id,
                        'unlock_type' => 'object',
                        'target_id' => $object->id,
                    ],
                    ['unlocked_at' => now()],
                );
            }

            return [
                'ok' => true,
                'collected' => $collected,
                'session' => $lockedSession,
            ];
        });

        if (! $result['ok']) {
            return response()->json([
                'error' => [
                    'code' => $result['code'],
                    'message' => $result['message'],
                ],
            ], $result['status']);
        }

        /** @var GameSession $updatedSession */
        $updatedSession = $result['session'];
        $updatedSession->load(['completions', 'inventoryItems', 'unlocks', 'rewardGrants']);

        return response()->json([
            'data' => [
                'game_object_id' => $object->id,
                'collected_item' => $result['collected']?->only(['id', 'game_object_id', 'item_key', 'name', 'quantity']),
                'session' => (new GameSessionResource($updatedSession))->resolve(),
            ],
        ]);
    }

    public function inventory(GameSession $session): JsonResponse
    {
        Gate::authorize('view', $session);

        $items = $session->inventoryItems()
            ->orderBy('id')
            ->get()
            ->map(fn (SessionInventoryItem $item) => [
                'id' => $item->id,
                'game_object_id' => $item->game_object_id,
                'item_key' => $item->item_key,
                'name' => $item->name,
                'quantity' => $item->quantity,
                'is_consumed' => $item->is_consumed,
            ]);

        return response()->json([
            'data' => $items,
        ]);
    }

    public function useItem(
        UseItemRequest $request,
        GameSession $session,
        SessionInventoryItem $item,
    ): JsonResponse {
        Gate::authorize('operate', $session);
        $this->gameEngine->refreshExpiration($session);

        if ($session->status !== GameSessionStatus::ACTIVE) {
            return $this->inactiveSessionError();
        }

        if ($item->game_session_id !== $session->id) {
            abort(404);
        }

        if ($item->is_consumed) {
            return response()->json([
                'error' => [
                    'code' => 'ITEM_ALREADY_CONSUMED',
                    'message' => 'This inventory item has already been consumed.',
                ],
            ], 409);
        }

        $targetObject = null;
        $targetObjectId = $request->validated('target_object_id');
        if ($targetObjectId !== null) {
            $targetObject = GameObject::query()->with('room')->findOrFail($targetObjectId);
            if ($targetObject->room === null || $targetObject->room->game_id !== $session->game_id) {
                abort(404);
            }

            if ($session->current_room_id === null || $targetObject->room_id !== $session->current_room_id) {
                return response()->json([
                    'error' => [
                        'code' => 'OBJECT_NOT_IN_CURRENT_ROOM',
                        'message' => 'You can only use items on objects in your current room.',
                    ],
                ], 403);
            }
        }

        $result = $this->inventoryEngine->useItem($session, $item, $targetObject);
        if (! $result['ok']) {
            $status = $result['status'] ?? 409;
            if ($status === 404) {
                abort(404);
            }

            return response()->json([
                'error' => [
                    'code' => $result['code'] ?? 'ITEM_USE_FAILED',
                    'message' => $result['message'] ?? 'Unable to use inventory item.',
                ],
            ], $status);
        }

        $session->load(['completions', 'inventoryItems', 'unlocks', 'rewardGrants']);

        return response()->json([
            'data' => [
                'item_id' => $result['item']->id,
                'is_consumed' => $result['item']->is_consumed,
                'unlocked_object' => $result['unlocked_object'],
                'session' => (new GameSessionResource($session))->resolve(),
            ],
        ]);
    }

    public function enterRoom(GameSession $session, Room $room): JsonResponse
    {
        Gate::authorize('operate', $session);

        if ($room->game_id !== $session->game_id) {
            abort(404);
        }

        $result = DB::transaction(function () use ($session, $room): array {
            /** @var GameSession $lockedSession */
            $lockedSession = GameSession::query()
                ->whereKey($session->id)
                ->lockForUpdate()
                ->firstOrFail();

            $this->gameEngine->refreshExpiration($lockedSession);

            if ($lockedSession->status !== GameSessionStatus::ACTIVE) {
                return ['ok' => false, 'status' => 409, 'code' => 'SESSION_NOT_ACTIVE', 'message' => 'Session is not active.'];
            }

            $check = $this->ruleEngine->canEnterRoom($lockedSession, $room);
            if (! $check['allowed']) {
                return ['ok' => false, 'status' => 403, 'code' => 'ROOM_LOCKED', 'message' => $check['reason'] ?? 'Room is locked.'];
            }

            $lockedSession->current_room_id = $room->id;
            $lockedSession->save();

            SessionUnlock::query()->createOrFirst(
                [
                    'game_session_id' => $lockedSession->id,
                    'unlock_type' => 'room',
                    'target_id' => $room->id,
                ],
                ['unlocked_at' => now()],
            );

            return ['ok' => true, 'session' => $lockedSession];
        });

        if (! $result['ok']) {
            return response()->json([
                'error' => [
                    'code' => $result['code'],
                    'message' => $result['message'],
                ],
            ], $result['status']);
        }

        /** @var GameSession $updatedSession */
        $updatedSession = $result['session'];
        $updatedSession->load(['completions', 'inventoryItems', 'unlocks', 'rewardGrants']);

        return response()->json([
            'data' => (new GameSessionResource($updatedSession))->resolve(),
        ]);
    }

    private function inactiveSessionError(): JsonResponse
    {
        return response()->json([
            'error' => [
                'code' => 'SESSION_NOT_ACTIVE',
                'message' => 'Session is not active.',
            ],
        ], 409);
    }
}
