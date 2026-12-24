<?php

declare(strict_types=1);

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class Phase10MigrationRollbackTest extends TestCase
{
    use RefreshDatabase;

    protected function beginDatabaseTransaction(): void
    {
        // DDL statements in migration rollback tests cause implicit commits in MySQL.
    }

    public function test_active_session_uniqueness_migration_rolls_back_and_reapplies_cleanly(): void
    {
        $migration = require database_path('migrations/2026_12_24_150000_add_active_session_uniqueness_to_game_sessions_table.php');

        $this->assertTrue(Schema::hasColumn('game_sessions', 'active_lock'));

        $migration->down();
        $this->assertFalse(Schema::hasColumn('game_sessions', 'active_lock'));

        $migration->up();
        $this->assertTrue(Schema::hasColumn('game_sessions', 'active_lock'));
    }
}
