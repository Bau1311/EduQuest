<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\ChallengeStatus;
use App\Enums\ChallengeType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable(['game_object_id', 'type', 'title', 'description', 'public_config', 'secret_config', 'sort_order', 'status'])]
class Challenge extends Model
{
    use HasFactory, SoftDeletes;

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'sort_order' => 1,
        'status' => ChallengeStatus::ACTIVE->value,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'type' => ChallengeType::class,
            'public_config' => 'array',
            'secret_config' => 'array',
            'sort_order' => 'integer',
            'status' => ChallengeStatus::class,
        ];
    }

    public function room(): BelongsTo
    {
        return $this->belongsTo(Room::class);
    }

    public function gameObject(): BelongsTo
    {
        return $this->belongsTo(GameObject::class);
    }

    public function isOwnedBy(User $user): bool
    {
        return $this->room !== null && $this->room->isOwnedBy($user);
    }
}
