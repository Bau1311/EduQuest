<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\GameSession;
use App\Models\User;

class GameSessionPolicy
{
    public function view(User $user, GameSession $session): bool
    {
        return $session->isOwnedBy($user);
    }

    public function operate(User $user, GameSession $session): bool
    {
        return $session->isOwnedBy($user);
    }
}
