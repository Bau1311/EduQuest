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

class InventoryAndProgressionApiTest extends TestCase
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

    public function test_collect_item_prevent_duplicate_use_item_and_room_progression(): void
    {
        [$teacher] = $this->makeUser(UserRole::TEACHER);
        [$student, $token] = $this->makeUser(UserRole::STUDENT);
        [, $otherToken] = $this->makeUser(UserRole::STUDENT);

        $course = new Course(['code' => 'INV_'.uniqid(), 'title' => 'Inventory Course']);
        $course->teacher_id = $teacher->id;
        $course->save();

        $enrollment = new Enrollment;
        $enrollment->course_id = $course->id;
        $enrollment->student_id = $student->id;
        $enrollment->status = EnrollmentStatus::ACTIVE;
        $enrollment->enrolled_at = now();
        $enrollment->save();

        $game = new Game(['title' => 'Progression Escape']);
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

        $keyObj = new GameObject(['type' => 'key', 'name' => 'Lab Key']);
        $keyObj->room_id = $room1->id;
        $keyObj->save();

        $doorObj = new GameObject([
            'type' => 'door',
            'name' => 'Vault Door',
            'config' => [
                'consumes_item' => true,
                'unlock_requires' => ['required_item_object_id' => $keyObj->id],
            ],
        ]);
        $doorObj->room_id = $room1->id;
        $doorObj->save();

        $challenge = new Challenge([
            'type' => 'text_answer',
            'title' => 'Room 1 Riddle',
            'public_config' => ['prompt' => 'Say open'],
            'secret_config' => ['correct_answer' => 'open'],
        ]);
        $challenge->room_id = $room1->id;
        $challenge->save();

        $sessionId = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/games/'.$game->id.'/sessions')
            ->json('data.id');

        // Locked door fails before collecting key
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/interact', ['game_object_id' => $doorObj->id])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNLOCK_REQUIREMENT_NOT_MET');

        // Collect key twice -> only 1 DB record
        $collectRes = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/interact', ['game_object_id' => $keyObj->id])
            ->assertStatus(200);
        $itemId = $collectRes->json('data.collected_item.id');

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/interact', ['game_object_id' => $keyObj->id])
            ->assertStatus(200);

        $this->assertDatabaseCount('session_inventory_items', 1);

        // Use item on door (consumes item)
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/inventory/'.$itemId.'/use', [
                'target_object_id' => $doorObj->id,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.is_consumed', true)
            ->assertJsonPath('data.unlocked_object', true);

        // Reusing consumed item returns 409
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/inventory/'.$itemId.'/use')
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'ITEM_ALREADY_CONSUMED');

        // Room 2 blocked until Room 1 challenge is solved
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/rooms/'.$room2->id.'/enter')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'ROOM_LOCKED');

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$challenge->id.'/submit', ['answer' => 'open'])
            ->assertStatus(200)
            ->assertJsonPath('data.is_completed', true);

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/sessions/'.$sessionId.'/rooms/'.$room2->id.'/enter')
            ->assertStatus(200)
            ->assertJsonPath('data.current_room_id', $room2->id);

        // Cross-user isolation
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$otherToken)
            ->getJson('/api/v1/sessions/'.$sessionId.'/inventory')
            ->assertStatus(403);
    }
}
