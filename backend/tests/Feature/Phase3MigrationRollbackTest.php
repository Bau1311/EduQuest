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
        $phase3Migrations = [
            require database_path('migrations/2026_12_24_110000_create_courses_table.php'),
            require database_path('migrations/2026_12_24_110001_create_enrollments_table.php'),
            require database_path('migrations/2026_12_24_120000_create_games_table.php'),
            require database_path('migrations/2026_12_24_130000_create_rooms_table.php'),
            require database_path('migrations/2026_12_24_130001_create_game_objects_table.php'),
            require database_path('migrations/2026_12_24_130002_create_challenges_table.php'),
        ];

        $phase6Migrations = [
            require database_path('migrations/2026_12_24_140000_create_game_sessions_table.php'),
            require database_path('migrations/2026_12_24_140001_create_challenge_attempts_and_completions_tables.php'),
            require database_path('migrations/2026_12_24_140002_create_score_and_reward_tables.php'),
            require database_path('migrations/2026_12_24_140003_create_inventory_and_unlock_tables.php'),
            require database_path('migrations/2026_12_25_000001_create_game_courses_table.php'),
        ];

        $tables = ['courses', 'enrollments', 'games', 'rooms', 'game_objects', 'challenges'];
        foreach ($tables as $table) {
            $this->assertTrue(Schema::hasTable($table));
        }

        // Rollback Phase 6 dependents first, then Phase 3 in reverse dependency order
        foreach (array_reverse($phase6Migrations) as $migration) {
            $migration->down();
        }
        foreach (array_reverse($phase3Migrations) as $migration) {
            $migration->down();
        }

        foreach ($tables as $table) {
            $this->assertFalse(Schema::hasTable($table));
        }

        // Re-apply in forward dependency order
        foreach ($phase3Migrations as $migration) {
            $migration->up();
        }
        foreach ($phase6Migrations as $migration) {
            $migration->up();
        }

        foreach ($tables as $table) {
            $this->assertTrue(Schema::hasTable($table));
        }
    }
}
