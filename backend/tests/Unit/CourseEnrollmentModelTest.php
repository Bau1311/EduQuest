<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Enums\CourseStatus;
use App\Enums\EnrollmentStatus;
use App\Enums\UserRole;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CourseEnrollmentModelTest extends TestCase
{
    use RefreshDatabase;

    public function test_course_and_enrollment_relationships_and_helpers(): void
    {
        $teacher = User::factory()->create();
        $teacher->role = UserRole::TEACHER;
        $teacher->save();

        $student = User::factory()->create();

        $course = new Course(['code' => 'CS101', 'title' => 'Intro to CS']);
        $course->teacher_id = $teacher->id;
        $course->save();

        $this->assertTrue($course->isOwnedBy($teacher));
        $this->assertTrue($course->isActive());
        $this->assertFalse($course->isArchived());
        $this->assertSame($teacher->id, $course->teacher->id);

        $enrollment = new Enrollment;
        $enrollment->course_id = $course->id;
        $enrollment->student_id = $student->id;
        $enrollment->enrolled_at = now();
        $enrollment->save();

        $this->assertTrue($enrollment->isActive());
        $this->assertSame($course->id, $enrollment->course->id);
        $this->assertSame($student->id, $enrollment->student->id);
        $this->assertCount(1, $course->enrollments);
        $this->assertCount(1, $student->enrollments);
    }

    public function test_database_unique_constraint_prevents_duplicate_enrollment(): void
    {
        $teacher = User::factory()->create();
        $student = User::factory()->create();

        $course = new Course(['code' => 'CS102', 'title' => 'Algorithms']);
        $course->teacher_id = $teacher->id;
        $course->save();

        $first = new Enrollment;
        $first->course_id = $course->id;
        $first->student_id = $student->id;
        $first->enrolled_at = now();
        $first->save();

        $this->expectException(QueryException::class);

        $duplicate = new Enrollment;
        $duplicate->course_id = $course->id;
        $duplicate->student_id = $student->id;
        $duplicate->enrolled_at = now();
        $duplicate->save();
    }

    public function test_course_status_and_enrollment_status_enums(): void
    {
        $this->assertSame(['active', 'archived'], CourseStatus::values());
        $this->assertSame(['active', 'inactive', 'removed'], EnrollmentStatus::values());
    }
}
