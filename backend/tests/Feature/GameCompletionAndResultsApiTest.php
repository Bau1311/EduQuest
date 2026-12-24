<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\EnrollmentStatus;
use App\Enums\GameStatus;
use App\Enums\UserRole;
use App\Models\Challenge;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Game;
use App\Models\Room;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GameCompletionAndResultsApiTest extends TestCase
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

    public function test_completion_requires_all_active_challenges_and_grants_bonus_idempotently(): void
    {
        [$teacher] = $this->makeUser(UserRole::TEACHER);
        [$studentA, $tokenA] = $this->makeUser(UserRole::STUDENT);
        [, $tokenB] = $this->makeUser(UserRole::STUDENT);

        $course = new Course(['code' => 'COMP_'.uniqid(), 'title' => 'Completion Course']);
        $course->teacher_id = $teacher->id;
        $course->save();

        $enrollment = new Enrollment;
        $enrollment->course_id = $course->id;
        $enrollment->student_id = $studentA->id;
        $enrollment->status = EnrollmentStatus::ACTIVE;
        $enrollment->enrolled_at = now();
        $enrollment->save();

        $game = new Game(['title' => 'Final Escape']);
        $game->course_id = $course->id;
        $game->status = GameStatus::PUBLISHED;
        $game->published_at = now();
        $game->save();

        $room = new Room(['name' => 'Room 1', 'sort_order' => 1]);
        $room->game_id = $game->id;
        $room->save();

        $challenge = new Challenge([
            'type' => 'text_answer',
            'title' => 'Final Puzzle',
            'public_config' => ['prompt' => 'Code?'],
            'secret_config' => ['correct_answer' => 'escape'],
        ]);
        $challenge->room_id = $room->id;
        $challenge->save();

        $sessionId = $this->withHeader('Authorization', 'Bearer '.$tokenA)
            ->postJson('/api/v1/games/'.$game->id.'/sessions')
            ->json('data.id');

        // Cannot complete before solving challenge
        $this->withHeader('Authorization', 'Bearer '.$tokenA)
            ->postJson('/api/v1/sessions/'.$sessionId.'/complete')
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'COMPLETION_REQUIREMENTS_NOT_MET');

        // Solve challenge
        $this->withHeader('Authorization', 'Bearer '.$tokenA)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$challenge->id.'/submit', [
                'answer' => 'escape',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.score_awarded', 100)
            ->assertJsonPath('data.xp_awarded', 50);

        // Complete game
        $this->withHeader('Authorization', 'Bearer '.$tokenA)
            ->postJson('/api/v1/sessions/'.$sessionId.'/complete')
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.total_score', 300)
            ->assertJsonPath('data.total_xp', 150);

        // Duplicate complete retry does not double-award
        $this->withHeader('Authorization', 'Bearer '.$tokenA)
            ->postJson('/api/v1/sessions/'.$sessionId.'/complete')
            ->assertStatus(200)
            ->assertJsonPath('data.total_score', 300);

        // Results endpoint returns safe summary without secret_config
        $this->withHeader('Authorization', 'Bearer '.$tokenA)
            ->getJson('/api/v1/sessions/'.$sessionId.'/results')
            ->assertStatus(200)
            ->assertJsonPath('data.challenges_completed', 1)
            ->assertJsonPath('data.challenges_total', 1)
            ->assertJsonPath('data.total_score', 300)
            ->assertJsonMissingPath('data.secret_config');

        // History endpoint returns own sessions only
        $this->withHeader('Authorization', 'Bearer '.$tokenA)
            ->getJson('/api/v1/sessions')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$tokenB)
            ->getJson('/api/v1/sessions/'.$sessionId.'/results')
            ->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$tokenB)
            ->getJson('/api/v1/sessions')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');
    }
}
