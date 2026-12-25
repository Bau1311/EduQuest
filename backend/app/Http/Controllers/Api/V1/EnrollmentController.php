<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Enums\EnrollmentStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Course\StoreEnrollmentRequest;
use App\Http\Requests\Course\UpdateEnrollmentRequest;
use App\Http\Resources\EnrollmentResource;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class EnrollmentController extends Controller
{
    public function index(Course $course): JsonResponse
    {
        Gate::authorize('manageEnrollments', $course);

        $paginator = $course->enrollments()
            ->with('student:id,name,email')
            ->orderByDesc('id')
            ->paginate(15);

        return response()->json([
            'data' => EnrollmentResource::collection($paginator->items())->resolve(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function store(StoreEnrollmentRequest $request, Course $course): JsonResponse
    {
        Gate::authorize('manageEnrollments', $course);

        if ($course->isArchived()) {
            return response()->json([
                'error' => [
                    'code' => 'COURSE_ARCHIVED',
                    'message' => 'Cannot enroll students into an archived course.',
                ],
            ], 409);
        }

        $validated = $request->validated();
        $studentId = isset($validated['student_id'])
            ? (int) $validated['student_id']
            : (int) User::query()->where('email', (string) $validated['student_email'])->value('id');

        $exists = Enrollment::query()
            ->where('course_id', $course->id)
            ->where('student_id', $studentId)
            ->exists();

        if ($exists) {
            return response()->json([
                'error' => [
                    'code' => 'DUPLICATE_ENROLLMENT',
                    'message' => 'This student is already enrolled in the course.',
                ],
            ], 409);
        }

        $enrollment = DB::transaction(function () use ($course, $studentId): Enrollment {
            $enrollment = new Enrollment;
            $enrollment->course_id = $course->id;
            $enrollment->student_id = $studentId;
            $enrollment->status = EnrollmentStatus::ACTIVE;
            $enrollment->enrolled_at = now();
            $enrollment->save();

            return $enrollment;
        });

        return response()->json([
            'data' => (new EnrollmentResource($enrollment->load('student:id,name,email')))->resolve(),
        ], 201);
    }

    public function update(UpdateEnrollmentRequest $request, Course $course, Enrollment $enrollment): JsonResponse
    {
        Gate::authorize('manageEnrollments', $course);

        if ($enrollment->course_id !== $course->id) {
            abort(404);
        }

        $newStatus = EnrollmentStatus::from($request->validated('status'));

        DB::transaction(function () use ($enrollment, $newStatus): void {
            $enrollment->status = $newStatus;
            $enrollment->save();
        });

        return response()->json([
            'data' => (new EnrollmentResource($enrollment->refresh()))->resolve(),
        ]);
    }
}
