<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    public function test_forgot_password_returns_generic_success_without_leaking_token(): void
    {
        $user = User::factory()->create();

        $this->postJson('/api/v1/auth/password/forgot', ['email' => $user->email])
            ->assertStatus(200)
            ->assertJsonMissingPath('data.token');

        $this->postJson('/api/v1/auth/password/forgot', ['email' => 'unknown@eduquest.test'])
            ->assertStatus(200)
            ->assertJsonMissingPath('data.token');
    }

    public function test_valid_reset_token_updates_password_and_revokes_existing_tokens(): void
    {
        $user = User::factory()->create(['password' => 'OldPassword123!']);
        $user->role = UserRole::STUDENT;
        $user->status = UserStatus::ACTIVE;
        $user->save();

        $existingToken = $user->createToken('game-client', ['*'], now()->addMinutes(480))->plainTextToken;
        $resetToken = Password::broker()->createToken($user);

        $this->postJson('/api/v1/auth/password/reset', [
            'token' => $resetToken,
            'email' => $user->email,
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])->assertStatus(200);

        $user->refresh();
        $this->assertTrue(Hash::check('NewPassword123!', $user->password));
        $this->assertDatabaseCount('personal_access_tokens', 0);

        $this->app['auth']->forgetGuards();

        $this->withHeader('Authorization', 'Bearer '.$existingToken)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);

        // Reused token must be rejected
        $this->postJson('/api/v1/auth/password/reset', [
            'token' => $resetToken,
            'email' => $user->email,
            'password' => 'AnotherPass123!',
            'password_confirmation' => 'AnotherPass123!',
        ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INVALID_RESET_TOKEN');
    }

    public function test_expired_reset_token_is_rejected(): void
    {
        $user = User::factory()->create();
        $resetToken = Password::broker()->createToken($user);

        $this->travel(61)->minutes();

        $this->postJson('/api/v1/auth/password/reset', [
            'token' => $resetToken,
            'email' => $user->email,
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INVALID_RESET_TOKEN');
    }
}
