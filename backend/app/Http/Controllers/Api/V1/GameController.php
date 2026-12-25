<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Enums\CourseStatus;
use App\Enums\EnrollmentStatus;
use App\Enums\GameStatus;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Game\StoreGameRequest;
use App\Http\Requests\Game\UpdateGameRequest;
use App\Http\Resources\GameResource;
use App\Models\Course;
use App\Models\Game;
use App\Models\GameSession;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class GameController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $query = Game::query()->orderByDesc('id');

        if ($user->hasRole(UserRole::TEACHER)) {
            $query->whereHas('course', fn ($q) => $q->where('teacher_id', $user->id));
        } elseif ($user->hasRole(UserRole::STUDENT)) {
            $query->where('status', GameStatus::PUBLISHED->value)
                ->where(function ($outer) use ($user): void {
                    $outer->whereHas('course', function ($q) use ($user): void {
                        $q->where('status', CourseStatus::ACTIVE->value)
                            ->whereHas('enrollments', function ($eq) use ($user): void {
                                $eq->where('student_id', $user->id)
                                    ->where('status', EnrollmentStatus::ACTIVE->value);
                            });
                    })->orWhereHas('assignedCourses', function ($q) use ($user): void {
                        $q->where('status', CourseStatus::ACTIVE->value)
                            ->whereHas('enrollments', function ($eq) use ($user): void {
                                $eq->where('student_id', $user->id)
                                    ->where('status', EnrollmentStatus::ACTIVE->value);
                            });
                    });
                });
        }

        $paginator = $query->paginate(15);

        return response()->json([
            'data' => GameResource::collection($paginator->items())->resolve(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function indexByCourse(Request $request, Course $course): JsonResponse
    {
        Gate::authorize('view', $course);

        /** @var User $user */
        $user = $request->user();
        $query = $course->games()->orderByDesc('id');

        if ($user->hasRole(UserRole::STUDENT)) {
            $query->where('status', GameStatus::PUBLISHED->value);
        }

        $paginator = $query->paginate(15);

        return response()->json([
            'data' => GameResource::collection($paginator->items())->resolve(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function show(Game $game): JsonResponse
    {
        Gate::authorize('view', $game);

        return response()->json([
            'data' => (new GameResource($game))->resolve(),
        ]);
    }

    public function store(StoreGameRequest $request, Course $course): JsonResponse
    {
        Gate::authorize('createInCourse', [Game::class, $course]);

        $validated = $request->validated();

        $game = DB::transaction(function () use ($course, $validated): Game {
            $game = new Game([
                'title' => $validated['title'],
                'description' => $validated['description'] ?? null,
            ]);
            $game->course_id = $course->id;
            $game->status = GameStatus::DRAFT;
            $game->version = 1;
            $game->save();

            return $game;
        });

        return response()->json([
            'data' => (new GameResource($game))->resolve(),
        ], 201);
    }

    public function update(UpdateGameRequest $request, Game $game): JsonResponse
    {
        Gate::authorize('update', $game);

        if (! $game->isDraft()) {
            return response()->json([
                'error' => [
                    'code' => 'GAME_NOT_EDITABLE',
                    'message' => 'Only draft games can be edited.',
                ],
            ], 409);
        }

        DB::transaction(function () use ($game, $request): void {
            $game->fill($request->validated());
            $game->save();
        });

        return response()->json([
            'data' => (new GameResource($game->refresh()))->resolve(),
        ]);
    }

    public function publish(Game $game): JsonResponse
    {
        Gate::authorize('publish', $game);

        if (! $game->canTransitionTo(GameStatus::PUBLISHED)) {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_STATUS_TRANSITION',
                    'message' => 'This game cannot be published from its current status.',
                ],
            ], 409);
        }

        DB::transaction(function () use ($game): void {
            if ($game->published_at !== null) {
                $game->version++;
            }
            $game->status = GameStatus::PUBLISHED;
            $game->published_at = now();
            $game->save();
        });

        return response()->json([
            'data' => (new GameResource($game->refresh()))->resolve(),
        ]);
    }

    public function unpublish(Game $game): JsonResponse
    {
        Gate::authorize('update', $game);

        if (! $game->isPublished()) {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_STATUS_TRANSITION',
                    'message' => 'Only published games can be reopened for editing.',
                ],
            ], 409);
        }

        DB::transaction(function () use ($game): void {
            $sessionIds = GameSession::query()
                ->where('game_id', $game->id)
                ->pluck('id');

            if ($sessionIds->isNotEmpty()) {
                DB::table('challenge_attempts')->whereIn('game_session_id', $sessionIds)->delete();
                DB::table('challenge_completions')->whereIn('game_session_id', $sessionIds)->delete();
                DB::table('score_transactions')->whereIn('game_session_id', $sessionIds)->delete();
                DB::table('reward_grants')->whereIn('game_session_id', $sessionIds)->delete();
                DB::table('session_inventory_items')->whereIn('game_session_id', $sessionIds)->delete();
                DB::table('session_unlocks')->whereIn('game_session_id', $sessionIds)->delete();
                GameSession::query()->whereIn('id', $sessionIds)->delete();
            }

            $game->status = GameStatus::DRAFT;
            $game->save();
        });

        return response()->json([
            'data' => (new GameResource($game->refresh()))->resolve(),
        ]);
    }

    public function archive(Game $game): JsonResponse
    {
        Gate::authorize('archive', $game);

        if (! $game->canTransitionTo(GameStatus::ARCHIVED)) {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_STATUS_TRANSITION',
                    'message' => 'This game cannot be archived from its current status.',
                ],
            ], 409);
        }

        DB::transaction(function () use ($game): void {
            $game->status = GameStatus::ARCHIVED;
            $game->save();
        });

        return response()->json([
            'data' => (new GameResource($game->refresh()))->resolve(),
        ]);
    }

    public function results(Game $game): JsonResponse
    {
        Gate::authorize('view', $game);

        $paginator = GameSession::query()
            ->where('game_id', $game->id)
            ->with('user:id,name,email')
            ->orderByDesc('total_score')
            ->orderByDesc('id')
            ->paginate(50);

        $items = array_map(static function (GameSession $session): array {
            $durationSeconds = null;
            if ($session->started_at !== null && $session->completed_at !== null) {
                $durationSeconds = max(0, (int) $session->started_at->diffInSeconds($session->completed_at));
            }

            return [
                'id' => $session->id,
                'session_id' => $session->id,
                'student_id' => $session->user_id,
                'student_name' => $session->user?->name ?? "Student #{$session->user_id}",
                'student_email' => $session->user?->email ?? '',
                'status' => $session->status->value,
                'total_score' => $session->total_score,
                'total_xp' => $session->total_xp,
                'started_at' => $session->started_at?->toIso8601String(),
                'completed_at' => $session->completed_at?->toIso8601String(),
                'duration_seconds' => $durationSeconds,
            ];
        }, $paginator->items());

        return response()->json([
            'data' => $items,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function syncParticipants(Request $request, Game $game): JsonResponse
    {
        Gate::authorize('update', $game);

        if (! $game->isDraft()) {
            return response()->json([
                'error' => [
                    'code' => 'GAME_NOT_EDITABLE',
                    'message' => 'Participants can only be updated while the game is in draft.',
                ],
            ], 409);
        }

        $validated = $request->validate([
            'course_ids' => ['required', 'array', 'min:1'],
            'course_ids.*' => ['integer', 'exists:courses,id'],
            'extra_student_emails' => ['sometimes', 'array'],
            'extra_student_emails.*' => ['email'],
        ]);

        $courseIds = array_values(array_unique(array_map('intval', $validated['course_ids'])));

        $missingEmails = [];
        DB::transaction(function () use ($game, $courseIds, $validated, &$missingEmails): void {
            if (! in_array($game->course_id, $courseIds, true)) {
                $game->course_id = $courseIds[0];
                $game->save();
            }
            $game->assignedCourses()->sync($courseIds);

            $emails = $validated['extra_student_emails'] ?? [];
            foreach ($emails as $email) {
                $trimmed = trim((string) $email);
                if ($trimmed === '') {
                    continue;
                }
                $student = User::query()
                    ->where('email', $trimmed)
                    ->where('role', UserRole::STUDENT->value)
                    ->first();
                if ($student === null) {
                    $missingEmails[] = $trimmed;
                    continue;
                }
                \App\Models\Enrollment::query()->firstOrCreate(
                    [
                        'course_id' => $game->course_id,
                        'student_id' => $student->id,
                    ],
                    [
                        'status' => EnrollmentStatus::ACTIVE,
                        'enrolled_at' => now(),
                    ],
                );
            }
        });

        return response()->json([
            'data' => (new GameResource($game->refresh()))->resolve(),
            'missing_emails' => $missingEmails,
        ]);
    }
}
