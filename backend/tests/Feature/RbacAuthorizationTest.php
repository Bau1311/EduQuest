<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\Course;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class RbacAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Route::middleware(['auth:sanctum', 'active', 'role:teacher'])
            ->get('/api/v1/_test/teacher-only', fn () => response()->json(['data' => ['ok' => true]]));

        Route::middleware(['auth:sanctum', 'active', 'role:admin'])
            ->get('/api/v1/_test/admin-only', fn () => response()->json(['data' => ['ok' => true]]));

        Route::middleware(['auth:sanctum', 'active', SubstituteBindings::class])
            ->get('/api/v1/_test/users/{user}', function (User $user) {
                Gate::authorize('view', $user);

                return response()->json(['data' => ['id' => $user->id]]);
            });
    }

    private function createUserWithToken(UserRole $role, UserStatus $status = UserStatus::ACTIVE): array
    {
        $user = User::factory()->create();
        $user->role = $role;
        $user->status = $status;
        $user->save();

        $token = $user->createToken('teacher-builder', ['*'], now()->addMinutes(480))->plainTextToken;

        return [$user, $token];
    }

    public function test_student_cannot_access_teacher_or_admin_endpoints(): void
    {
        [, $token] = $this->createUserWithToken(UserRole::STUDENT);

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/_test/teacher-only')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN');

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/_test/admin-only')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN');
    }

    public function test_teacher_can_access_teacher_endpoint_but_not_admin_endpoint(): void
    {
        [, $token] = $this->createUserWithToken(UserRole::TEACHER);

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/_test/teacher-only')
            ->assertStatus(200);

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/_test/admin-only')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN');
    }

    public function test_student_cannot_access_another_students_protected_resource(): void
    {
        [$studentA, $tokenA] = $this->createUserWithToken(UserRole::STUDENT);
        [$studentB] = $this->createUserWithToken(UserRole::STUDENT);

        $this->withHeader('Authorization', 'Bearer '.$tokenA)
            ->getJson('/api/v1/_test/users/'.$studentA->id)
            ->assertStatus(200);

        $this->withHeader('Authorization', 'Bearer '.$tokenA)
            ->getJson('/api/v1/_test/users/'.$studentB->id)
            ->assertStatus(403);
    }

    public function test_suspended_user_existing_token_is_rejected_on_protected_routes(): void
    {
        [$student, $token] = $this->createUserWithToken(UserRole::STUDENT, UserStatus::ACTIVE);

        $student->status = UserStatus::SUSPENDED;
        $student->save();

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'ACCOUNT_INACTIVE');
    }

    public function test_teacher_ownership_is_enforced_across_courses_and_games(): void
    {
        [$teacherA, $tokenA] = $this->createUserWithToken(UserRole::TEACHER);
        [, $tokenB] = $this->createUserWithToken(UserRole::TEACHER);

        $course = new Course(['code' => 'RBAC101', 'title' => 'RBAC Course']);
        $course->teacher_id = $teacherA->id;
        $course->save();

        $this->withHeader('Authorization', 'Bearer '.$tokenA)
            ->getJson('/api/v1/courses/'.$course->id)
            ->assertStatus(200);

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$tokenB)
            ->getJson('/api/v1/courses/'.$course->id)
            ->assertStatus(403);
    }
}
