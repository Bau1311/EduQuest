<?php

declare(strict_types=1);

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\User;

class UserPolicy
{
    public function viewAny(User $actor): bool
    {
        return $actor->hasRole(UserRole::ADMIN);
    }

    public function view(User $actor, User $target): bool
    {
        return $actor->id === $target->id || $actor->hasRole(UserRole::ADMIN);
    }

    public function create(User $actor): bool
    {
        return $actor->hasRole(UserRole::ADMIN);
    }

    public function updateRole(User $actor, User $target): bool
    {
        return $actor->hasRole(UserRole::ADMIN) && $actor->id !== $target->id;
    }

    public function updateStatus(User $actor, User $target): bool
    {
        return $actor->hasRole(UserRole::ADMIN) && $actor->id !== $target->id;
    }
}
