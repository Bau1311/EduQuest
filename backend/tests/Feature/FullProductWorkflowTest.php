<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FullProductWorkflowTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_teacher_student_end_to_end_workflow_with_all_five_challenge_types(): void
    {
        $admin = User::factory()->create();
        $admin->role = UserRole::ADMIN;
        $admin->save();
        $adminToken = $admin->createToken('teacher-builder', ['*'], now()->addMinutes(480))->plainTextToken;

        // 1. Admin provisions Teacher and Student
        $teacherId = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/users', [
                'name' => 'Dr. Ada',
                'email' => 'ada@eduquest.test',
                'password' => 'TeacherPass123!',
                'role' => 'teacher',
            ])->assertStatus(201)->json('data.id');

        $studentId = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/users', [
                'name' => 'Student Bob',
                'email' => 'bob@eduquest.test',
                'password' => 'StudentPass123!',
                'role' => 'student',
            ])->assertStatus(201)->json('data.id');

        // 2. Teacher logs in
        $this->app['auth']->forgetGuards();
        $teacherToken = $this->postJson('/api/v1/auth/login', [
            'email' => 'ada@eduquest.test',
            'password' => 'TeacherPass123!',
            'device_name' => 'teacher-builder',
        ])->assertStatus(200)->json('data.token');

        // 3. Teacher creates Course, enrolls Student, creates Game & 2 Rooms
        $courseId = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/courses', ['code' => 'CS700', 'title' => 'Systems Escape'])
            ->assertStatus(201)->json('data.id');

        $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/courses/'.$courseId.'/enrollments', ['student_id' => $studentId])
            ->assertStatus(201);

        $gameId = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/courses/'.$courseId.'/games', ['title' => 'The Turing Vault'])
            ->assertStatus(201)->json('data.id');

        $room1Id = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/games/'.$gameId.'/rooms', ['name' => 'Atrium', 'sort_order' => 1])
            ->assertStatus(201)->json('data.id');

        $room2Id = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/games/'.$gameId.'/rooms', [
                'name' => 'Inner Sanctum',
                'sort_order' => 2,
                'layout' => ['requires_previous_room' => true],
            ])->assertStatus(201)->json('data.id');

        // 4. Objects & all 5 ChallengeTypes
        $keyId = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/rooms/'.$room1Id.'/objects', ['type' => 'key', 'name' => 'Brass Key'])
            ->assertStatus(201)->json('data.id');

        $c1 = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/rooms/'.$room1Id.'/challenges', [
                'type' => 'multiple_choice',
                'title' => 'MC',
                'public_config' => ['prompt' => '2+2?', 'options' => ['3', '4']],
                'secret_config' => ['correct_answer' => '4'],
            ])->assertStatus(201)->json('data.id');

        $c2 = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/rooms/'.$room1Id.'/challenges', [
                'type' => 'text_answer',
                'title' => 'Text',
                'public_config' => ['prompt' => 'CPU stands for?'],
                'secret_config' => ['correct_answer' => 'Central Processing Unit'],
            ])->assertStatus(201)->json('data.id');

        $c3 = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/rooms/'.$room1Id.'/challenges', [
                'type' => 'code_cipher',
                'title' => 'Cipher',
                'public_config' => ['prompt' => 'Decode'],
                'secret_config' => ['correct_answer' => 'TURING'],
            ])->assertStatus(201)->json('data.id');

        $c4 = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/rooms/'.$room2Id.'/challenges', [
                'type' => 'sequence_order',
                'title' => 'Sequence',
                'public_config' => ['prompt' => 'Order', 'items' => ['B', 'A']],
                'secret_config' => ['correct_sequence' => ['A', 'B']],
            ])->assertStatus(201)->json('data.id');

        $c5 = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/rooms/'.$room2Id.'/challenges', [
                'type' => 'item_interaction',
                'title' => 'Key Lock',
                'public_config' => ['prompt' => 'Use key'],
                'secret_config' => ['required_game_object_id' => $keyId],
            ])->assertStatus(201)->json('data.id');

        // 5. Publish Game
        $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/games/'.$gameId.'/publish')
            ->assertStatus(200);

        // 6. Student logs in and plays
        $this->app['auth']->forgetGuards();
        $studentToken = $this->postJson('/api/v1/auth/login', [
            'email' => 'bob@eduquest.test',
            'password' => 'StudentPass123!',
            'device_name' => 'game-client',
        ])->assertStatus(200)->json('data.token');

        // Secret config never leaked
        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->getJson('/api/v1/rooms/'.$room1Id.'/challenges')
            ->assertStatus(200)
            ->assertJsonMissingPath('data.0.secret_config');

        $sessionId = $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/games/'.$gameId.'/sessions')
            ->assertStatus(201)->json('data.id');

        // Collect key
        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/sessions/'.$sessionId.'/interact', ['game_object_id' => $keyId])
            ->assertStatus(200);

        // Room 2 blocked before Room 1 challenges solved
        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/sessions/'.$sessionId.'/rooms/'.$room2Id.'/enter')
            ->assertStatus(403);

        // Solve Room 1 challenges
        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$c1.'/submit', ['answer' => '4'])
            ->assertStatus(200)->assertJsonPath('data.is_correct', true);
        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$c2.'/submit', ['answer' => 'central processing unit'])
            ->assertStatus(200)->assertJsonPath('data.is_correct', true);
        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$c3.'/submit', ['answer' => 'TURING'])
            ->assertStatus(200)->assertJsonPath('data.is_correct', true);

        // Enter Room 2 & solve remaining challenges
        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/sessions/'.$sessionId.'/rooms/'.$room2Id.'/enter')
            ->assertStatus(200);

        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$c4.'/submit', ['answer' => ['A', 'B']])
            ->assertStatus(200)->assertJsonPath('data.is_correct', true);
        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/sessions/'.$sessionId.'/challenges/'.$c5.'/submit', ['answer' => 'obj-'.$keyId])
            ->assertStatus(200)->assertJsonPath('data.is_correct', true);

        // Complete Game & verify DB state
        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/sessions/'.$sessionId.'/complete')
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.total_score', 700) // 5*100 + 200 bonus
            ->assertJsonPath('data.total_xp', 350);   // 5*50 + 100 bonus

        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->getJson('/api/v1/sessions/'.$sessionId.'/results')
            ->assertStatus(200)
            ->assertJsonPath('data.challenges_completed', 5)
            ->assertJsonPath('data.challenges_total', 5);

        $this->assertSame(1, User::whereKey($teacherId)->count());
        $this->assertDatabaseCount('challenge_completions', 5);
        $this->assertDatabaseCount('reward_grants', 1);
    }
}
