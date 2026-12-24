<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class UserModelTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_defaults_to_student_role_and_active_status(): void
    {
        $user = User::create([
            'name' => 'Student One',
            'email' => 'student1@eduquest.test',
            'password' => 'SecretPass123!',
        ]);

        $user->refresh();

        $this->assertSame(UserRole::STUDENT, $user->role);
        $this->assertSame(UserStatus::ACTIVE, $user->status);
        $this->assertTrue($user->isActive());
        $this->assertTrue($user->hasRole(UserRole::STUDENT));
        $this->assertTrue($user->hasRole('student'));
        $this->assertFalse($user->hasRole(UserRole::ADMIN));
        $this->assertTrue(Hash::check('SecretPass123!', $user->password));
    }

    public function test_role_and_status_cannot_be_mass_assigned(): void
    {
        $user = User::create([
            'name' => 'Mass Assign Attempt',
            'email' => 'mass@eduquest.test',
            'password' => 'SecretPass123!',
            'role' => UserRole::ADMIN->value,
            'status' => UserStatus::SUSPENDED->value,
        ]);

        $user->refresh();

        $this->assertSame(UserRole::STUDENT, $user->role);
        $this->assertSame(UserStatus::ACTIVE, $user->status);
    }

    public function test_has_any_role_and_is_active_helpers(): void
    {
        $teacher = User::factory()->create();
        $teacher->role = UserRole::TEACHER;
        $teacher->status = UserStatus::ACTIVE;
        $teacher->save();

        $this->assertTrue($teacher->hasAnyRole([UserRole::TEACHER, UserRole::ADMIN]));
        $this->assertFalse($teacher->hasAnyRole([UserRole::STUDENT]));
        $this->assertTrue($teacher->isActive());

        $teacher->status = UserStatus::SUSPENDED;
        $teacher->save();
        $this->assertFalse($teacher->isActive());

        $teacher->status = UserStatus::ACTIVE;
        $teacher->save();
        $teacher->delete();

        $this->assertSoftDeleted($teacher);
        $this->assertFalse($teacher->isActive());
    }

    public function test_enum_values_are_valid(): void
    {
        $this->assertSame(['student', 'teacher', 'admin'], UserRole::values());
        $this->assertSame(['active', 'inactive', 'suspended'], UserStatus::values());
    }
}
