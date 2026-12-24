<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Enums\CourseStatus;
use App\Enums\EnrollmentStatus;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Course\StoreCourseRequest;
use App\Http\Requests\Course\UpdateCourseRequest;
use App\Http\Resources\CourseResource;
use App\Models\Course;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class CourseController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $query = Course::query()->orderByDesc('id');

        if ($user->hasRole(UserRole::TEACHER)) {
            $query->where('teacher_id', $user->id);
        } elseif ($user->hasRole(UserRole::STUDENT)) {
            $query->where('status', CourseStatus::ACTIVE->value)
                ->whereHas('enrollments', function ($q) use ($user): void {
                    $q->where('student_id', $user->id)
                        ->where('status', EnrollmentStatus::ACTIVE->value);
                });
        }

        $paginator = $query->paginate(15);

        return response()->json([
            'data' => CourseResource::collection($paginator->items())->resolve(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function show(Course $course): JsonResponse
    {
        Gate::authorize('view', $course);

        return response()->json([
            'data' => (new CourseResource($course))->resolve(),
        ]);
    }

    public function store(StoreCourseRequest $request): JsonResponse
    {
        Gate::authorize('create', Course::class);

        /** @var User $actor */
        $actor = $request->user();
        $validated = $request->validated();

        $teacherId = $actor->hasRole(UserRole::ADMIN) && isset($validated['teacher_id'])
            ? (int) $validated['teacher_id']
            : $actor->id;

        $course = DB::transaction(function () use ($validated, $teacherId): Course {
            $course = new Course([
                'code' => strtoupper($validated['code']),
                'title' => $validated['title'],
                'description' => $validated['description'] ?? null,
            ]);
            $course->teacher_id = $teacherId;
            $course->status = CourseStatus::ACTIVE;
            $course->save();

            return $course;
        });

        return response()->json([
            'data' => (new CourseResource($course))->resolve(),
        ], 201);
    }

    public function update(UpdateCourseRequest $request, Course $course): JsonResponse
    {
        Gate::authorize('update', $course);

        $validated = $request->validated();
        if (isset($validated['code'])) {
            $validated['code'] = strtoupper($validated['code']);
        }

        DB::transaction(function () use ($course, $validated): void {
            $course->fill($validated);
            $course->save();
        });

        return response()->json([
            'data' => (new CourseResource($course->refresh()))->resolve(),
        ]);
    }

    public function archive(Course $course): JsonResponse
    {
        Gate::authorize('archive', $course);

        DB::transaction(function () use ($course): void {
            $course->status = CourseStatus::ARCHIVED;
            $course->save();
        });

        return response()->json([
            'data' => (new CourseResource($course->refresh()))->resolve(),
        ]);
    }
}
