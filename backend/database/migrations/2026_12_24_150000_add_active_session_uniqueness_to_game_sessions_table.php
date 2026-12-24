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
        // Non-destructively expire older duplicate active sessions (if any exist)
        // before enforcing one active session per (user_id, game_id) at the DB level.
        $duplicateGroups = DB::table('game_sessions')
            ->select('user_id', 'game_id')
            ->where('status', GameSessionStatus::ACTIVE->value)
            ->groupBy('user_id', 'game_id')
            ->havingRaw('COUNT(*) > 1')
            ->get();

        foreach ($duplicateGroups as $group) {
            $latestId = DB::table('game_sessions')
                ->where('user_id', $group->user_id)
                ->where('game_id', $group->game_id)
                ->where('status', GameSessionStatus::ACTIVE->value)
                ->max('id');

            DB::table('game_sessions')
                ->where('user_id', $group->user_id)
                ->where('game_id', $group->game_id)
                ->where('status', GameSessionStatus::ACTIVE->value)
                ->where('id', '<', $latestId)
                ->update([
                    'status' => GameSessionStatus::EXPIRED->value,
                    'updated_at' => now(),
                ]);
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
