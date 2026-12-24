<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\GameObject;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin GameObject
 */
class GameObjectResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'room_id' => $this->room_id,
            'type' => $this->type->value,
            'name' => $this->name,
            'x' => $this->x,
            'y' => $this->y,
            'sort_order' => $this->sort_order,
            'config' => $this->config,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
