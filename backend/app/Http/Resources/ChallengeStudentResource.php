<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Challenge;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Student-facing Challenge resource. Explicitly excludes secret_config.
 *
 * @mixin Challenge
 */
class ChallengeStudentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'room_id' => $this->room_id,
            'game_object_id' => $this->game_object_id,
            'type' => $this->type->value,
            'title' => $this->title,
            'description' => $this->description,
            'public_config' => $this->public_config,
            'sort_order' => $this->sort_order,
            'status' => $this->status->value,
        ];
    }
}
