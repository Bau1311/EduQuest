<?php

declare(strict_types=1);

namespace App\Engines;

use App\Enums\GameObjectType;
use App\Enums\GameSessionStatus;
use App\Models\GameObject;
use App\Models\GameSession;
use App\Models\SessionInventoryItem;
use App\Models\SessionUnlock;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

class InventoryEngine
{
    public function __construct(
        private readonly GameEngine $gameEngine,
        private readonly RuleEngine $ruleEngine,
    ) {}

    public function isCollectible(GameObject $object): bool
    {
        if ($object->type === GameObjectType::KEY) {
            return true;
        }

        return ($object->config['collectible'] ?? false) === true;
    }

    /**
     * @return array{item: SessionInventoryItem, newly_collected: bool}
     */
    public function collect(GameSession $session, GameObject $object): array
    {
        return DB::transaction(function () use ($session, $object): array {
            /** @var SessionInventoryItem|null $existing */
            $existing = SessionInventoryItem::query()
                ->where('game_session_id', $session->id)
                ->where('game_object_id', $object->id)
                ->lockForUpdate()
                ->first();

            if ($existing !== null) {
                return ['item' => $existing, 'newly_collected' => false];
            }

            $item = new SessionInventoryItem;
            $item->game_session_id = $session->id;
            $item->game_object_id = $object->id;
            $item->item_key = is_string($object->config['item_key'] ?? null)
                ? $object->config['item_key']
                : 'obj_'.$object->id;
            $item->name = $object->name;
            $item->quantity = 1;
            $item->is_consumed = false;
            $item->acquired_at = now();
            try {
                $item->save();
            } catch (UniqueConstraintViolationException) {
                $existingItem = SessionInventoryItem::query()
                    ->where('game_session_id', $session->id)
                    ->where('game_object_id', $object->id)
                    ->firstOrFail();

                return ['item' => $existingItem, 'newly_collected' => false];
            }

            return ['item' => $item, 'newly_collected' => true];
        });
    }

    /**
     * @return array{
     *   ok: bool,
     *   status?: int,
     *   code?: string,
     *   message?: string,
     *   item?: SessionInventoryItem,
     *   unlocked_object?: bool
     * }
     */
    public function useItem(
        GameSession $session,
        SessionInventoryItem $item,
        ?GameObject $targetObject = null,
    ): array {
        return DB::transaction(function () use ($session, $item, $targetObject): array {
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

            /** @var SessionInventoryItem|null $lockedItem */
            $lockedItem = SessionInventoryItem::query()
                ->whereKey($item->id)
                ->lockForUpdate()
                ->first();

            if ($lockedItem === null || $lockedItem->game_session_id !== $lockedSession->id) {
                return [
                    'ok' => false,
                    'status' => 404,
                    'code' => 'ITEM_NOT_FOUND',
                    'message' => 'Inventory item does not belong to this session.',
                ];
            }

            if ($lockedItem->is_consumed) {
                return [
                    'ok' => false,
                    'status' => 409,
                    'code' => 'ITEM_ALREADY_CONSUMED',
                    'message' => 'This inventory item has already been consumed.',
                ];
            }

            $unlockedObject = false;

            if ($targetObject !== null) {
                $targetObject->loadMissing('room');

                if ($targetObject->room === null || $targetObject->room->game_id !== $lockedSession->game_id) {
                    return [
                        'ok' => false,
                        'status' => 404,
                        'code' => 'OBJECT_NOT_FOUND',
                        'message' => 'Target object not found in this game.',
                    ];
                }

                if ($lockedSession->current_room_id === null || $targetObject->room_id !== $lockedSession->current_room_id) {
                    return [
                        'ok' => false,
                        'status' => 403,
                        'code' => 'OBJECT_NOT_IN_CURRENT_ROOM',
                        'message' => 'You can only use items on objects in your current room.',
                    ];
                }

                $alreadyUnlocked = SessionUnlock::query()
                    ->where('game_session_id', $lockedSession->id)
                    ->where('unlock_type', 'object')
                    ->where('target_id', $targetObject->id)
                    ->exists();

                if ($alreadyUnlocked) {
                    return [
                        'ok' => false,
                        'status' => 409,
                        'code' => 'OBJECT_ALREADY_UNLOCKED',
                        'message' => 'Target object is already unlocked.',
                    ];
                }

                $unlockCheck = $this->ruleEngine->evaluateObjectUnlockWithItem($lockedSession, $targetObject, $lockedItem);
                if (! $unlockCheck['allowed']) {
                    return [
                        'ok' => false,
                        'status' => 403,
                        'code' => 'UNLOCK_REQUIREMENT_NOT_MET',
                        'message' => $unlockCheck['reason'] ?? 'Cannot use this item on the target object.',
                    ];
                }

                $consume = (bool) ($targetObject->config['consumes_item'] ?? false);
                if ($consume) {
                    $lockedItem->is_consumed = true;
                    $lockedItem->save();
                }

                SessionUnlock::query()->createOrFirst(
                    [
                        'game_session_id' => $lockedSession->id,
                        'unlock_type' => 'object',
                        'target_id' => $targetObject->id,
                    ],
                    ['unlocked_at' => now()],
                );
                $unlockedObject = true;
            }

            return [
                'ok' => true,
                'item' => $lockedItem,
                'unlocked_object' => $unlockedObject,
            ];
        });
    }
}
