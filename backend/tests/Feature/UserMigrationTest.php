<?php

declare(strict_types=1);

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class UserMigrationTest extends TestCase
{
    use RefreshDatabase;

    protected function beginDatabaseTransaction(): void
    {
        // DDL statements in migration rollback tests cause implicit commits in MySQL.
    }

    public function test_users_table_has_phase_2_columns(): void
    {
        $this->assertTrue(Schema::hasColumns('users', [
            'id',
            'name',
            'email',
            'password',
            'role',
            'status',
            'last_login_at',
            'deleted_at',
        ]));
    }

    public function test_phase_2_user_migration_rolls_back_cleanly(): void
    {
        $migration = require database_path('migrations/2026_12_24_100000_add_role_and_status_to_users_table.php');

        $migration->down();

        $this->assertFalse(Schema::hasColumn('users', 'role'));
        $this->assertFalse(Schema::hasColumn('users', 'status'));
        $this->assertFalse(Schema::hasColumn('users', 'last_login_at'));
        $this->assertFalse(Schema::hasColumn('users', 'deleted_at'));

        $migration->up();

        $this->assertTrue(Schema::hasColumns('users', ['role', 'status', 'last_login_at', 'deleted_at']));
    }
}
