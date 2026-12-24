<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreUserRequest;
use App\Http\Requests\Admin\UpdateUserRoleRequest;
use App\Http\Requests\Admin\UpdateUserStatusRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class AdminUserController extends Controller
{
    public function store(StoreUserRequest $request): JsonResponse
    {
        Gate::authorize('create', User::class);

        $validated = $request->validated();

        $user = DB::transaction(function () use ($validated): User {
            $user = new User([
                'name' => $validated['name'],
                'email' => strtolower($validated['email']),
                'password' => $validated['password'],
            ]);
            $user->role = UserRole::from($validated['role']);
            $user->status = isset($validated['status'])
                ? UserStatus::from($validated['status'])
                : UserStatus::ACTIVE;
            $user->save();

            return $user;
        });

        return response()->json([
            'data' => (new UserResource($user))->resolve(),
        ], 201);
    }

    public function updateRole(UpdateUserRoleRequest $request, User $user): JsonResponse
    {
        Gate::authorize('updateRole', $user);

        $newRole = UserRole::from($request->validated('role'));

        DB::transaction(function () use ($user, $newRole): void {
            $user->role = $newRole;
            $user->save();
        });

        return response()->json([
            'data' => (new UserResource($user->refresh()))->resolve(),
        ]);
    }

    public function updateStatus(UpdateUserStatusRequest $request, User $user): JsonResponse
    {
        Gate::authorize('updateStatus', $user);

        $newStatus = UserStatus::from($request->validated('status'));

        DB::transaction(function () use ($user, $newStatus): void {
            $user->status = $newStatus;
            $user->save();

            if ($newStatus !== UserStatus::ACTIVE) {
                $user->tokens()->delete();
            }
        });

        return response()->json([
            'data' => (new UserResource($user->refresh()))->resolve(),
        ]);
    }
}
