<?php

declare(strict_types=1);

namespace App\Policies;

use App\Enums\CourseStatus;
use App\Enums\EnrollmentStatus;
use App\Enums\UserRole;
use App\Models\Course;
use App\Models\Game;
use App\Models\User;

class GamePolicy
{
    public function view(User $user, Game $game): bool
    {
        if ($user->hasRole(UserRole::ADMIN)) {
            return true;
        }

        if ($user->hasRole(UserRole::TEACHER)) {
            return $game->isOwnedBy($user);
        }

        if (! $game->isPublished()) {
            return false;
        }

        $enrolledInPrimary = $game->course !== null
            && $game->course->isActive()
            && $game->course->enrollments()
                ->where('student_id', $user->id)
                ->where('status', EnrollmentStatus::ACTIVE->value)
                ->exists();

        if ($enrolledInPrimary) {
            return true;
        }

        return $game->assignedCourses()
            ->where('status', CourseStatus::ACTIVE->value)
            ->whereHas('enrollments', function ($eq) use ($user): void {
                $eq->where('student_id', $user->id)
                    ->where('status', EnrollmentStatus::ACTIVE->value);
            })
            ->exists();
    }

    public function createInCourse(User $user, Course $course): bool
    {
        return $user->hasRole(UserRole::ADMIN) || $course->isOwnedBy($user);
    }

    public function update(User $user, Game $game): bool
    {
        return $user->hasRole(UserRole::ADMIN) || $game->isOwnedBy($user);
    }

    public function publish(User $user, Game $game): bool
    {
        return $user->hasRole(UserRole::ADMIN) || $game->isOwnedBy($user);
    }

    public function archive(User $user, Game $game): bool
    {
        return $user->hasRole(UserRole::ADMIN) || $game->isOwnedBy($user);
    }
}
