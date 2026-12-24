<?php

declare(strict_types=1);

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
