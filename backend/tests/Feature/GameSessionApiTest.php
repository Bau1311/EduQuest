<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\EnrollmentStatus;
use App\Enums\GameSessionStatus;
use App\Enums\GameStatus;
use App\Enums\UserRole;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Game;
use App\Models\Room;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GameSessionApiTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(UserRole $role): array
    {
        $user = User::factory()->create();
        $user->role = $role;
        $user->save();

        $token = $user->createToken('game-client', ['*'], now()->addMinutes(480))->plainTextToken;

        return [$user, $token];
    }

    private function makePublishedGame(User $teacher, User $student, bool $enroll = true): Game
    {
        $course = new Course(['code' => 'P6_'.uniqid(), 'title' => 'Phase 6 Course']);
        $course->teacher_id = $teacher->id;
        $course->save();

        if ($enroll) {
            $enrollment = new Enrollment;
            $enrollment->course_id = $course->id;
            $enrollment->student_id = $student->id;
            $enrollment->status = EnrollmentStatus::ACTIVE;
            $enrollment->enrolled_at = now();
            $enrollment->save();
        }

        $game = new Game(['title' => 'Authoritative Escape']);
        $game->course_id = $course->id;
        $game->status = GameStatus::PUBLISHED;
        $game->published_at = now();
        $game->save();

        $room = new Room(['name' => 'Start Room', 'sort_order' => 1]);
        $room->game_id = $game->id;
        $room->save();

        return $game;
    }

    public function test_enrolled_student_starts_and_resumes_active_session(): void
    {
        [$teacher] = $this->makeUser(UserRole::TEACHER);
        [$student, $token] = $this->makeUser(UserRole::STUDENT);
        $game = $this->makePublishedGame($teacher, $student, true);

        $first = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$game->id.'/sessions')
            ->assertStatus(201)
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.total_score', 0)
            ->assertJsonPath('data.total_xp', 0);

        $sessionId = $first->json('data.id');

        // Calling start again resumes the same active session
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$game->id.'/sessions')
            ->assertStatus(200)
            ->assertJsonPath('data.id', $sessionId);

        $this->assertDatabaseCount('game_sessions', 1);
    }

    public function test_unenrolled_student_and_cross_student_session_access_are_rejected(): void
    {
        [$teacher] = $this->makeUser(UserRole::TEACHER);
        [$studentA, $tokenA] = $this->makeUser(UserRole::STUDENT);
        [, $tokenB] = $this->makeUser(UserRole::STUDENT);

        $game = $this->makePublishedGame($teacher, $studentA, true);

        $res = $this->withHeader('Authorization', 'Bearer '.$tokenA)
            ->postJson('/api/v1/games/'.$game->id.'/sessions')
            ->assertStatus(201);

        $sessionId = $res->json('data.id');

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$tokenB)
            ->postJson('/api/v1/games/'.$game->id.'/sessions')
            ->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$tokenB)
            ->getJson('/api/v1/sessions/'.$sessionId)
            ->assertStatus(403);
    }

    public function test_expired_and_abandoned_sessions_transition_cleanly(): void
    {
        [$teacher] = $this->makeUser(UserRole::TEACHER);
        [$student, $token] = $this->makeUser(UserRole::STUDENT);
        $game = $this->makePublishedGame($teacher, $student, true);

        $res = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$game->id.'/sessions')
            ->assertStatus(201);

        $sessionId = $res->json('data.id');

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/abandon')
            ->assertStatus(200)
            ->assertJsonPath('data.status', GameSessionStatus::ABANDONED->value);

        // Starting again after abandon creates a fresh active session
        $second = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$game->id.'/sessions')
            ->assertStatus(201);

        $this->travel(121)->minutes();

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/sessions/'.$second->json('data.id'))
            ->assertStatus(200)
            ->assertJsonPath('data.status', GameSessionStatus::EXPIRED->value);
    }
}
