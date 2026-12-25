<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\GameSessionStatus;
use App\Enums\GameStatus;
use App\Enums\UserRole;
use App\Models\Course;
use App\Models\Game;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use RuntimeException;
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

    public function test_active_session_uniqueness_migration_aborts_without_mutating_duplicates(): void
    {
        $migration = require database_path('migrations/2026_12_24_150000_add_active_session_uniqueness_to_game_sessions_table.php');
        $migration->down();

        $teacher = User::factory()->create(['role' => UserRole::TEACHER]);
        $student = User::factory()->create(['role' => UserRole::STUDENT]);

        $course = new Course(['code' => 'MIG_'.uniqid(), 'title' => 'Migration Course']);
        $course->teacher_id = $teacher->id;
        $course->save();

        $game = new Game(['title' => 'Migration Game']);
        $game->course_id = $course->id;
        $game->status = GameStatus::PUBLISHED;
        $game->published_at = now();
        $game->save();

        $id1 = DB::table('game_sessions')->insertGetId([
            'user_id' => $student->id,
            'game_id' => $game->id,
            'status' => GameSessionStatus::ACTIVE->value,
            'total_score' => 0,
            'total_xp' => 0,
            'started_at' => now()->subMinutes(10),
            'expires_at' => now()->addHour(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $id2 = DB::table('game_sessions')->insertGetId([
            'user_id' => $student->id,
            'game_id' => $game->id,
            'status' => GameSessionStatus::ACTIVE->value,
            'total_score' => 0,
            'total_xp' => 0,
            'started_at' => now(),
            'expires_at' => now()->addHour(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        try {
            $migration->up();
            $this->fail('Expected RuntimeException when duplicate active sessions exist.');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString("user_id={$student->id}", $e->getMessage());
            $this->assertStringContainsString("game_id={$game->id}", $e->getMessage());
        } finally {
            // Verify existing rows were NOT mutated
            $this->assertDatabaseHas('game_sessions', [
                'id' => $id1,
                'status' => GameSessionStatus::ACTIVE->value,
            ]);
            $this->assertDatabaseHas('game_sessions', [
                'id' => $id2,
                'status' => GameSessionStatus::ACTIVE->value,
            ]);
            $this->assertFalse(Schema::hasColumn('game_sessions', 'active_lock'));

            // Clean up duplicate before re-applying migration so DB stays consistent
            DB::table('game_sessions')->where('id', $id1)->delete();
            $migration->up();
        }
    }
}
