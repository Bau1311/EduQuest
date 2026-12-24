<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable(['name', 'description', 'sort_order', 'layout'])]
class Room extends Model
{
    use HasFactory, SoftDeletes;

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'sort_order' => 1,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
            'layout' => 'array',
        ];
    }

    public function game(): BelongsTo
    {
        return $this->belongsTo(Game::class);
    }

    public function gameObjects(): HasMany
    {
        return $this->hasMany(GameObject::class)->orderBy('sort_order');
    }

    public function challenges(): HasMany
    {
        return $this->hasMany(Challenge::class)->orderBy('sort_order');
    }

    public function isOwnedBy(User $user): bool
    {
        return $this->game !== null && $this->game->isOwnedBy($user);
    }
}
