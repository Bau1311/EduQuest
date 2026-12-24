<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\GameSessionStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GameSession extends Model
{
    use HasFactory;

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'status' => GameSessionStatus::ACTIVE->value,
        'total_score' => 0,
        'total_xp' => 0,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status' => GameSessionStatus::class,
            'total_score' => 'integer',
            'total_xp' => 'integer',
            'started_at' => 'datetime',
            'expires_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function game(): BelongsTo
    {
        return $this->belongsTo(Game::class);
    }

    public function currentRoom(): BelongsTo
    {
        return $this->belongsTo(Room::class, 'current_room_id');
    }

    public function attempts(): HasMany
    {
        return $this->hasMany(ChallengeAttempt::class);
    }

    public function completions(): HasMany
    {
        return $this->hasMany(ChallengeCompletion::class);
    }

    public function scoreTransactions(): HasMany
    {
        return $this->hasMany(ScoreTransaction::class);
    }

    public function rewardGrants(): HasMany
    {
        return $this->hasMany(RewardGrant::class);
    }

    public function inventoryItems(): HasMany
    {
        return $this->hasMany(SessionInventoryItem::class);
    }

    public function unlocks(): HasMany
    {
        return $this->hasMany(SessionUnlock::class);
    }

    public function isOwnedBy(User $user): bool
    {
        return $this->user_id === $user->id;
    }

    public function isActive(): bool
    {
        return $this->status === GameSessionStatus::ACTIVE && $this->expires_at->isFuture();
    }
}
