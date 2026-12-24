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
use App\Models\GameObject;
use App\Models\Room;
use App\Models\SessionInventoryItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ChallengeSubmissionApiTest extends TestCase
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

    private function seedPlayableRoom(User $teacher, User $student): array
    {
        $course = new Course(['code' => 'EVAL_'.uniqid(), 'title' => 'Eval Course']);
        $course->teacher_id = $teacher->id;
        $course->save();

        $enrollment = new Enrollment;
        $enrollment->course_id = $course->id;
        $enrollment->student_id = $student->id;
        $enrollment->status = EnrollmentStatus::ACTIVE;
        $enrollment->enrolled_at = now();
        $enrollment->save();

        $game = new Game(['title' => 'Eval Escape']);
        $game->course_id = $course->id;
        $game->status = GameStatus::PUBLISHED;
        $game->published_at = now();
        $game->save();

        $room = new Room(['name' => 'Puzzle Room', 'sort_order' => 1]);
        $room->game_id = $game->id;
        $room->save();

        $keyObj = new GameObject(['type' => 'key', 'name' => 'Silver Key']);
        $keyObj->room_id = $room->id;
        $keyObj->save();

        $mc = new Challenge([
            'type' => 'multiple_choice',
            'title' => 'Binary Quiz',
            'public_config' => ['prompt' => '1010?', 'options' => ['8', '10']],
            'secret_config' => ['correct_answer' => '10'],
        ]);
        $mc->room_id = $room->id;
        $mc->save();

        $itemChallenge = new Challenge([
            'type' => 'item_interaction',
            'title' => 'Unlock with Silver Key',
            'public_config' => ['prompt' => 'Use key'],
            'secret_config' => ['required_game_object_id' => $keyObj->id],
        ]);
        $itemChallenge->room_id = $room->id;
        $itemChallenge->save();

        return [$game, $room, $mc, $itemChallenge, $keyObj];
    }

    public function test_student_submits_incorrect_then_correct_and_idempotent_retry(): void
    {
        [$teacher] = $this->makeUser(UserRole::TEACHER);
        [$student, $token] = $this->makeUser(UserRole::STUDENT);
        [$game, , $mc] = $this->seedPlayableRoom($teacher, $student);

        $sessionRes = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$game->id.'/sessions')
            ->assertStatus(201);
        $sessionId = $sessionRes->json('data.id');

        // Wrong answer
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$mc->id.'/submit', [
                'answer' => '8',
                'idempotency_key' => 'req-1',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.is_correct', false)
            ->assertJsonPath('data.is_completed', false)
            ->assertJsonPath('data.attempts_count', 1)
            ->assertJsonMissingPath('data.secret_config');

        // Correct answer
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$mc->id.'/submit', [
                'answer' => '10',
                'idempotency_key' => 'req-2',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.is_correct', true)
            ->assertJsonPath('data.is_completed', true)
            ->assertJsonPath('data.attempts_count', 2);

        // Idempotent replay with req-2 does not create a 3rd attempt
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$mc->id.'/submit', [
                'answer' => '10',
                'idempotency_key' => 'req-2',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.attempts_count', 2);

        $this->assertDatabaseCount('challenge_attempts', 2);
        $this->assertDatabaseCount('challenge_completions', 1);
    }

    public function test_item_interaction_requires_owned_session_item_and_rejects_client_score_injection(): void
    {
        [$teacher] = $this->makeUser(UserRole::TEACHER);
        [$student, $token] = $this->makeUser(UserRole::STUDENT);
        [$game, , $mc, $itemChallenge, $keyObj] = $this->seedPlayableRoom($teacher, $student);

        $sessionId = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$game->id.'/sessions')
            ->json('data.id');

        // Client score injection is rejected with 422
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$mc->id.'/submit', [
                'answer' => '10',
                'score' => 99999,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['score']);

        // Without owning the key item, item_interaction fails
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$itemChallenge->id.'/submit', [
                'answer' => 'obj-'.$keyObj->id,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.is_correct', false);

        // Grant item in DB, then item_interaction succeeds
        $item = new SessionInventoryItem;
        $item->game_session_id = $sessionId;
        $item->game_object_id = $keyObj->id;
        $item->item_key = 'key_'.$keyObj->id;
        $item->name = $keyObj->name;
        $item->quantity = 1;
        $item->is_consumed = false;
        $item->acquired_at = now();
        $item->save();

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$itemChallenge->id.'/submit', [
                'answer' => 'obj-'.$keyObj->id,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.is_correct', true)
            ->assertJsonPath('data.is_completed', true);
    }
}
