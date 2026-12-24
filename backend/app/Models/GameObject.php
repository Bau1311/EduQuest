<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\GameObjectType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable(['type', 'name', 'x', 'y', 'sort_order', 'config'])]
class GameObject extends Model
{
    use HasFactory, SoftDeletes;

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'x' => 0,
        'y' => 0,
        'sort_order' => 1,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'type' => GameObjectType::class,
            'x' => 'integer',
            'y' => 'integer',
            'sort_order' => 'integer',
            'config' => 'array',
        ];
    }

    public function room(): BelongsTo
    {
        return $this->belongsTo(Room::class);
    }

    public function challenges(): HasMany
    {
        return $this->hasMany(Challenge::class)->orderBy('sort_order');
    }

    public function isOwnedBy(User $user): bool
    {
        return $this->room !== null && $this->room->isOwnedBy($user);
    }
}
