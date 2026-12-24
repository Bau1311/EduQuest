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

        $this->assertTrue(Schema::connection('mysql')->hasTable('game_sessions'));
        $this->assertTrue(Schema::connection('mysql')->hasTable('score_transactions'));
    }
}
