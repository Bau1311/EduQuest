<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Game;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Game
 */
class GameResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $assignedIds = $this->assignedCourses()->pluck('courses.id')->all();
        if ($assignedIds === []) {
            $assignedIds = [$this->course_id];
        }

        return [
            'id' => $this->id,
            'course_id' => $this->course_id,
            'assigned_course_ids' => $assignedIds,
            'title' => $this->title,
            'description' => $this->description,
            'status' => $this->status->value,
            'version' => $this->version,
            'published_at' => $this->published_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
