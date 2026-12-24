<?php

declare(strict_types=1);

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class Phase6MigrationRollbackTest extends TestCase
{
    use RefreshDatabase;

    protected function beginDatabaseTransaction(): void
    {
        // DDL statements in migration rollback tests cause implicit commits in MySQL.
    }

    public function test_phase_6_migrations_roll_back_and_reapply_cleanly(): void
    {
        $migrations = [
            require database_path('migrations/2026_12_24_140000_create_game_sessions_table.php'),
            require database_path('migrations/2026_12_24_140001_create_challenge_attempts_and_completions_tables.php'),
            require database_path('migrations/2026_12_24_140002_create_score_and_reward_tables.php'),
            require database_path('migrations/2026_12_24_140003_create_inventory_and_unlock_tables.php'),
        ];

        $tables = [
            'game_sessions',
            'challenge_attempts',
            'challenge_completions',
            'score_transactions',
            'reward_grants',
            'session_inventory_items',
            'session_unlocks',
        ];

        foreach ($tables as $table) {
            $this->assertTrue(Schema::hasTable($table));
        }

        foreach (array_reverse($migrations) as $migration) {
            $migration->down();
        }

        foreach ($tables as $table) {
            $this->assertFalse(Schema::hasTable($table));
        }

        foreach ($migrations as $migration) {
            $migration->up();
        }

        foreach ($tables as $table) {
            $this->assertTrue(Schema::hasTable($table));
        }
    }
}
