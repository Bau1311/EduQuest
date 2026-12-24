<?php

declare(strict_types=1);

namespace App\Policies;

use App\Enums\CourseStatus;
use App\Enums\EnrollmentStatus;
use App\Enums\UserRole;
use App\Models\Course;
use App\Models\User;

class CoursePolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Course $course): bool
    {
        if ($user->hasRole(UserRole::ADMIN)) {
            return true;
        }

        if ($user->hasRole(UserRole::TEACHER)) {
            return $course->isOwnedBy($user);
        }

        return $course->status === CourseStatus::ACTIVE
            && $course->enrollments()
                ->where('student_id', $user->id)
                ->where('status', EnrollmentStatus::ACTIVE->value)
                ->exists();
    }

    public function create(User $user): bool
    {
        return $user->hasAnyRole([UserRole::TEACHER, UserRole::ADMIN]);
    }

    public function update(User $user, Course $course): bool
    {
        return $user->hasRole(UserRole::ADMIN) || $course->isOwnedBy($user);
    }

    public function archive(User $user, Course $course): bool
    {
        return $user->hasRole(UserRole::ADMIN) || $course->isOwnedBy($user);
    }

    public function manageEnrollments(User $user, Course $course): bool
    {
        return $user->hasRole(UserRole::ADMIN) || $course->isOwnedBy($user);
    }
}
