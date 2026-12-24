<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AdminUserProvisioningTest extends TestCase
{
    use RefreshDatabase;

    private function createUserWithToken(UserRole $role): array
    {
        $user = User::factory()->create();
        $user->role = $role;
        $user->status = UserStatus::ACTIVE;
        $user->save();

        $token = $user->createToken('teacher-builder', ['*'], now()->addMinutes(480))->plainTextToken;

        return [$user, $token];
    }

    public function test_admin_can_provision_student_and_teacher_accounts(): void
    {
        [, $adminToken] = $this->createUserWithToken(UserRole::ADMIN);

        $studentResponse = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/users', [
                'name' => 'New Student',
                'email' => 'new.student@eduquest.test',
                'password' => 'StrongPass123!',
                'role' => 'student',
            ]);

        $studentResponse->assertStatus(201)
            ->assertJsonPath('data.role', 'student')
            ->assertJsonPath('data.status', 'active')
            ->assertJsonMissingPath('data.password');

        $teacherResponse = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/users', [
                'name' => 'New Teacher',
                'email' => 'new.teacher@eduquest.test',
                'password' => 'StrongPass123!',
                'role' => 'teacher',
            ]);

        $teacherResponse->assertStatus(201)
            ->assertJsonPath('data.role', 'teacher');

        $created = User::where('email', 'new.student@eduquest.test')->firstOrFail();
        $this->assertTrue(Hash::check('StrongPass123!', $created->password));
    }

    public function test_teacher_and_student_cannot_provision_users(): void
    {
        [, $teacherToken] = $this->createUserWithToken(UserRole::TEACHER);
        [, $studentToken] = $this->createUserWithToken(UserRole::STUDENT);

        $payload = [
            'name' => 'Unauthorized',
            'email' => 'unauth@eduquest.test',
            'password' => 'StrongPass123!',
            'role' => 'student',
        ];

        $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/admin/users', $payload)
            ->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/admin/users', $payload)
            ->assertStatus(403);
    }

    public function test_non_admin_cannot_change_roles_or_status(): void
    {
        [$target] = $this->createUserWithToken(UserRole::STUDENT);
        [, $teacherToken] = $this->createUserWithToken(UserRole::TEACHER);
        [, $studentToken] = $this->createUserWithToken(UserRole::STUDENT);

        $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->patchJson('/api/v1/admin/users/'.$target->id.'/role', ['role' => 'admin'])
            ->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->patchJson('/api/v1/admin/users/'.$target->id.'/status', ['status' => 'suspended'])
            ->assertStatus(403);
    }

    public function test_admin_suspending_user_revokes_all_existing_tokens(): void
    {
        [, $adminToken] = $this->createUserWithToken(UserRole::ADMIN);
        [$student, $studentToken] = $this->createUserWithToken(UserRole::STUDENT);

        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->patchJson('/api/v1/admin/users/'.$student->id.'/status', ['status' => 'suspended'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'suspended');

        $this->assertDatabaseCount('personal_access_tokens', 1); // Only admin token remains

        $this->app['auth']->forgetGuards();

        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);
    }
}
