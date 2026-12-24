<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;

class PasswordResetController extends Controller
{
    public function forgot(ForgotPasswordRequest $request): JsonResponse
    {
        Password::broker()->sendResetLink([
            'email' => strtolower($request->validated('email')),
        ]);

        return response()->json([
            'data' => [
                'message' => 'If an account exists for that email, a password reset link has been sent.',
            ],
        ]);
    }

    public function reset(ResetPasswordRequest $request): JsonResponse
    {
        $credentials = [
            'token' => $request->validated('token'),
            'email' => strtolower($request->validated('email')),
            'password' => $request->validated('password'),
            'password_confirmation' => $request->input('password_confirmation'),
        ];

        $status = Password::broker()->reset(
            $credentials,
            function (User $user, string $password): void {
                DB::transaction(function () use ($user, $password): void {
                    $user->forceFill([
                        'password' => $password,
                    ])->setRememberToken(Str::random(60));
                    $user->save();

                    $user->tokens()->delete();
                });
            },
        );

        if ($status !== Password::PASSWORD_RESET) {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_RESET_TOKEN',
                    'message' => 'This password reset token is invalid or has expired.',
                ],
            ], 422);
        }

        return response()->json([
            'data' => [
                'message' => 'Password has been reset successfully.',
            ],
        ]);
    }
}
