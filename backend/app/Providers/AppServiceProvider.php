<?php

declare(strict_types=1);

namespace App\Providers;

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        RateLimiter::for('auth-login', function (Request $request): Limit {
            $email = strtolower((string) $request->input('email', ''));

            return Limit::perMinute(5)->by($email.'|'.$request->ip());
        });

        RateLimiter::for('gameplay', function (Request $request): Limit {
            $userKey = $request->user()?->getAuthIdentifier() ?? $request->ip();

            return Limit::perMinute(60)->by('gameplay:'.$userKey);
        });

        ResetPassword::createUrlUsing(function (User $user, string $token): string {
            $baseUrl = rtrim((string) env('FRONTEND_BUILDER_URL', 'http://localhost:5174'), '/');

            return $baseUrl.'/reset-password?token='.$token.'&email='.urlencode($user->email);
        });
    }
}
