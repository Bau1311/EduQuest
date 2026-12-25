<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Admin\AdminUserController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\ChallengeController;
use App\Http\Controllers\Api\V1\ChallengeSubmissionController;
use App\Http\Controllers\Api\V1\CourseController;
use App\Http\Controllers\Api\V1\EnrollmentController;
use App\Http\Controllers\Api\V1\GameController;
use App\Http\Controllers\Api\V1\GameObjectController;
use App\Http\Controllers\Api\V1\GameplayController;
use App\Http\Controllers\Api\V1\GameSessionController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\PasswordResetController;
use App\Http\Controllers\Api\V1\RoomController;
use Illuminate\Support\Facades\Route;

Route::get('/health', [HealthController::class, 'liveness']);
Route::get('/health/ready', [HealthController::class, 'readiness']);

Route::prefix('auth')->group(function (): void {
    Route::post('/login', [AuthController::class, 'login'])
        ->middleware('throttle:auth-login');

    Route::post('/password/forgot', [PasswordResetController::class, 'forgot'])
        ->middleware('throttle:auth-login');
    Route::post('/password/reset', [PasswordResetController::class, 'reset'])
        ->middleware('throttle:auth-login');

    Route::middleware('auth:sanctum')->group(function (): void {
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::get('/me', [AuthController::class, 'me'])->middleware('active');
    });
});

Route::middleware(['auth:sanctum', 'active'])->group(function (): void {
    Route::get('/courses', [CourseController::class, 'index']);
    Route::get('/courses/{course}', [CourseController::class, 'show']);
    Route::get('/courses/{course}/games', [GameController::class, 'indexByCourse']);
    Route::get('/games', [GameController::class, 'index']);
    Route::get('/games/{game}', [GameController::class, 'show']);

    Route::get('/games/{game}/rooms', [RoomController::class, 'index']);
    Route::get('/games/{game}/rooms/{room}', [RoomController::class, 'show']);
    Route::get('/rooms/{room}/objects', [GameObjectController::class, 'index']);
    Route::get('/rooms/{room}/challenges', [ChallengeController::class, 'index']);
    Route::get('/rooms/{room}/challenges/{challenge}', [ChallengeController::class, 'show']);

    Route::post('/games/{game}/sessions', [GameSessionController::class, 'store']);
    Route::get('/sessions', [GameSessionController::class, 'index']);
    Route::get('/sessions/{session}', [GameSessionController::class, 'show']);
    Route::post('/sessions/{session}/abandon', [GameSessionController::class, 'abandon']);
    Route::get('/sessions/{session}/results', [GameSessionController::class, 'results']);
    Route::get('/sessions/{session}/inventory', [GameplayController::class, 'inventory']);
    Route::post('/sessions/{session}/rooms/{room}/enter', [GameplayController::class, 'enterRoom']);

    Route::middleware('throttle:gameplay')->group(function (): void {
        Route::post('/sessions/{session}/challenges/{challenge}/submit', [ChallengeSubmissionController::class, 'store']);
        Route::post('/sessions/{session}/interact', [GameplayController::class, 'interact']);
        Route::post('/sessions/{session}/inventory/{item}/use', [GameplayController::class, 'useItem']);
        Route::post('/sessions/{session}/complete', [GameSessionController::class, 'complete']);
    });

    Route::middleware('role:teacher,admin')->group(function (): void {
        Route::post('/courses', [CourseController::class, 'store']);
        Route::patch('/courses/{course}', [CourseController::class, 'update']);
        Route::post('/courses/{course}/archive', [CourseController::class, 'archive']);

        Route::get('/courses/{course}/enrollments', [EnrollmentController::class, 'index']);
        Route::post('/courses/{course}/enrollments', [EnrollmentController::class, 'store']);
        Route::patch('/courses/{course}/enrollments/{enrollment}', [EnrollmentController::class, 'update']);

        Route::post('/courses/{course}/games', [GameController::class, 'store']);
        Route::get('/games/{game}/results', [GameController::class, 'results']);
        Route::post('/games/{game}/participants', [GameController::class, 'syncParticipants']);
        Route::patch('/games/{game}', [GameController::class, 'update']);
        Route::post('/games/{game}/publish', [GameController::class, 'publish']);
        Route::post('/games/{game}/unpublish', [GameController::class, 'unpublish']);
        Route::post('/games/{game}/archive', [GameController::class, 'archive']);

        Route::post('/games/{game}/rooms', [RoomController::class, 'store']);
        Route::patch('/games/{game}/rooms/{room}', [RoomController::class, 'update']);
        Route::delete('/games/{game}/rooms/{room}', [RoomController::class, 'destroy']);
        Route::post('/games/{game}/rooms/reorder', [RoomController::class, 'reorder']);

        Route::post('/rooms/{room}/objects', [GameObjectController::class, 'store']);
        Route::patch('/rooms/{room}/objects/{gameObject}', [GameObjectController::class, 'update']);
        Route::delete('/rooms/{room}/objects/{gameObject}', [GameObjectController::class, 'destroy']);
        Route::post('/rooms/{room}/objects/reorder', [GameObjectController::class, 'reorder']);

        Route::post('/rooms/{room}/challenges', [ChallengeController::class, 'store']);
        Route::patch('/rooms/{room}/challenges/{challenge}', [ChallengeController::class, 'update']);
        Route::delete('/rooms/{room}/challenges/{challenge}', [ChallengeController::class, 'destroy']);
        Route::post('/rooms/{room}/challenges/reorder', [ChallengeController::class, 'reorder']);
    });

    Route::prefix('admin')->middleware('role:admin')->group(function (): void {
        Route::post('/users', [AdminUserController::class, 'store']);
        Route::patch('/users/{user}/role', [AdminUserController::class, 'updateRole']);
        Route::patch('/users/{user}/status', [AdminUserController::class, 'updateStatus']);
    });
});
