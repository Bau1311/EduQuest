<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    private function createUserWithRole(UserRole $role, UserStatus $status = UserStatus::ACTIVE): User
    {
        $user = User::factory()->create([
            'password' => 'CorrectPassword123!',
        ]);
        $user->role = $role;
        $user->status = $status;
        $user->save();

        return $user;
    }

    public function test_student_can_login_with_valid_credentials(): void
    {
        $student = $this->createUserWithRole(UserRole::STUDENT);

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => $student->email,
            'password' => 'CorrectPassword123!',
            'device_name' => 'game-client',
        ]);

        $response->assertStatus(200)
            ->assertJsonStructure([
                'data' => [
                    'token',
                    'token_type',
                    'expires_at',
                    'user' => ['id', 'name', 'email', 'role', 'status', 'last_login_at'],
                ],
            ])
            ->assertJsonPath('data.token_type', 'Bearer')
            ->assertJsonPath('data.user.role', 'student')
            ->assertJsonPath('data.user.status', 'active')
            ->assertJsonMissingPath('data.user.password');

        $student->refresh();
        $this->assertNotNull($student->last_login_at);
    }

    public function test_teacher_can_login_with_valid_credentials(): void
    {
        $teacher = $this->createUserWithRole(UserRole::TEACHER);

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => $teacher->email,
            'password' => 'CorrectPassword123!',
            'device_name' => 'teacher-builder',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('data.user.role', 'teacher');
    }

    public function test_admin_can_login_with_valid_credentials(): void
    {
        $admin = $this->createUserWithRole(UserRole::ADMIN);

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => $admin->email,
            'password' => 'CorrectPassword123!',
            'device_name' => 'teacher-builder',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('data.user.role', 'admin');
    }

    public function test_login_fails_with_invalid_credentials(): void
    {
        $student = $this->createUserWithRole(UserRole::STUDENT);

        $this->postJson('/api/v1/auth/login', [
            'email' => $student->email,
            'password' => 'WrongPassword!',
            'device_name' => 'game-client',
        ])
            ->assertStatus(401)
            ->assertJsonPath('error.code', 'INVALID_CREDENTIALS');

        $this->postJson('/api/v1/auth/login', [
            'email' => 'nonexistent@eduquest.test',
            'password' => 'WrongPassword!',
            'device_name' => 'game-client',
        ])
            ->assertStatus(401)
            ->assertJsonPath('error.code', 'INVALID_CREDENTIALS');
    }

    public function test_inactive_account_cannot_login(): void
    {
        $student = $this->createUserWithRole(UserRole::STUDENT, UserStatus::INACTIVE);

        $this->postJson('/api/v1/auth/login', [
            'email' => $student->email,
            'password' => 'CorrectPassword123!',
            'device_name' => 'game-client',
        ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'ACCOUNT_INACTIVE');
    }

    public function test_suspended_account_cannot_login(): void
    {
        $student = $this->createUserWithRole(UserRole::STUDENT, UserStatus::SUSPENDED);

        $this->postJson('/api/v1/auth/login', [
            'email' => $student->email,
            'password' => 'CorrectPassword123!',
            'device_name' => 'game-client',
        ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'ACCOUNT_INACTIVE');
    }

    public function test_login_validates_missing_fields_and_invalid_email(): void
    {
        $this->postJson('/api/v1/auth/login', [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['email', 'password', 'device_name']);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'not-an-email',
            'password' => 'secret',
            'device_name' => 'game-client',
        ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['email']);
    }

    public function test_login_rate_limiting_blocks_after_five_attempts(): void
    {
        $student = $this->createUserWithRole(UserRole::STUDENT);
        RateLimiter::clear(strtolower($student->email).'|127.0.0.1');

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => $student->email,
                'password' => 'WrongPassword!',
                'device_name' => 'game-client',
            ])->assertStatus(401);
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => $student->email,
            'password' => 'WrongPassword!',
            'device_name' => 'game-client',
        ])->assertStatus(429);
    }

    public function test_logout_revokes_only_current_token(): void
    {
        $student = $this->createUserWithRole(UserRole::STUDENT);

        $tokenOne = $student->createToken('game-client', ['*'], now()->addMinutes(480))->plainTextToken;
        $tokenTwo = $student->createToken('teacher-builder', ['*'], now()->addMinutes(480))->plainTextToken;

        $this->withHeader('Authorization', 'Bearer '.$tokenOne)
            ->postJson('/api/v1/auth/logout')
            ->assertStatus(200);

        $this->assertDatabaseCount('personal_access_tokens', 1);

        // Reset auth guard cache between requests in the same test
        $this->app['auth']->forgetGuards();

        $this->withHeader('Authorization', 'Bearer '.$tokenOne)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);

        $this->app['auth']->forgetGuards();

        $this->withHeader('Authorization', 'Bearer '.$tokenTwo)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(200);
    }

    public function test_me_endpoint_returns_authenticated_user_and_rejects_missing_token(): void
    {
        $this->getJson('/api/v1/auth/me')->assertStatus(401);

        $teacher = $this->createUserWithRole(UserRole::TEACHER);
        $token = $teacher->createToken('teacher-builder', ['*'], now()->addMinutes(480))->plainTextToken;

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(200)
            ->assertJsonPath('data.email', $teacher->email)
            ->assertJsonPath('data.role', 'teacher')
            ->assertJsonMissingPath('data.password');
    }

    public function test_expired_token_is_rejected(): void
    {
        $student = $this->createUserWithRole(UserRole::STUDENT);
        $token = $student->createToken('game-client', ['*'], now()->addMinutes(480))->plainTextToken;

        $this->travel(481)->minutes();

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);
    }
}
