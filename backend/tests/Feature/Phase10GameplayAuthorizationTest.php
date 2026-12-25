<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Engines\ChallengeEngine;
use App\Enums\ChallengeStatus;
use App\Enums\EnrollmentStatus;
use App\Enums\GameSessionStatus;
use App\Enums\GameStatus;
use App\Enums\UserRole;
use App\Models\Challenge;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Game;
use App\Models\GameObject;
use App\Models\GameSession;
use App\Models\Room;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class Phase10GameplayAuthorizationTest extends TestCase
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

    /**
     * @return array{
     *   student: User,
     *   token: string,
     *   otherToken: string,
     *   game: Game,
     *   otherGame: Game,
     *   room1: Room,
     *   room2: Room,
     *   room1Object: GameObject,
     *   room2Object: GameObject,
     *   otherGameObject: GameObject,
     *   room1Challenge: Challenge,
     *   room2Challenge: Challenge,
     *   draftChallenge: Challenge,
     *   lockedObjectChallenge: Challenge,
     *   otherGameChallenge: Challenge
     * }
     */
    private function seedScenario(): array
    {
        [$teacher] = $this->makeUser(UserRole::TEACHER);
        [$student, $token] = $this->makeUser(UserRole::STUDENT);
        [, $otherToken] = $this->makeUser(UserRole::STUDENT);

        $course = new Course(['code' => 'AUTH_'.uniqid(), 'title' => 'Auth Course']);
        $course->teacher_id = $teacher->id;
        $course->save();

        $enrollment = new Enrollment;
        $enrollment->course_id = $course->id;
        $enrollment->student_id = $student->id;
        $enrollment->status = EnrollmentStatus::ACTIVE;
        $enrollment->enrolled_at = now();
        $enrollment->save();

        $game = new Game(['title' => 'Auth Escape']);
        $game->course_id = $course->id;
        $game->status = GameStatus::PUBLISHED;
        $game->published_at = now();
        $game->save();

        $room1 = new Room(['name' => 'Room 1', 'sort_order' => 1]);
        $room1->game_id = $game->id;
        $room1->save();

        $room2 = new Room([
            'name' => 'Room 2',
            'sort_order' => 2,
            'layout' => ['requires_previous_room' => true],
        ]);
        $room2->game_id = $game->id;
        $room2->save();

        $room1Object = new GameObject(['type' => 'key', 'name' => 'Room 1 Key']);
        $room1Object->room_id = $room1->id;
        $room1Object->save();

        $lockedObject = new GameObject([
            'type' => 'chest',
            'name' => 'Locked Terminal',
            'config' => ['unlock_requires' => ['required_item_object_id' => $room1Object->id]],
        ]);
        $lockedObject->room_id = $room1->id;
        $lockedObject->save();

        $room2Object = new GameObject(['type' => 'key', 'name' => 'Room 2 Key']);
        $room2Object->room_id = $room2->id;
        $room2Object->save();

        $room1Challenge = new Challenge([
            'type' => 'text_answer',
            'title' => 'Room 1 Challenge',
            'public_config' => ['prompt' => 'Answer'],
            'secret_config' => ['correct_answer' => 'alpha'],
        ]);
        $room1Challenge->room_id = $room1->id;
        $room1Challenge->save();

        $room2Challenge = new Challenge([
            'type' => 'text_answer',
            'title' => 'Room 2 Challenge',
            'public_config' => ['prompt' => 'Answer 2'],
            'secret_config' => ['correct_answer' => 'beta'],
        ]);
        $room2Challenge->room_id = $room2->id;
        $room2Challenge->save();

        $draftChallenge = new Challenge([
            'type' => 'text_answer',
            'title' => 'Inactive Challenge',
            'public_config' => ['prompt' => 'Hidden'],
            'secret_config' => ['correct_answer' => 'gamma'],
            'status' => ChallengeStatus::INACTIVE,
        ]);
        $draftChallenge->room_id = $room1->id;
        $draftChallenge->save();

        $lockedObjectChallenge = new Challenge([
            'type' => 'text_answer',
            'title' => 'Locked Terminal Challenge',
            'public_config' => ['prompt' => 'Terminal'],
            'secret_config' => ['correct_answer' => 'delta'],
        ]);
        $lockedObjectChallenge->room_id = $room1->id;
        $lockedObjectChallenge->game_object_id = $lockedObject->id;
        $lockedObjectChallenge->save();

        $otherGame = new Game(['title' => 'Other Escape']);
        $otherGame->course_id = $course->id;
        $otherGame->status = GameStatus::PUBLISHED;
        $otherGame->published_at = now();
        $otherGame->save();

        $otherRoom = new Room(['name' => 'Other Room', 'sort_order' => 1]);
        $otherRoom->game_id = $otherGame->id;
        $otherRoom->save();

        $otherGameObject = new GameObject(['type' => 'key', 'name' => 'Other Key']);
        $otherGameObject->room_id = $otherRoom->id;
        $otherGameObject->save();

        $otherGameChallenge = new Challenge([
            'type' => 'text_answer',
            'title' => 'Other Game Challenge',
            'public_config' => ['prompt' => 'Other'],
            'secret_config' => ['correct_answer' => 'omega'],
        ]);
        $otherGameChallenge->room_id = $otherRoom->id;
        $otherGameChallenge->save();

        return compact(
            'student',
            'token',
            'otherToken',
            'game',
            'otherGame',
            'room1',
            'room2',
            'room1Object',
            'room2Object',
            'otherGameObject',
            'room1Challenge',
            'room2Challenge',
            'draftChallenge',
            'lockedObjectChallenge',
            'otherGameChallenge',
        );
    }

    public function test_unauthenticated_and_cross_user_and_missing_session_are_rejected(): void
    {
        $s = $this->seedScenario();

        $sessionId = $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/games/'.$s['game']->id.'/sessions')
            ->assertStatus(201)
            ->json('data.id');

        // 1. Unauthenticated
        $this->flushHeaders();
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/sessions/'.$sessionId.'/interact', [
            'game_object_id' => $s['room1Object']->id,
        ])->assertStatus(401);

        // 2. Other user accessing session
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$s['otherToken'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/interact', [
                'game_object_id' => $s['room1Object']->id,
            ])
            ->assertStatus(403);

        // 3. Non-existent session
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/999999/interact', [
                'game_object_id' => $s['room1Object']->id,
            ])
            ->assertStatus(404);

        $this->assertDatabaseCount('session_inventory_items', 0);
        $this->assertDatabaseCount('session_unlocks', 0);
    }

    public function test_expired_and_non_active_sessions_cannot_perform_gameplay(): void
    {
        $s = $this->seedScenario();

        $sessionId = $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/games/'.$s['game']->id.'/sessions')
            ->assertStatus(201)
            ->json('data.id');

        // 4. Expired session
        GameSession::query()->whereKey($sessionId)->update([
            'expires_at' => now()->subMinute(),
        ]);

        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/interact', [
                'game_object_id' => $s['room1Object']->id,
            ])
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'SESSION_NOT_ACTIVE');

        $this->assertDatabaseHas('game_sessions', [
            'id' => $sessionId,
            'status' => GameSessionStatus::EXPIRED->value,
        ]);
        $this->assertDatabaseCount('session_inventory_items', 0);

        // 5. Abandoned session
        $newSessionId = $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/games/'.$s['game']->id.'/sessions')
            ->assertStatus(201)
            ->json('data.id');

        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$newSessionId.'/abandon')
            ->assertStatus(200);

        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$newSessionId.'/challenges/'.$s['room1Challenge']->id.'/submit', [
                'answer' => 'alpha',
            ])
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'SESSION_NOT_ACTIVE');

        $this->assertDatabaseCount('challenge_attempts', 0);
    }

    public function test_object_and_challenge_room_and_game_boundaries_and_progression_are_enforced(): void
    {
        $s = $this->seedScenario();

        $sessionId = $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/games/'.$s['game']->id.'/sessions')
            ->assertStatus(201)
            ->json('data.id');

        // 6. Object from another game
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/interact', [
                'game_object_id' => $s['otherGameObject']->id,
            ])
            ->assertStatus(404);

        // 7. Object from Room 2 while session is in Room 1
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/interact', [
                'game_object_id' => $s['room2Object']->id,
            ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'OBJECT_NOT_IN_CURRENT_ROOM');

        // 8. Challenge from another game
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$s['otherGameChallenge']->id.'/submit', [
                'answer' => 'omega',
            ])
            ->assertStatus(404);

        // 9. Challenge from Room 2 while session is in Room 1
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$s['room2Challenge']->id.'/submit', [
                'answer' => 'beta',
            ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'CHALLENGE_NOT_IN_CURRENT_ROOM');

        // 10. Inactive/disabled challenge
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$s['draftChallenge']->id.'/submit', [
                'answer' => 'gamma',
            ])
            ->assertStatus(404);

        // 11. Direct submission to challenge bound to locked object without unlocking
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$s['lockedObjectChallenge']->id.'/submit', [
                'answer' => 'delta',
            ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNLOCK_REQUIREMENT_NOT_MET');

        // Direct enter Room 2 before completing Room 1 challenges
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/rooms/'.$s['room2']->id.'/enter')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'ROOM_LOCKED');

        // Verify none of the rejected actions mutated gameplay state
        $this->assertDatabaseCount('session_inventory_items', 0);
        $this->assertDatabaseCount('challenge_attempts', 0);
        $this->assertDatabaseCount('challenge_completions', 0);
        $this->assertDatabaseHas('game_sessions', [
            'id' => $sessionId,
            'current_room_id' => $s['room1']->id,
        ]);

        // 12. Valid interaction and challenge submission in current room succeed
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/interact', [
                'game_object_id' => $s['room1Object']->id,
            ])
            ->assertStatus(200);

        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$s['room1Challenge']->id.'/submit', [
                'answer' => 'alpha',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.is_completed', true);

        $this->assertDatabaseCount('session_inventory_items', 1);
        $this->assertDatabaseCount('challenge_completions', 1);
    }

    public function test_stale_session_cannot_interact_or_submit_after_room_switch_or_status_transition(): void
    {
        $s = $this->seedScenario();

        $sessionId = $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/games/'.$s['game']->id.'/sessions')
            ->assertStatus(201)
            ->json('data.id');

        /** @var GameSession $staleSession */
        $staleSession = GameSession::query()->findOrFail($sessionId);

        // Simulate concurrent enterRoom() moving session to Room 2 in DB
        GameSession::query()->whereKey($sessionId)->update([
            'current_room_id' => $s['room2']->id,
        ]);

        // Re-check inside lock must reject Room 1 challenge even with stale in-memory session
        $engine = app(ChallengeEngine::class);
        $submitResult = $engine->submit($staleSession, $s['room1Challenge'], 'alpha', null, enforceRoomContext: true);

        $this->assertFalse($submitResult['ok'] ?? true);
        $this->assertSame(403, $submitResult['status']);
        $this->assertSame('CHALLENGE_NOT_IN_CURRENT_ROOM', $submitResult['code']);
        $this->assertDatabaseCount('challenge_attempts', 0);
        $this->assertDatabaseCount('challenge_completions', 0);

        // Interact in Room 1 via API after room moved to Room 2 must be rejected
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/interact', [
                'game_object_id' => $s['room1Object']->id,
            ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'OBJECT_NOT_IN_CURRENT_ROOM');

        $this->assertDatabaseCount('session_inventory_items', 0);

        // Simulate concurrent abandon() transitioning session out of ACTIVE
        GameSession::query()->whereKey($sessionId)->update([
            'status' => GameSessionStatus::ABANDONED->value,
        ]);

        $abandonedSubmit = $engine->submit($staleSession, $s['room2Challenge'], 'beta', null, enforceRoomContext: true);
        $this->assertFalse($abandonedSubmit['ok'] ?? true);
        $this->assertSame(409, $abandonedSubmit['status']);
        $this->assertSame('SESSION_NOT_ACTIVE', $abandonedSubmit['code']);
        $this->assertDatabaseCount('challenge_attempts', 0);
    }
}
