<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\CourseStatus;
use App\Enums\GameSessionStatus;
use App\Enums\GameStatus;
use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\Course;
use App\Models\Game;
use App\Models\GameSession;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class GameResultsAndClassEnrollmentTest extends TestCase
{
    use RefreshDatabase;

    public function test_teacher_can_view_game_student_results_and_enroll_outside_student_by_email(): void
    {
        $teacher = User::factory()->create([
            'role' => UserRole::TEACHER,
            'status' => UserStatus::ACTIVE,
        ]);
        $student = User::factory()->create([
            'name' => 'Nguyen Van B',
            'email' => 'sv.ngoai@eduquest.test',
            'role' => UserRole::STUDENT,
            'status' => UserStatus::ACTIVE,
        ]);
        $course = new Course([
            'code' => 'CLASS-TEST',
            'title' => 'Lớp Test',
            'status' => CourseStatus::ACTIVE,
        ]);
        $course->teacher_id = $teacher->id;
        $course->save();

        $game = new Game([
            'title' => 'Game Test',
        ]);
        $game->course_id = $course->id;
        $game->status = GameStatus::PUBLISHED;
        $game->version = 1;
        $game->save();
        $session = new GameSession;
        $session->game_id = $game->id;
        $session->user_id = $student->id;
        $session->status = GameSessionStatus::COMPLETED;
        $session->total_score = 150;
        $session->total_xp = 75;
        $session->started_at = now()->subMinutes(5);
        $session->completed_at = now();
        $session->expires_at = now()->addHour();
        $session->save();

        $this->actingAs($student)
            ->getJson("/api/v1/games/{$game->id}/results")
            ->assertStatus(403);

        $this->actingAs($teacher)
            ->getJson("/api/v1/games/{$game->id}/results")
            ->assertOk()
            ->assertJsonPath('data.0.student_name', 'Nguyen Van B')
            ->assertJsonPath('data.0.student_email', 'sv.ngoai@eduquest.test')
            ->assertJsonPath('data.0.total_score', 150)
            ->assertJsonPath('data.0.total_xp', 75);

        $this->actingAs($teacher)
            ->postJson("/api/v1/courses/{$course->id}/enrollments", [
                'student_email' => 'sv.ngoai@eduquest.test',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.student_name', 'Nguyen Van B')
            ->assertJsonPath('data.student_email', 'sv.ngoai@eduquest.test');
    }

    public function test_teacher_can_assign_multiple_classes_to_draft_game_before_publish(): void
    {
        $teacher = User::factory()->create([
            'role' => UserRole::TEACHER,
            'status' => UserStatus::ACTIVE,
        ]);
        $studentClass2 = User::factory()->create([
            'name' => 'Student Class 2',
            'email' => 'sv.lop2@eduquest.test',
            'role' => UserRole::STUDENT,
            'status' => UserStatus::ACTIVE,
        ]);

        $course1 = new Course(['code' => 'L1', 'title' => 'Lớp 1', 'status' => CourseStatus::ACTIVE]);
        $course1->teacher_id = $teacher->id;
        $course1->save();

        $course2 = new Course(['code' => 'L2', 'title' => 'Lớp 2', 'status' => CourseStatus::ACTIVE]);
        $course2->teacher_id = $teacher->id;
        $course2->save();

        $enrollment = new \App\Models\Enrollment;
        $enrollment->course_id = $course2->id;
        $enrollment->student_id = $studentClass2->id;
        $enrollment->status = \App\Enums\EnrollmentStatus::ACTIVE;
        $enrollment->enrolled_at = now();
        $enrollment->save();

        $game = new Game(['title' => 'Multi-Class Game']);
        $game->course_id = $course1->id;
        $game->status = GameStatus::DRAFT;
        $game->version = 1;
        $game->save();

        $this->actingAs($teacher)
            ->postJson("/api/v1/games/{$game->id}/participants", [
                'course_ids' => [$course1->id, $course2->id],
            ])
            ->assertOk()
            ->assertJsonPath('data.assigned_course_ids', [$course1->id, $course2->id]);

        $this->actingAs($teacher)
            ->postJson("/api/v1/games/{$game->id}/publish")
            ->assertOk();

        // Student in Class 2 can now see the published game
        $this->actingAs($studentClass2)
            ->getJson('/api/v1/games')
            ->assertOk()
            ->assertJsonFragment(['id' => $game->id]);

        // Unpublish temporarily resets sessions and returns game to draft for editing
        $session = new GameSession;
        $session->game_id = $game->id;
        $session->user_id = $studentClass2->id;
        $session->status = GameSessionStatus::COMPLETED;
        $session->total_score = 120;
        $session->total_xp = 60;
        $session->started_at = now()->subMinute();
        $session->completed_at = now();
        $session->expires_at = now()->addHour();
        $session->save();

        DB::table('score_transactions')->insert([
            'game_session_id' => $session->id,
            'reference_key' => 'test-ref-1',
            'score_delta' => 120,
            'xp_delta' => 60,
            'reason' => 'challenge_completed',
            'policy_version' => 'v1',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('reward_grants')->insert([
            'game_session_id' => $session->id,
            'reward_code' => 'first-clear',
            'title' => 'First Clear',
            'granted_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('session_unlocks')->insert([
            'game_session_id' => $session->id,
            'unlock_type' => 'room',
            'target_id' => 1,
            'unlocked_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->actingAs($teacher)
            ->postJson("/api/v1/games/{$game->id}/unpublish")
            ->assertOk()
            ->assertJsonPath('data.status', 'draft');

        $this->assertDatabaseCount('game_sessions', 0);
        $this->assertDatabaseCount('score_transactions', 0);
        $this->assertDatabaseCount('reward_grants', 0);
        $this->assertDatabaseCount('session_unlocks', 0);
    }
}
