<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Enums\GameStatus;
use PHPUnit\Framework\TestCase;

class GameLifecycleTest extends TestCase
{
    public function test_valid_and_invalid_game_status_transitions(): void
    {
        $this->assertTrue(GameStatus::DRAFT->canTransitionTo(GameStatus::PUBLISHED));
        $this->assertTrue(GameStatus::DRAFT->canTransitionTo(GameStatus::ARCHIVED));
        $this->assertFalse(GameStatus::DRAFT->canTransitionTo(GameStatus::DRAFT));

        $this->assertTrue(GameStatus::PUBLISHED->canTransitionTo(GameStatus::ARCHIVED));
        $this->assertFalse(GameStatus::PUBLISHED->canTransitionTo(GameStatus::DRAFT));
        $this->assertFalse(GameStatus::PUBLISHED->canTransitionTo(GameStatus::PUBLISHED));

        $this->assertTrue(GameStatus::ARCHIVED->canTransitionTo(GameStatus::DRAFT));
        $this->assertFalse(GameStatus::ARCHIVED->canTransitionTo(GameStatus::PUBLISHED));
    }
}
