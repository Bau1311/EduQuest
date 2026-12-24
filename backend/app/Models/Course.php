<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\CourseStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable(['code', 'title', 'description'])]
class Course extends Model
{
    use HasFactory, SoftDeletes;

    /**
     * @var array<string, string>
     */
    protected $attributes = [
        'status' => CourseStatus::ACTIVE->value,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status' => CourseStatus::class,
        ];
    }

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function enrollments(): HasMany
    {
        return $this->hasMany(Enrollment::class);
    }

    public function games(): HasMany
    {
        return $this->hasMany(Game::class);
    }

    public function isOwnedBy(User $user): bool
    {
        return $this->teacher_id === $user->id;
    }

    public function isActive(): bool
    {
        return $this->status === CourseStatus::ACTIVE && ! $this->trashed();
    }

    public function isArchived(): bool
    {
        return $this->status === CourseStatus::ARCHIVED;
    }
}
