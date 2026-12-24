<?php

declare(strict_types=1);

namespace App\Engines;

use App\Enums\GameObjectType;
use App\Models\GameObject;
use App\Models\GameSession;
use App\Models\SessionInventoryItem;
use App\Models\SessionUnlock;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

class InventoryEngine
{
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
     * @return array{item: SessionInventoryItem, unlocked_object: bool}
     */
    public function useItem(
        GameSession $session,
        SessionInventoryItem $item,
        ?GameObject $targetObject = null,
    ): array {
        return DB::transaction(function () use ($session, $item, $targetObject): array {
            /** @var SessionInventoryItem $lockedItem */
            $lockedItem = SessionInventoryItem::query()
                ->whereKey($item->id)
                ->lockForUpdate()
                ->firstOrFail();

            $unlockedObject = false;

            if ($targetObject !== null) {
                $consume = (bool) ($targetObject->config['consumes_item'] ?? false);
                if ($consume) {
                    $lockedItem->is_consumed = true;
                    $lockedItem->save();
                }

                SessionUnlock::query()->firstOrCreate(
                    [
                        'game_session_id' => $session->id,
                        'unlock_type' => 'object',
                        'target_id' => $targetObject->id,
                    ],
                    ['unlocked_at' => now()],
                );
                $unlockedObject = true;
            }

            return [
                'item' => $lockedItem,
                'unlocked_object' => $unlockedObject,
            ];
        });
    }
}
