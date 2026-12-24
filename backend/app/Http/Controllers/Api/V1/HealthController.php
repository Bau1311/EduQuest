<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class HealthController extends Controller
{
    public function liveness(): JsonResponse
    {
        return response()->json([
            'data' => [
                'status' => 'ok',
                'service' => 'eduquest-api',
            ],
        ]);
    }

    public function readiness(): JsonResponse
    {
        try {
            DB::select('SELECT 1');

            return response()->json([
                'data' => [
                    'status' => 'ready',
                    'database' => 'ok',
                ],
            ]);
        } catch (Throwable $e) {
            Log::error('Readiness check failed: database unreachable.', [
                'exception' => $e::class,
            ]);

            return response()->json([
                'error' => [
                    'code' => 'SERVICE_UNAVAILABLE',
                    'message' => 'Required database dependency is unavailable.',
                ],
            ], 503);
        }
    }
}
