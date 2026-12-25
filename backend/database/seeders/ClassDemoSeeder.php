<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Enums\CourseStatus;
use App\Enums\EnrollmentStatus;
use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\Course;
use App\Models\Game;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class ClassDemoSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $teacher = User::query()->where('email', 'demo.teacher@eduquest.test')->first();
            if ($teacher === null) {
                $teacher = new User([
                    'name' => 'Demo Teacher',
                    'email' => 'demo.teacher@eduquest.test',
                    'password' => (string) env('DEMO_TEACHER_PASSWORD', 'DemoTeacher123!'),
                ]);
                $teacher->role = UserRole::TEACHER;
                $teacher->status = UserStatus::ACTIVE;
                $teacher->save();
            }

            // Clean up earlier CLASS-* sample courses if they have no games attached
            $legacyCodes = ['CLASS-IT101', 'CLASS-IT102', 'CLASS-SE201', 'CLASS-CS301'];
            foreach ($legacyCodes as $legacyCode) {
                $legacy = Course::query()->where('code', $legacyCode)->first();
                if ($legacy !== null && Game::query()->where('course_id', $legacy->id)->doesntExist()) {
                    DB::table('enrollments')->where('course_id', $legacy->id)->delete();
                    $legacy->forceDelete();
                }
            }

            $studentPasswordHash = Hash::make((string) env('DEMO_STUDENT_PASSWORD', 'DemoStudent123!'));
            $now = now();

            $classes = [];
            foreach ([66, 67, 68, 69] as $cohort) {
                for ($n = 1; $n <= 4; $n++) {
                    $classes[] = [
                        'code' => "{$cohort}PM{$n}",
                        'title' => "K{$cohort} Phần mềm — Lớp {$cohort}PM{$n}",
                        'description' => "Lớp {$cohort}PM{$n} (Khóa {$cohort}, ngành Kỹ thuật Phần mềm — 50 sinh viên).",
                    ];
                }
                for ($n = 1; $n <= 3; $n++) {
                    $classes[] = [
                        'code' => "{$cohort}CS{$n}",
                        'title' => "K{$cohort} Khoa học máy tính — Lớp {$cohort}CS{$n}",
                        'description' => "Lớp {$cohort}CS{$n} (Khóa {$cohort}, ngành Khoa học máy tính — 50 sinh viên).",
                    ];
                }
                for ($n = 1; $n <= 3; $n++) {
                    $classes[] = [
                        'code' => "{$cohort}MHT{$n}",
                        'title' => "K{$cohort} Mạng máy tính — Lớp {$cohort}MHT{$n}",
                        'description' => "Lớp {$cohort}MHT{$n} (Khóa {$cohort}, ngành Mạng máy tính — 50 sinh viên).",
                    ];
                }
            }

            $existingEmails = User::query()
                ->where('role', UserRole::STUDENT->value)
                ->pluck('id', 'email')
                ->all();

            $newUsers = [];
            foreach ($classes as $classSpec) {
                $prefix = strtolower($classSpec['code']);
                for ($i = 1; $i <= 50; $i++) {
                    $num = str_pad((string) $i, 2, '0', STR_PAD_LEFT);
                    $email = "sv.{$prefix}.{$num}@eduquest.test";
                    if (! isset($existingEmails[$email])) {
                        $newUsers[] = [
                            'name' => "Sinh viên {$classSpec['code']} #{$num}",
                            'email' => $email,
                            'password' => $studentPasswordHash,
                            'role' => UserRole::STUDENT->value,
                            'status' => UserStatus::ACTIVE->value,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ];
                    }
                }
            }

            foreach (array_chunk($newUsers, 250) as $chunk) {
                DB::table('users')->insert($chunk);
            }

            $allStudentIdsByEmail = User::query()
                ->where('role', UserRole::STUDENT->value)
                ->pluck('id', 'email')
                ->all();

            foreach ($classes as $classSpec) {
                $course = Course::query()->where('code', $classSpec['code'])->first();
                if ($course === null) {
                    $course = new Course([
                        'code' => $classSpec['code'],
                        'title' => $classSpec['title'],
                        'description' => $classSpec['description'],
                    ]);
                    $course->teacher_id = $teacher->id;
                    $course->status = CourseStatus::ACTIVE;
                    $course->save();
                }

                $enrolledIds = DB::table('enrollments')
                    ->where('course_id', $course->id)
                    ->pluck('student_id')
                    ->flip()
                    ->all();

                $prefix = strtolower($classSpec['code']);
                $enrollRows = [];
                for ($i = 1; $i <= 50; $i++) {
                    $num = str_pad((string) $i, 2, '0', STR_PAD_LEFT);
                    $email = "sv.{$prefix}.{$num}@eduquest.test";
                    $studentId = $allStudentIdsByEmail[$email] ?? null;
                    if ($studentId !== null && ! isset($enrolledIds[$studentId])) {
                        $enrollRows[] = [
                            'course_id' => $course->id,
                            'student_id' => $studentId,
                            'status' => EnrollmentStatus::ACTIVE->value,
                            'enrolled_at' => $now,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ];
                    }
                }

                if ($enrollRows !== []) {
                    DB::table('enrollments')->insert($enrollRows);
                }
            }

            // Extra outside student for ad-hoc enrollment
            $guestEmail = 'khach.ngoai@eduquest.test';
            if (! isset($allStudentIdsByEmail[$guestEmail])) {
                $guest = new User([
                    'name' => 'Sinh viên Ngoài Lớp',
                    'email' => $guestEmail,
                    'password' => $studentPasswordHash,
                ]);
                $guest->role = UserRole::STUDENT;
                $guest->status = UserStatus::ACTIVE;
                $guest->save();
            }
        });
    }
}
