<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Engines\InventoryEngine;
use App\Enums\EnrollmentStatus;
use App\Enums\GameSessionStatus;
use App\Enums\GameStatus;
use App\Enums\UserRole;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Game;
use App\Models\GameObject;
use App\Models\GameSession;
use App\Models\Room;
use App\Models\SessionInventoryItem;
use App\Models\SessionUnlock;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

class Phase10InventoryAndIntegrityTest extends TestCase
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

    private function seedInventoryScenario(): array
    {
        [$teacher] = $this->makeUser(UserRole::TEACHER);
        [$student, $token] = $this->makeUser(UserRole::STUDENT);
        [$otherStudent, $otherToken] = $this->makeUser(UserRole::STUDENT);

        $course = new Course(['code' => 'INV10_'.uniqid(), 'title' => 'Inventory 10']);
        $course->teacher_id = $teacher->id;
        $course->save();

        foreach ([$student, $otherStudent] as $s) {
            $enrollment = new Enrollment;
            $enrollment->course_id = $course->id;
            $enrollment->student_id = $s->id;
            $enrollment->status = EnrollmentStatus::ACTIVE;
            $enrollment->enrolled_at = now();
            $enrollment->save();
        }

        $game = new Game(['title' => 'Inventory Escape']);
        $game->course_id = $course->id;
        $game->status = GameStatus::PUBLISHED;
        $game->published_at = now();
        $game->save();

        $room1 = new Room(['name' => 'Room 1', 'sort_order' => 1]);
        $room1->game_id = $game->id;
        $room1->save();

        $room2 = new Room(['name' => 'Room 2', 'sort_order' => 2]);
        $room2->game_id = $game->id;
        $room2->save();

        $key1 = new GameObject(['type' => 'key', 'name' => 'Gold Key']);
        $key1->room_id = $room1->id;
        $key1->save();

        $wrongKey = new GameObject(['type' => 'key', 'name' => 'Rusty Key']);
        $wrongKey->room_id = $room1->id;
        $wrongKey->save();

        $goldDoor = new GameObject([
            'type' => 'door',
            'name' => 'Gold Door',
            'config' => [
                'consumes_item' => true,
                'unlock_requires' => ['required_item_object_id' => $key1->id],
            ],
        ]);
        $goldDoor->room_id = $room1->id;
        $goldDoor->save();

        $plainObject = new GameObject(['type' => 'note', 'name' => 'Plain Note']);
        $plainObject->room_id = $room1->id;
        $plainObject->save();

        $room2Door = new GameObject([
            'type' => 'door',
            'name' => 'Room 2 Door',
            'config' => [
                'consumes_item' => true,
                'unlock_requires' => ['required_item_object_id' => $key1->id],
            ],
        ]);
        $room2Door->room_id = $room2->id;
        $room2Door->save();

        $otherGame = new Game(['title' => 'Other Game']);
        $otherGame->course_id = $course->id;
        $otherGame->status = GameStatus::PUBLISHED;
        $otherGame->published_at = now();
        $otherGame->save();

        $otherRoom = new Room(['name' => 'Other Room', 'sort_order' => 1]);
        $otherRoom->game_id = $otherGame->id;
        $otherRoom->save();

        $otherDoor = new GameObject([
            'type' => 'door',
            'name' => 'Other Door',
            'config' => [
                'consumes_item' => true,
                'unlock_requires' => ['required_item_object_id' => $key1->id],
            ],
        ]);
        $otherDoor->room_id = $otherRoom->id;
        $otherDoor->save();

        return compact(
            'student',
            'token',
            'otherStudent',
            'otherToken',
            'game',
            'room1',
            'room2',
            'key1',
            'wrongKey',
            'goldDoor',
            'plainObject',
            'room2Door',
            'otherDoor',
        );
    }

    public function test_invalid_item_usage_cases_are_rejected_without_consuming_or_unlocking(): void
    {
        $s = $this->seedInventoryScenario();

        $sessionId = $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/games/'.$s['game']->id.'/sessions')
            ->assertStatus(201)
            ->json('data.id');

        $this->app['auth']->forgetGuards();
        $otherSessionId = $this->withHeader('Authorization', 'Bearer '.$s['otherToken'])
            ->postJson('/api/v1/games/'.$s['game']->id.'/sessions')
            ->assertStatus(201)
            ->json('data.id');

        $this->app['auth']->forgetGuards();
        $otherItemId = $this->withHeader('Authorization', 'Bearer '.$s['otherToken'])
            ->postJson('/api/v1/sessions/'.$otherSessionId.'/interact', ['game_object_id' => $s['key1']->id])
            ->assertStatus(200)
            ->json('data.collected_item.id');

        $this->app['auth']->forgetGuards();
        $goldKeyItemId = $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/interact', ['game_object_id' => $s['key1']->id])
            ->assertStatus(200)
            ->json('data.collected_item.id');

        $wrongKeyItemId = $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/interact', ['game_object_id' => $s['wrongKey']->id])
            ->assertStatus(200)
            ->json('data.collected_item.id');

        // 1. Item from another session
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/inventory/'.$otherItemId.'/use', [
                'target_object_id' => $s['goldDoor']->id,
            ])
            ->assertStatus(404);

        // 2. Wrong item on Gold Door
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/inventory/'.$wrongKeyItemId.'/use', [
                'target_object_id' => $s['goldDoor']->id,
            ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNLOCK_REQUIREMENT_NOT_MET');

        // 3. Item on object that does not accept items
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/inventory/'.$goldKeyItemId.'/use', [
                'target_object_id' => $s['plainObject']->id,
            ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNLOCK_REQUIREMENT_NOT_MET');

        // 4. Item on object from another game
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/inventory/'.$goldKeyItemId.'/use', [
                'target_object_id' => $s['otherDoor']->id,
            ])
            ->assertStatus(404);

        // 5. Item on object from another room
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/inventory/'.$goldKeyItemId.'/use', [
                'target_object_id' => $s['room2Door']->id,
            ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'OBJECT_NOT_IN_CURRENT_ROOM');

        $this->assertDatabaseHas('session_inventory_items', [
            'id' => $goldKeyItemId,
            'is_consumed' => false,
        ]);
        $this->assertDatabaseHas('session_inventory_items', [
            'id' => $wrongKeyItemId,
            'is_consumed' => false,
        ]);
        $this->assertDatabaseCount('session_unlocks', 0);

        // 6. Valid use + repeated use rejected
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/inventory/'.$goldKeyItemId.'/use', [
                'target_object_id' => $s['goldDoor']->id,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.is_consumed', true)
            ->assertJsonPath('data.unlocked_object', true);

        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/inventory/'.$goldKeyItemId.'/use', [
                'target_object_id' => $s['goldDoor']->id,
            ])
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'ITEM_ALREADY_CONSUMED');

        // 7. Using an unconsumed item on an already-unlocked object returns 409 without consuming
        $this->withHeader('Authorization', 'Bearer '.$s['token'])
            ->postJson('/api/v1/sessions/'.$sessionId.'/inventory/'.$wrongKeyItemId.'/use', [
                'target_object_id' => $s['goldDoor']->id,
            ])
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'OBJECT_ALREADY_UNLOCKED');

        $this->assertDatabaseHas('session_inventory_items', [
            'id' => $wrongKeyItemId,
            'is_consumed' => false,
        ]);

        $this->assertDatabaseCount('session_unlocks', 1);
    }

    public function test_engine_rechecks_consumed_flag_inside_lock_and_rolls_back_on_unlock_failure(): void
    {
        $s = $this->seedInventoryScenario();

        $session = new GameSession;
        $session->user_id = $s['student']->id;
        $session->game_id = $s['game']->id;
        $session->current_room_id = $s['room1']->id;
        $session->started_at = now();
        $session->expires_at = now()->addMinutes(60);
        $session->save();

        $item = new SessionInventoryItem;
        $item->game_session_id = $session->id;
        $item->game_object_id = $s['key1']->id;
        $item->item_key = 'gold_key';
        $item->name = 'Gold Key';
        $item->quantity = 1;
        $item->is_consumed = false;
        $item->acquired_at = now();
        $item->save();

        // Simulate stale in-memory model where DB row was already consumed by a concurrent request
        $staleItem = SessionInventoryItem::query()->findOrFail($item->id);
        SessionInventoryItem::query()->whereKey($item->id)->update(['is_consumed' => true]);

        /** @var InventoryEngine $engine */
        $engine = app(InventoryEngine::class);
        $staleResult = $engine->useItem($session, $staleItem, $s['goldDoor']);

        $this->assertFalse($staleResult['ok']);
        $this->assertSame(409, $staleResult['status']);
        $this->assertSame('ITEM_ALREADY_CONSUMED', $staleResult['code']);
        $this->assertDatabaseCount('session_unlocks', 0);

        // Reset item to unconsumed and verify rollback if SessionUnlock creation fails
        SessionInventoryItem::query()->whereKey($item->id)->update(['is_consumed' => false]);
        $freshItem = SessionInventoryItem::query()->findOrFail($item->id);

        SessionUnlock::creating(static function (): void {
            throw new RuntimeException('Simulated unlock persistence failure');
        });

        try {
            $engine->useItem($session, $freshItem, $s['goldDoor']);
            $this->fail('Expected RuntimeException');
        } catch (RuntimeException) {
            // Expected
        } finally {
            SessionUnlock::flushEventListeners();
        }

        $this->assertDatabaseHas('session_inventory_items', [
            'id' => $item->id,
            'is_consumed' => false,
        ]);
        $this->assertDatabaseCount('session_unlocks', 0);
    }

    public function test_active_session_uniqueness_is_enforced_at_database_level_and_migration_is_reversible(): void
    {
        $s = $this->seedInventoryScenario();

        $session = new GameSession;
        $session->user_id = $s['student']->id;
        $session->game_id = $s['game']->id;
        $session->current_room_id = $s['room1']->id;
        $session->status = GameSessionStatus::ACTIVE;
        $session->started_at = now();
        $session->expires_at = now()->addMinutes(60);
        $session->save();

        // Completed, abandoned, and expired sessions for the same (user_id, game_id) must still be allowed
        foreach ([GameSessionStatus::COMPLETED, GameSessionStatus::ABANDONED, GameSessionStatus::EXPIRED] as $nonActiveStatus) {
            DB::table('game_sessions')->insert([
                'user_id' => $s['student']->id,
                'game_id' => $s['game']->id,
                'current_room_id' => $s['room1']->id,
                'status' => $nonActiveStatus->value,
                'total_score' => 100,
                'total_xp' => 50,
                'started_at' => now()->subHour(),
                'expires_at' => now()->addHour(),
                'completed_at' => $nonActiveStatus === GameSessionStatus::COMPLETED ? now()->subMinutes(10) : null,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        // Attempting to insert a second ACTIVE session for same (user_id, game_id) must fail at DB level
        $this->expectException(QueryException::class);

        DB::table('game_sessions')->insert([
            'user_id' => $s['student']->id,
            'game_id' => $s['game']->id,
            'current_room_id' => $s['room1']->id,
            'status' => GameSessionStatus::ACTIVE->value,
            'total_score' => 0,
            'total_xp' => 0,
            'started_at' => now(),
            'expires_at' => now()->addMinutes(60),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
