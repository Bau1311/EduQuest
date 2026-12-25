<?php

declare(strict_types=1);

use App\Enums\GameSessionStatus;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Preflight invariant check: abort without mutating existing data if any
        // (user_id, game_id) pair already has multiple active sessions.
        $duplicateGroups = DB::table('game_sessions')
            ->select('user_id', 'game_id')
            ->where('status', GameSessionStatus::ACTIVE->value)
            ->groupBy('user_id', 'game_id')
            ->havingRaw('COUNT(*) > 1')
            ->get();

        if ($duplicateGroups->isNotEmpty()) {
            $details = [];
            foreach ($duplicateGroups as $group) {
                $ids = DB::table('game_sessions')
                    ->where('user_id', $group->user_id)
                    ->where('game_id', $group->game_id)
                    ->where('status', GameSessionStatus::ACTIVE->value)
                    ->orderBy('id')
                    ->pluck('id')
                    ->all();

                $details[] = sprintf(
                    '(user_id=%s, game_id=%s, session_ids=[%s])',
                    $group->user_id,
                    $group->game_id,
                    implode(',', $ids),
                );
            }

            throw new RuntimeException(
                'Cannot enforce active session uniqueness: duplicate active game_sessions found for '
                .implode('; ', $details)
                .'. Resolve duplicate active sessions before running this migration.',
            );
        }

        Schema::table('game_sessions', function (Blueprint $table): void {
            $table->unsignedTinyInteger('active_lock')
                ->nullable()
                ->virtualAs("CASE WHEN status = 'active' THEN 1 ELSE NULL END")
                ->after('status');

            $table->unique(['user_id', 'game_id', 'active_lock'], 'game_sessions_user_game_active_unique');
        });
    }

    public function down(): void
    {
        Schema::table('game_sessions', function (Blueprint $table): void {
            $table->dropUnique('game_sessions_user_game_active_unique');
            $table->dropColumn('active_lock');
        });
    }
};
