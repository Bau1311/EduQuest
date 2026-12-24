<?php

declare(strict_types=1);

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class Phase3MigrationRollbackTest extends TestCase
{
    use RefreshDatabase;

    protected function beginDatabaseTransaction(): void
    {
        // DDL statements in migration rollback tests cause implicit commits in MySQL.
    }

    public function test_all_phase_3_migrations_exist_and_roll_back_cleanly(): void
    {
        $migrations = [
            require database_path('migrations/2026_12_24_110000_create_courses_table.php'),
            require database_path('migrations/2026_12_24_110001_create_enrollments_table.php'),
            require database_path('migrations/2026_12_24_120000_create_games_table.php'),
            require database_path('migrations/2026_12_24_130000_create_rooms_table.php'),
            require database_path('migrations/2026_12_24_130001_create_game_objects_table.php'),
            require database_path('migrations/2026_12_24_130002_create_challenges_table.php'),
        ];

        $tables = ['courses', 'enrollments', 'games', 'rooms', 'game_objects', 'challenges'];
        foreach ($tables as $table) {
            $this->assertTrue(Schema::hasTable($table));
        }

        // Rollback in reverse dependency order
        foreach (array_reverse($migrations) as $migration) {
            $migration->down();
        }

        foreach ($tables as $table) {
            $this->assertFalse(Schema::hasTable($table));
        }

        // Re-apply in forward dependency order
        foreach ($migrations as $migration) {
            $migration->up();
        }

        foreach ($tables as $table) {
            $this->assertTrue(Schema::hasTable($table));
        }
    }
}
