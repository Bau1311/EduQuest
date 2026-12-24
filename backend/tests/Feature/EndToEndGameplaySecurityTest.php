<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class EndToEndGameplaySecurityTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(UserRole $role): array
    {
        $user = User::factory()->create();
        $user->role = $role;
        $user->save();

        $token = $user->createToken('e2e', ['*'], now()->addMinutes(480))->plainTextToken;

        return [$user, $token];
    }

    public function test_full_authoring_to_authoritative_gameplay_and_security_flow(): void
    {
        [, $teacherToken] = $this->makeUser(UserRole::TEACHER);
        [$student, $studentToken] = $this->makeUser(UserRole::STUDENT);

        // 1-2. Teacher creates course and enrolls student
        $courseId = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/courses', ['code' => 'E2E101', 'title' => 'E2E Course'])
            ->assertStatus(201)
            ->json('data.id');

        $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/courses/'.$courseId.'/enrollments', ['student_id' => $student->id])
            ->assertStatus(201);

        // 3-6. Teacher creates game, room, object, challenge, and publishes
        $gameId = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/courses/'.$courseId.'/games', ['title' => 'E2E Escape'])
            ->assertStatus(201)
            ->json('data.id');

        $roomId = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/games/'.$gameId.'/rooms', ['name' => 'Main Lab'])
            ->assertStatus(201)
            ->json('data.id');

        $keyId = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/rooms/'.$roomId.'/objects', ['type' => 'key', 'name' => 'Master Key'])
            ->assertStatus(201)
            ->json('data.id');

        $challengeId = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/rooms/'.$roomId.'/challenges', [
                'game_object_id' => $keyId,
                'type' => 'code_cipher',
                'title' => 'Vault Code',
                'public_config' => ['prompt' => 'Enter code'],
                'secret_config' => ['correct_answer' => 'XYZ-9'],
            ])
            ->assertStatus(201)
            ->json('data.id');

        $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/games/'.$gameId.'/publish')
            ->assertStatus(200);

        // 8-19. Student starts session, interacts, submits challenge, completes game
        $this->app['auth']->forgetGuards();
        $sessionId = $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/games/'.$gameId.'/sessions')
            ->assertStatus(201)
            ->json('data.id');

        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/sessions/'.$sessionId.'/interact', ['game_object_id' => $keyId])
            ->assertStatus(200);

        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$challengeId.'/submit', [
                'answer' => 'XYZ-9',
                'idempotency_key' => 'e2e-sub-1',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.is_correct', true)
            ->assertJsonPath('data.score_awarded', 100);

        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/sessions/'.$sessionId.'/complete')
            ->assertStatus(200)
            ->assertJsonPath('data.total_score', 300)
            ->assertJsonPath('data.total_xp', 150);

        // Cannot submit challenges after session completion
        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$challengeId.'/submit', [
                'answer' => 'XYZ-9',
            ])
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'SESSION_NOT_ACTIVE');
    }
}
