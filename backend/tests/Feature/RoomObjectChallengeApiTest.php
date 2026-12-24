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
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RoomObjectChallengeApiTest extends TestCase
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

    private function makeGame(User $teacher, string $code = 'CS301', GameStatus $status = GameStatus::DRAFT): Game
    {
        $course = new Course(['code' => $code, 'title' => 'Course '.$code]);
        $course->teacher_id = $teacher->id;
        $course->save();

        $game = new Game(['title' => 'Game '.$code]);
        $game->course_id = $course->id;
        $game->status = $status;
        if ($status === GameStatus::PUBLISHED) {
            $game->published_at = now();
        }
        $game->save();

        return $game;
    }

    public function test_teacher_can_create_reorder_and_manage_rooms_in_own_draft_game(): void
    {
        [$teacher, $token] = $this->makeUser(UserRole::TEACHER);
        [, $otherToken] = $this->makeUser(UserRole::TEACHER);
        $game = $this->makeGame($teacher);
        $otherGame = $this->makeGame($teacher, 'CS302');

        $r1 = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$game->id.'/rooms', [
                'name' => 'Entry Hall',
                'layout' => ['width' => 20, 'height' => 15],
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.sort_order', 1);

        $r2 = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$game->id.'/rooms', [
                'name' => 'Cipher Vault',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.sort_order', 2);

        // Reorder rooms
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$game->id.'/rooms/reorder', [
                'ordered_ids' => [$r2->json('data.id'), $r1->json('data.id')],
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.0.id', $r2->json('data.id'))
            ->assertJsonPath('data.0.sort_order', 1);

        // Cross-game room access returns 404
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/games/'.$otherGame->id.'/rooms/'.$r1->json('data.id'))
            ->assertStatus(404);

        // Other teacher cannot create room
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$otherToken)
            ->postJson('/api/v1/games/'.$game->id.'/rooms', ['name' => 'Intruder'])
            ->assertStatus(403);
    }

    public function test_game_object_validation_ownership_and_security(): void
    {
        [$teacher, $token] = $this->makeUser(UserRole::TEACHER);
        [, $otherToken] = $this->makeUser(UserRole::TEACHER);
        $game = $this->makeGame($teacher, 'CS303');

        $room = new Room(['name' => 'Lab 1']);
        $room->game_id = $game->id;
        $room->save();

        // Valid object
        $objRes = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/rooms/'.$room->id.'/objects', [
                'type' => 'door',
                'name' => 'North Steel Door',
                'x' => 120,
                'y' => 64,
                'config' => ['locked' => true],
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.type', 'door');

        // Invalid type rejected
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/rooms/'.$room->id.'/objects', [
                'type' => 'spaceship',
                'name' => 'Invalid',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['type']);

        // Script injection rejected
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/rooms/'.$room->id.'/objects', [
                'type' => 'note',
                'name' => 'Bad Note',
                'config' => ['body' => '<script>alert(1)</script>'],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['config']);

        // Oversized config rejected
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/rooms/'.$room->id.'/objects', [
                'type' => 'note',
                'name' => 'Huge Note',
                'config' => ['body' => str_repeat('x', 17000)],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['config']);

        // Other teacher rejected
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$otherToken)
            ->patchJson('/api/v1/rooms/'.$room->id.'/objects/'.$objRes->json('data.id'), ['name' => 'Hijacked'])
            ->assertStatus(403);
    }

    public function test_challenge_secret_config_is_never_exposed_to_students(): void
    {
        [$teacher, $teacherToken] = $this->makeUser(UserRole::TEACHER);
        [$student, $studentToken] = $this->makeUser(UserRole::STUDENT);

        $game = $this->makeGame($teacher, 'CS304', GameStatus::DRAFT);

        $enrollment = new Enrollment;
        $enrollment->course_id = $game->course_id;
        $enrollment->student_id = $student->id;
        $enrollment->status = EnrollmentStatus::ACTIVE;
        $enrollment->enrolled_at = now();
        $enrollment->save();

        $room = new Room(['name' => 'Puzzle Room']);
        $room->game_id = $game->id;
        $room->save();

        $object = new GameObject(['type' => 'terminal', 'name' => 'Terminal A']);
        $object->room_id = $room->id;
        $object->save();

        $challengeRes = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/rooms/'.$room->id.'/challenges', [
                'game_object_id' => $object->id,
                'type' => 'multiple_choice',
                'title' => 'Binary Basics',
                'public_config' => [
                    'prompt' => 'What is 1010 in decimal?',
                    'options' => ['8', '10', '12'],
                ],
                'secret_config' => [
                    'correct_answer' => '10',
                ],
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.secret_config.correct_answer', '10');

        // Publish game so enrolled student can read room & challenges
        $game->status = GameStatus::PUBLISHED;
        $game->published_at = now();
        $game->save();

        $challengeId = $challengeRes->json('data.id');

        $this->app['auth']->forgetGuards();
        $studentList = $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->getJson('/api/v1/rooms/'.$room->id.'/challenges')
            ->assertStatus(200)
            ->assertJsonMissingPath('data.0.secret_config');

        $this->assertStringNotContainsString('correct_answer', $studentList->getContent());

        $studentSingle = $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->getJson('/api/v1/rooms/'.$room->id.'/challenges/'.$challengeId)
            ->assertStatus(200)
            ->assertJsonMissingPath('data.secret_config');

        $this->assertStringNotContainsString('correct_answer', $studentSingle->getContent());
    }

    public function test_cross_parent_challenge_and_published_game_edit_are_rejected(): void
    {
        [$teacher, $token] = $this->makeUser(UserRole::TEACHER);
        $game = $this->makeGame($teacher, 'CS305', GameStatus::DRAFT);

        $roomA = new Room(['name' => 'Room A']);
        $roomA->game_id = $game->id;
        $roomA->save();

        $roomB = new Room(['name' => 'Room B']);
        $roomB->game_id = $game->id;
        $roomB->save();

        $challenge = new Challenge([
            'type' => 'code_cipher',
            'title' => 'Caesar',
            'public_config' => ['prompt' => 'Decode'],
            'secret_config' => ['answer' => 'OPEN'],
        ]);
        $challenge->room_id = $roomA->id;
        $challenge->save();

        // Cross-room challenge access returns 404
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/rooms/'.$roomB->id.'/challenges/'.$challenge->id)
            ->assertStatus(404);

        // Published game blocks room/challenge edits
        $game->status = GameStatus::PUBLISHED;
        $game->published_at = now();
        $game->save();

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$game->id.'/rooms', ['name' => 'New Room'])
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'GAME_NOT_EDITABLE');
    }
}
