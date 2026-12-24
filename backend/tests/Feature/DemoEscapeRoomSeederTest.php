<?php

declare(strict_types=1);

namespace Tests\Feature;

use Database\Seeders\DemoEscapeRoomSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DemoEscapeRoomSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_demo_seeder_is_idempotent_and_creates_all_five_challenge_types(): void
    {
        $this->seed(DemoEscapeRoomSeeder::class);
        $this->seed(DemoEscapeRoomSeeder::class);

        $this->assertDatabaseCount('courses', 1);
        $this->assertDatabaseCount('games', 1);
        $this->assertDatabaseCount('rooms', 2);
        $this->assertDatabaseCount('challenges', 5);
    }
}
