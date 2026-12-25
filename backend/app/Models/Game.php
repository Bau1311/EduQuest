<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\GameStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable(['title', 'description'])]
class Game extends Model
{
    use HasFactory, SoftDeletes;

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'status' => GameStatus::DRAFT->value,
        'version' => 1,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status' => GameStatus::class,
            'version' => 'integer',
            'published_at' => 'datetime',
        ];
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function assignedCourses(): BelongsToMany
    {
        return $this->belongsToMany(Course::class, 'game_courses')->withTimestamps();
    }

    public function rooms(): HasMany
    {
        return $this->hasMany(Room::class)->orderBy('sort_order');
    }

    public function isOwnedBy(User $user): bool
    {
        return $this->course !== null && $this->course->isOwnedBy($user);
    }

    public function isDraft(): bool
    {
        return $this->status === GameStatus::DRAFT;
    }

    public function isPublished(): bool
    {
        return $this->status === GameStatus::PUBLISHED;
    }

    public function isArchived(): bool
    {
        return $this->status === GameStatus::ARCHIVED;
    }

    public function canTransitionTo(GameStatus $target): bool
    {
        return $this->status->canTransitionTo($target);
    }
}
