<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Admin\AdminUserController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CourseController;
use App\Http\Controllers\Api\V1\EnrollmentController;
use App\Http\Controllers\Api\V1\GameController;
use App\Http\Controllers\Api\V1\PasswordResetController;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Route;

Route::get('/health', function (): JsonResponse {
    return response()->json([
        'data' => [
            'status' => 'ok',
            'service' => 'eduquest-api',
        ],
    ]);
});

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

    Route::middleware('role:teacher,admin')->group(function (): void {
        Route::post('/courses', [CourseController::class, 'store']);
        Route::patch('/courses/{course}', [CourseController::class, 'update']);
        Route::post('/courses/{course}/archive', [CourseController::class, 'archive']);

        Route::get('/courses/{course}/enrollments', [EnrollmentController::class, 'index']);
        Route::post('/courses/{course}/enrollments', [EnrollmentController::class, 'store']);
        Route::patch('/courses/{course}/enrollments/{enrollment}', [EnrollmentController::class, 'update']);

        Route::post('/courses/{course}/games', [GameController::class, 'store']);
        Route::patch('/games/{game}', [GameController::class, 'update']);
        Route::post('/games/{game}/publish', [GameController::class, 'publish']);
        Route::post('/games/{game}/archive', [GameController::class, 'archive']);
    });

    Route::prefix('admin')->middleware('role:admin')->group(function (): void {
        Route::post('/users', [AdminUserController::class, 'store']);
        Route::patch('/users/{user}/role', [AdminUserController::class, 'updateRole']);
        Route::patch('/users/{user}/status', [AdminUserController::class, 'updateStatus']);
    });
});
