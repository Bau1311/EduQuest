<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('score_transactions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_session_id')->constrained('game_sessions')->restrictOnDelete();
            $table->foreignId('challenge_id')->nullable()->constrained('challenges')->nullOnDelete();
            $table->string('reference_key', 64);
            $table->integer('score_delta')->default(0);
            $table->integer('xp_delta')->default(0);
            $table->string('reason', 120);
            $table->string('policy_version', 16)->default('v1');
            $table->timestamps();

            $table->unique(['game_session_id', 'reference_key']);
        });

        Schema::create('reward_grants', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_session_id')->constrained('game_sessions')->restrictOnDelete();
            $table->string('reward_code', 64);
            $table->string('title', 160);
            $table->json('metadata')->nullable();
            $table->timestamp('granted_at');
            $table->timestamps();

            $table->unique(['game_session_id', 'reward_code']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reward_grants');
        Schema::dropIfExists('score_transactions');
    }
};
