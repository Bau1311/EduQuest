<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\GameSession;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin GameSession
 */
class GameSessionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'game_id' => $this->game_id,
            'current_room_id' => $this->current_room_id,
            'status' => $this->status->value,
            'total_score' => $this->total_score,
            'total_xp' => $this->total_xp,
            'started_at' => $this->started_at?->toIso8601String(),
            'expires_at' => $this->expires_at?->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'completed_challenge_ids' => $this->whenLoaded(
                'completions',
                fn () => $this->completions->pluck('challenge_id')->values()->all(),
                [],
            ),
            'inventory_items' => $this->whenLoaded(
                'inventoryItems',
                fn () => $this->inventoryItems->map(fn ($item) => [
                    'id' => $item->id,
                    'game_object_id' => $item->game_object_id,
                    'item_key' => $item->item_key,
                    'name' => $item->name,
                    'quantity' => $item->quantity,
                    'is_consumed' => $item->is_consumed,
                ])->values()->all(),
                [],
            ),
            'unlocks' => $this->whenLoaded(
                'unlocks',
                fn () => $this->unlocks->map(fn ($u) => [
                    'unlock_type' => $u->unlock_type,
                    'target_id' => $u->target_id,
                ])->values()->all(),
                [],
            ),
            'rewards' => $this->whenLoaded(
                'rewardGrants',
                fn () => $this->rewardGrants->map(fn ($r) => [
                    'reward_code' => $r->reward_code,
                    'title' => $r->title,
                    'granted_at' => $r->granted_at?->toIso8601String(),
                ])->values()->all(),
                [],
            ),
        ];
    }
}
