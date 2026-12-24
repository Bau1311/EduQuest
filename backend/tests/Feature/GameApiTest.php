<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\EnrollmentStatus;
use App\Enums\GameStatus;
use App\Enums\UserRole;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Game;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GameApiTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(UserRole $role): array
    {
        $user = User::factory()->create();
        $user->role = $role;
        $user->save();

        $token = $user->createToken('teacher-builder', ['*'], now()->addMinutes(480))->plainTextToken;

        return [$user, $token];
    }

    private function makeCourse(User $teacher, string $code = 'CS201'): Course
    {
        $course = new Course(['code' => $code, 'title' => 'Escape Course']);
        $course->teacher_id = $teacher->id;
        $course->save();

        return $course;
    }

    private function enroll(Course $course, User $student, EnrollmentStatus $status = EnrollmentStatus::ACTIVE): void
    {
        $enrollment = new Enrollment;
        $enrollment->course_id = $course->id;
        $enrollment->student_id = $student->id;
        $enrollment->status = $status;
        $enrollment->enrolled_at = now();
        $enrollment->save();
    }

    public function test_teacher_creates_updates_publishes_and_archives_own_game(): void
    {
        [$teacher, $token] = $this->makeUser(UserRole::TEACHER);
        $course = $this->makeCourse($teacher);

        $createRes = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/courses/'.$course->id.'/games', [
                'title' => 'The Locked Lab',
                'description' => 'Find the key.',
            ]);

        $createRes->assertStatus(201)
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.version', 1)
            ->assertJsonPath('data.published_at', null);

        $gameId = $createRes->json('data.id');

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->patchJson('/api/v1/games/'.$gameId, ['title' => 'The Locked Lab v1'])
            ->assertStatus(200)
            ->assertJsonPath('data.title', 'The Locked Lab v1');

        // Publish
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$gameId.'/publish')
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'published');

        // Published game cannot be edited directly via generic update
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->patchJson('/api/v1/games/'.$gameId, ['title' => 'Mutated Live'])
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'GAME_NOT_EDITABLE');

        // Invalid transition: published -> publish again
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$gameId.'/publish')
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'INVALID_STATUS_TRANSITION');

        // Archive
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$gameId.'/archive')
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'archived');
    }

    public function test_teacher_cannot_create_modify_or_publish_another_teachers_game(): void
    {
        [$teacherA] = $this->makeUser(UserRole::TEACHER);
        [, $tokenB] = $this->makeUser(UserRole::TEACHER);
        $courseA = $this->makeCourse($teacherA, 'CS202');

        $game = new Game(['title' => 'Owner Game']);
        $game->course_id = $courseA->id;
        $game->save();

        $this->withHeader('Authorization', 'Bearer '.$tokenB)
            ->postJson('/api/v1/courses/'.$courseA->id.'/games', ['title' => 'Intruder'])
            ->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$tokenB)
            ->patchJson('/api/v1/games/'.$game->id, ['title' => 'Hacked'])
            ->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$tokenB)
            ->postJson('/api/v1/games/'.$game->id.'/publish')
            ->assertStatus(403);
    }

    public function test_student_visibility_rules_for_draft_published_archived_and_unenrolled(): void
    {
        [$teacher] = $this->makeUser(UserRole::TEACHER);
        [$enrolledStudent, $enrolledToken] = $this->makeUser(UserRole::STUDENT);
        [, $unenrolledToken] = $this->makeUser(UserRole::STUDENT);

        $course = $this->makeCourse($teacher, 'CS203');
        $this->enroll($course, $enrolledStudent);

        $draft = new Game(['title' => 'Draft Room']);
        $draft->course_id = $course->id;
        $draft->save();

        $published = new Game(['title' => 'Published Room']);
        $published->course_id = $course->id;
        $published->status = GameStatus::PUBLISHED;
        $published->published_at = now();
        $published->save();

        $archived = new Game(['title' => 'Archived Room']);
        $archived->course_id = $course->id;
        $archived->status = GameStatus::ARCHIVED;
        $archived->save();

        // Enrolled student sees only published game
        $this->withHeader('Authorization', 'Bearer '.$enrolledToken)
            ->getJson('/api/v1/courses/'.$course->id.'/games')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $published->id);

        $this->withHeader('Authorization', 'Bearer '.$enrolledToken)
            ->getJson('/api/v1/games/'.$draft->id)
            ->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$enrolledToken)
            ->getJson('/api/v1/games/'.$archived->id)
            ->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$enrolledToken)
            ->getJson('/api/v1/games/'.$published->id)
            ->assertStatus(200);

        // Student cannot create or modify games
        $this->withHeader('Authorization', 'Bearer '.$enrolledToken)
            ->postJson('/api/v1/courses/'.$course->id.'/games', ['title' => 'Hacked'])
            ->assertStatus(403);

        // Unenrolled student cannot view published game
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$unenrolledToken)
            ->getJson('/api/v1/games/'.$published->id)
            ->assertStatus(403);
    }

    public function test_admin_can_publish_and_client_cannot_spoof_lifecycle_fields(): void
    {
        [$teacher] = $this->makeUser(UserRole::TEACHER);
        [, $adminToken] = $this->makeUser(UserRole::ADMIN);
        $course = $this->makeCourse($teacher, 'CS204');

        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/courses/'.$course->id.'/games', [
                'title' => 'Spoof Attempt',
                'status' => 'published',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);

        $res = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/courses/'.$course->id.'/games', [
                'title' => 'Admin Managed Game',
            ])
            ->assertStatus(201);

        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/games/'.$res->json('data.id').'/publish')
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'published');
    }
}
