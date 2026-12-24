<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\CourseStatus;
use App\Enums\EnrollmentStatus;
use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CourseEnrollmentApiTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(UserRole $role, UserStatus $status = UserStatus::ACTIVE): array
    {
        $user = User::factory()->create();
        $user->role = $role;
        $user->status = $status;
        $user->save();

        $token = $user->createToken('teacher-builder', ['*'], now()->addMinutes(480))->plainTextToken;

        return [$user, $token];
    }

    public function test_teacher_can_create_and_update_own_course(): void
    {
        [$teacher, $token] = $this->makeUser(UserRole::TEACHER);

        $createRes = $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/courses', [
                'code' => 'math-101',
                'title' => 'Discrete Math Escape',
                'description' => 'Logic puzzles.',
            ]);

        $createRes->assertStatus(201)
            ->assertJsonPath('data.code', 'MATH-101')
            ->assertJsonPath('data.teacher_id', $teacher->id)
            ->assertJsonPath('data.status', 'active');

        $courseId = $createRes->json('data.id');

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->patchJson('/api/v1/courses/'.$courseId, [
                'title' => 'Discrete Math Escape v2',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.title', 'Discrete Math Escape v2');
    }

    public function test_teacher_cannot_update_or_archive_another_teachers_course(): void
    {
        [$teacherA] = $this->makeUser(UserRole::TEACHER);
        [, $tokenB] = $this->makeUser(UserRole::TEACHER);

        $course = new Course(['code' => 'PHY101', 'title' => 'Physics']);
        $course->teacher_id = $teacherA->id;
        $course->save();

        $this->withHeader('Authorization', 'Bearer '.$tokenB)
            ->patchJson('/api/v1/courses/'.$course->id, ['title' => 'Hacked'])
            ->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$tokenB)
            ->postJson('/api/v1/courses/'.$course->id.'/archive')
            ->assertStatus(403);

        $this->assertDatabaseHas('courses', ['id' => $course->id, 'title' => 'Physics', 'status' => 'active']);
    }

    public function test_teacher_cannot_set_teacher_id_or_status_on_course_create(): void
    {
        [$teacherA, $tokenA] = $this->makeUser(UserRole::TEACHER);
        [$teacherB] = $this->makeUser(UserRole::TEACHER);

        $this->withHeader('Authorization', 'Bearer '.$tokenA)
            ->postJson('/api/v1/courses', [
                'code' => 'SEC101',
                'title' => 'Security',
                'teacher_id' => $teacherB->id,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['teacher_id']);

        $this->assertDatabaseCount('courses', 0);
    }

    public function test_student_cannot_create_or_modify_courses(): void
    {
        [$teacher] = $this->makeUser(UserRole::TEACHER);
        [, $studentToken] = $this->makeUser(UserRole::STUDENT);

        $course = new Course(['code' => 'BIO101', 'title' => 'Biology']);
        $course->teacher_id = $teacher->id;
        $course->save();

        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->postJson('/api/v1/courses', ['code' => 'HACK', 'title' => 'Hacked'])
            ->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$studentToken)
            ->patchJson('/api/v1/courses/'.$course->id, ['title' => 'Hacked'])
            ->assertStatus(403);
    }

    public function test_admin_can_provision_and_archive_course(): void
    {
        [$teacher] = $this->makeUser(UserRole::TEACHER);
        [, $adminToken] = $this->makeUser(UserRole::ADMIN);

        $res = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/courses', [
                'code' => 'ADM101',
                'title' => 'Admin Created Course',
                'teacher_id' => $teacher->id,
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.teacher_id', $teacher->id);

        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/courses/'.$res->json('data.id').'/archive')
            ->assertStatus(200)
            ->assertJsonPath('data.status', CourseStatus::ARCHIVED->value);
    }

    public function test_enrollment_lifecycle_duplicate_and_cross_student_protection(): void
    {
        [$teacher, $teacherToken] = $this->makeUser(UserRole::TEACHER);
        [, $otherTeacherToken] = $this->makeUser(UserRole::TEACHER);
        [$studentA, $studentAToken] = $this->makeUser(UserRole::STUDENT);
        [$studentB, $studentBToken] = $this->makeUser(UserRole::STUDENT);

        $course = new Course(['code' => 'CHEM101', 'title' => 'Chemistry']);
        $course->teacher_id = $teacher->id;
        $course->save();

        // Enroll studentA
        $enrollRes = $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/courses/'.$course->id.'/enrollments', ['student_id' => $studentA->id])
            ->assertStatus(201)
            ->assertJsonPath('data.status', EnrollmentStatus::ACTIVE->value);

        // Duplicate enrollment rejected
        $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/courses/'.$course->id.'/enrollments', ['student_id' => $studentA->id])
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'DUPLICATE_ENROLLMENT');

        // Invalid student_id (teacher ID) rejected
        $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->postJson('/api/v1/courses/'.$course->id.'/enrollments', ['student_id' => $teacher->id])
            ->assertStatus(422);

        // Other teacher cannot manage enrollments
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$otherTeacherToken)
            ->postJson('/api/v1/courses/'.$course->id.'/enrollments', ['student_id' => $studentB->id])
            ->assertStatus(403);

        // StudentA can view course; StudentB cannot; StudentA cannot list all enrollments
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$studentAToken)
            ->getJson('/api/v1/courses/'.$course->id)
            ->assertStatus(200);

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$studentBToken)
            ->getJson('/api/v1/courses/'.$course->id)
            ->assertStatus(403);

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$studentAToken)
            ->getJson('/api/v1/courses/'.$course->id.'/enrollments')
            ->assertStatus(403);

        // Teacher can deactivate enrollment
        $this->app['auth']->forgetGuards();
        $enrollmentId = $enrollRes->json('data.id');
        $this->withHeader('Authorization', 'Bearer '.$teacherToken)
            ->patchJson('/api/v1/courses/'.$course->id.'/enrollments/'.$enrollmentId, ['status' => 'inactive'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'inactive');
    }

    public function test_unauthenticated_and_inactive_users_cannot_access_courses(): void
    {
        $this->getJson('/api/v1/courses')->assertStatus(401);

        [, $inactiveToken] = $this->makeUser(UserRole::TEACHER, UserStatus::SUSPENDED);
        $this->withHeader('Authorization', 'Bearer '.$inactiveToken)
            ->getJson('/api/v1/courses')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'ACCOUNT_INACTIVE');
    }
}
