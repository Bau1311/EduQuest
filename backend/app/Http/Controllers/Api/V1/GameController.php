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
                ->whereHas('course', function ($q) use ($user): void {
                    $q->where('status', CourseStatus::ACTIVE->value)
                        ->whereHas('enrollments', function ($eq) use ($user): void {
                            $eq->where('student_id', $user->id)
                                ->where('status', EnrollmentStatus::ACTIVE->value);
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
}
