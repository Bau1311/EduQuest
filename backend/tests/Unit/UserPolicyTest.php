<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Enums\UserRole;
use App\Models\User;
use App\Policies\UserPolicy;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UserPolicyTest extends TestCase
{
    use RefreshDatabase;

    private UserPolicy $policy;

    protected function setUp(): void
    {
        parent::setUp();
        $this->policy = new UserPolicy;
    }

    public function test_student_can_only_view_own_profile(): void
    {
        $studentA = User::factory()->create();
        $studentB = User::factory()->create();

        $this->assertTrue($this->policy->view($studentA, $studentA));
        $this->assertFalse($this->policy->view($studentA, $studentB));
        $this->assertFalse($this->policy->viewAny($studentA));
        $this->assertFalse($this->policy->create($studentA));
        $this->assertFalse($this->policy->updateRole($studentA, $studentB));
        $this->assertFalse($this->policy->updateStatus($studentA, $studentB));
    }

    public function test_teacher_cannot_manage_users_or_view_other_users(): void
    {
        $teacher = User::factory()->create();
        $teacher->role = UserRole::TEACHER;
        $teacher->save();

        $other = User::factory()->create();

        $this->assertTrue($this->policy->view($teacher, $teacher));
        $this->assertFalse($this->policy->view($teacher, $other));
        $this->assertFalse($this->policy->viewAny($teacher));
        $this->assertFalse($this->policy->create($teacher));
        $this->assertFalse($this->policy->updateRole($teacher, $other));
        $this->assertFalse($this->policy->updateStatus($teacher, $other));
    }

    public function test_admin_can_manage_other_users_but_not_self_demote_or_suspend(): void
    {
        $admin = User::factory()->create();
        $admin->role = UserRole::ADMIN;
        $admin->save();

        $target = User::factory()->create();

        $this->assertTrue($this->policy->viewAny($admin));
        $this->assertTrue($this->policy->view($admin, $target));
        $this->assertTrue($this->policy->create($admin));
        $this->assertTrue($this->policy->updateRole($admin, $target));
        $this->assertTrue($this->policy->updateStatus($admin, $target));
        $this->assertFalse($this->policy->updateRole($admin, $admin));
        $this->assertFalse($this->policy->updateStatus($admin, $admin));
    }
}
