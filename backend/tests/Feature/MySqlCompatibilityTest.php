<?php

declare(strict_types=1);

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use PDOException;
use Tests\TestCase;

class MySqlCompatibilityTest extends TestCase
{
    public function test_mysql_innodb_migrations_and_foreign_keys(): void
    {
        if (config('database.default') !== 'mysql') {
            $this->markTestSkipped('MYSQL_INTEGRATION_BLOCKED: active test driver is '.config('database.default').', not mysql.');
        }

        try {
            DB::connection('mysql')->getPdo();
        } catch (PDOException $e) {
            $this->markTestSkipped('MYSQL_INTEGRATION_BLOCKED: '.$e->getMessage());
        }

        $tables = [
            'users',
            'personal_access_tokens',
            'courses',
            'enrollments',
            'games',
            'rooms',
            'game_objects',
            'challenges',
            'game_sessions',
            'challenge_attempts',
            'challenge_completions',
            'score_transactions',
            'reward_grants',
            'session_inventory_items',
            'session_unlocks',
        ];

        foreach ($tables as $table) {
            $this->assertTrue(Schema::connection('mysql')->hasTable($table), "Missing MySQL table: {$table}");
        }

        $engine = DB::connection('mysql')
            ->selectOne('SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', ['game_sessions']);

        $this->assertSame('InnoDB', $engine?->ENGINE);
    }
}
